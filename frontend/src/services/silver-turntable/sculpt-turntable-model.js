import { Box3, CanvasTexture, Group, SRGBColorSpace, Vector3 } from 'three'
import { createSculptModel } from './sculpt-turntable.generated.ts'
import { refineTurntableForm } from './sculpt-turntable-form.js'
import { makeTurntableContactShadow, makeTurntableMetalLights, refineTurntableMaterials } from './sculpt-turntable-lookdev.js'

export async function makeSilverTurntable({ cafe = false } = {}) {
  const deck = refineTurntableForm(createSculptModel())
  const runtime = deck.userData.sculptRuntime
  try {
    await runtime.materialReady
  } catch (error) {
    runtime.dispose()
    throw error
  }
  refineTurntableMaterials(deck)
  const { nodes, meshes } = runtime
  if (cafe) {
    // The café's bounced light is softer than the studio lights used for the model review.
    const vinyl = meshes.record.material
    vinyl.bumpScale = .030
    vinyl.envMapIntensity = .58
    vinyl.roughness = .21
    vinyl.specularIntensity = .61
    vinyl.anisotropy = .25
  }
  const lp = new Group()
  lp.name = 'Spindle axis'
  lp.position.copy(nodes.record.position)
  deck.add(lp)
  for (const key of ['platter', 'record', 'label', 'spindle']) lp.attach(nodes[key])

  const arm = new Group()
  arm.name = 'Tonearm bearing axis'
  arm.rotation.order = 'YXZ'
  arm.position.set(1.83, 1.035, -.84)
  deck.add(arm)
  nodes['stylus-tip'].position.y -= .019
  for (const key of ['tonearm-shaft', 'pivot-shaft-shoulder', 'tonearm-tube', 'counterweight', 'cartridge',
    'cartridge-body', 'stylus-tip', 'cartridge-finger-lift', 'headshell-chrome-coupler']) arm.attach(nodes[key])

  const shadow = makeTurntableContactShadow()
  deck.add(shadow)
  const paper = meshes.label.material
  const originalLabel = paper.map
  const tint = paper.color.clone()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const artworkTexture = new CanvasTexture(canvas)
  artworkTexture.colorSpace = SRGBColorSpace
  const tip = new Vector3(0, .5, 0)
  const recordY = nodes.record.getWorldPosition(new Vector3()).y + meshes.record.geometry.parameters.height / 2

  return {
    deck,
    lp,
    arm,
    lights: makeTurntableMetalLights(.55),
    pose(record, input) {
      lp.rotation.y = -record
      const yaw = input + .482
      arm.rotation.y = yaw
      const lift = Math.max(0, Math.min(1, (yaw - .18) / .15))
      arm.rotation.x = -.041 * lift
    },
    stylusPosition() {
      const position = meshes['stylus-tip'].localToWorld(tip.clone())
      const headshellY = new Box3().setFromObject(meshes['cartridge-wedge']).min.y
      return { clearance: position.y - recordY, radius: Math.hypot(position.x - lp.position.x, position.z - lp.position.z), headshellClearance: headshellY - recordY }
    },
    label(image) {
      paper.map = image ? artworkTexture : originalLabel
      if (image) {
        const context = canvas.getContext('2d')
        const side = Math.min(image.naturalWidth, image.naturalHeight)
        context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256)
        artworkTexture.needsUpdate = true
        paper.color.set(0xffffff)
      } else paper.color.copy(tint)
      paper.needsUpdate = true
    },
    dispose() {
      paper.map = originalLabel
      runtime.dispose()
      artworkTexture.dispose()
      const maps = new Set()
      for (const mesh of shadow.children) {
        mesh.geometry.dispose()
        maps.add(mesh.material.map)
        mesh.material.dispose()
      }
      for (const map of maps) map.dispose()
    },
  }
}
