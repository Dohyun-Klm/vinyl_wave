import { CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Mesh, Shape, TubeGeometry, Vector2, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const armPath = [
  [1.79, 1.038, -.72], [1.63, 1.013, -.46], [1.50, .977, -.22],
  [1.36, .931, .08], [1.21, .902, .383], [1.08, .86, .620], [.873, .858, .759],
]
const liftPath = [[.745, .854, .919], [.795, .841, .983], [.846, .823, 1.013], [.861, .818, 1.02]]

function replace(mesh, geometry) {
  mesh.geometry.dispose()
  mesh.geometry = geometry
}

export function refineTurntableForm(deck) {
  const { meshes, nodes } = deck.userData.sculptRuntime
  nodes.plinth.scale.z = 3.605
  const plinth = new RoundedBoxGeometry(4.75, .38, 3.605, 3, .015)
  plinth.scale(1 / 4.75, 1 / .38, 1 / 3.605)
  replace(meshes.plinth, plinth)

  const record = meshes.record
  const { height } = record.geometry.parameters
  replace(record, new CylinderGeometry(1.708, 1.707, height, 160, 1))
  for (const id of ['record', 'label', 'spindle', 'platter']) {
    nodes[id].position.x = -.202
    nodes[id].position.z = -.031
  }
  nodes.record.position.y -= .009
  for (const id of ['tonearm-base', 'tonearm-yoke', 'tonearm-yoke-left', 'tonearm-yoke-right', 'tonearm-shaft', 'pivot-shaft-shoulder']) {
    nodes[id].position.x -= .033
    nodes[id].position.z += .179
  }
  nodes.counterweight.position.x -= .024
  nodes.counterweight.position.z += .145
  for (const id of ['cartridge', 'cartridge-body', 'stylus-tip']) {
    nodes[id].position.x -= .032
    nodes[id].position.z += .115
  }
  nodes.cartridge.position.y += .022
  nodes.cartridge.scale.x *= 1.08
  nodes.cartridge.scale.z *= 1.07
  for (const id of ['tonearm-yoke', 'tonearm-yoke-left', 'tonearm-yoke-right', 'cartridge']) {
    const scale = nodes[id].scale
    const part = new RoundedBoxGeometry(scale.x, scale.y, scale.z, 3, id === 'cartridge' ? .008 : .012)
    part.scale(1 / scale.x, 1 / scale.y, 1 / scale.z)
    replace(meshes[id], part)
  }
  const weight = meshes.counterweight
  const halfWeight = weight.geometry.parameters.height / 2
  const profile = [[0, -halfWeight], [.120, -halfWeight], [.145, -halfWeight + .024], [.145, halfWeight - .024], [.123, halfWeight], [0, halfWeight]]
  replace(weight, new LatheGeometry(profile.map(point => new Vector2(...point)), 72))
  const collar = new Mesh(new CylinderGeometry(.114, .114, .047, 48), meshes.platter.material)
  collar.position.y = -halfWeight - .011
  weight.add(collar)
  meshes['counterweight-collar-detail'] = collar
  const screwGeometry = new CylinderGeometry(.068, .068, .055, 24)
  for (const [index, z] of [-.27, .22].entries()) {
    const screw = new Mesh(screwGeometry, meshes.platter.material)
    screw.position.set(.51, .20, z)
    screw.rotation.z = Math.PI / 2
    meshes['tonearm-yoke-right'].add(screw)
    meshes[`pivot-detail-${index}`] = screw
  }
  const wedge = new Shape()
  wedge.moveTo(-.48, .37)
  wedge.lineTo(.46, .37)
  wedge.lineTo(.34, -.4)
  wedge.lineTo(-.24, -.4)
  wedge.closePath()
  const cartridge = new ExtrudeGeometry(wedge, { depth: .8, bevelEnabled: true, bevelSegments: 2, bevelThickness: .05, bevelSize: .05, steps: 1 })
  cartridge.translate(0, 0, -.4)
  replace(meshes['cartridge-wedge'], cartridge)
  nodes['cartridge-wedge'].position.y -= .42
  nodes['cartridge-wedge'].scale.y *= 1.45
  for (const [id, path, radius] of [['tonearm-tube', armPath, .043], ['cartridge-finger-lift', liftPath, .010]]) {
    const curve = new CatmullRomCurve3(path.map(point => new Vector3(...point)))
    replace(meshes[id], new TubeGeometry(curve, 48, radius, 14))
  }
  return deck
}
