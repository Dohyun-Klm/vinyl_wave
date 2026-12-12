import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, RectAreaLight, Scene, SRGBColorSpace } from 'three'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'

function canvasTexture(size, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d'), size)
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

export function applyRecordFinish(deck) {
  const record = deck.userData.sculptRuntime.meshes.record.material
  const grooves = Array.from({ length: 163 }, (_, index) => .162 + .002 * index + .00039 * Math.sin(index * 1.23))
  function rings(context, size, shaded) {
    for (const [index, radius] of grooves.entries()) {
      const band = index === 9 || index % 27 === 0
      context.strokeStyle = shaded ? (band ? '#070707' : '#565551') : '#161616'
      context.globalAlpha = shaded ? (band ? .85 : .28) : (band ? .80 : .47)
      context.lineWidth = (band ? .0017 : .00067) * size
      context.beginPath()
      context.arc(size / 2, size / 2, radius * size, 0, 2 * Math.PI)
      context.stroke()
    }
  }
  tintReferenceMap(record, '#111110', .99, (context, size) => rings(context, size, true), 2048)
  record.normalMap = null
  record.bumpMap = canvasTexture(2048, (context, size) => {
    context.fillStyle = '#858585'
    context.fillRect(0, 0, size, size)
    rings(context, size, false)
  })
  record.bumpScale = .018
  record.anisotropyMap = radialAnisotropy()
  record.anisotropy = .16
  record.roughnessMap = null
  record.roughness = .24
  record.clearcoat = .05
  record.specularIntensity = .48
  record.envMapIntensity = .43
  record.needsUpdate = true
}

function radialAnisotropy() {
  return canvasTexture(128, (context, size) => {
    const pixels = context.createImageData(size, size)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const angle = Math.atan2(x - size / 2, y - size / 2)
        const index = 4 * (y * size + x)
        pixels.data[index] = 127.5 * (1 + Math.cos(angle))
        pixels.data[index + 1] = 127.5 * (1 + Math.sin(angle))
        pixels.data[index + 2] = 255
        pixels.data[index + 3] = 255
      }
    }
    context.putImageData(pixels, 0, 0)
  })
}

function tintReferenceMap(material, color, mix, finish, width = 1024) {
  const original = material.map
  if (!original?.image) return
  const map = canvasTexture(width, (context, size) => {
    context.drawImage(original.image, 0, 0, size, size)
    context.globalAlpha = mix
    context.fillStyle = color
    context.fillRect(0, 0, size, size)
    finish?.(context, size)
  })
  map.colorSpace = SRGBColorSpace
  material.map = map
}

export function refineTurntableMaterials(deck) {
  const surfaces = new Set()
  deck.traverse(part => {
    if (part.isMesh) surfaces.add(part.material)
  })
  for (const surface of surfaces) {
    const style = surface.userData.sculptMaterial
    const color = style?.baseColor
    if (!color) continue
    if (style.qualityTier === 'utility') {
      surface.map = surface.normalMap = surface.roughnessMap = surface.metalnessMap = surface.aoMap = null
      surface.color.set(color)
      surface.roughness = style.roughness.base
      surface.metalness = style.metalness.base
      if (style.id === 'chrome') {
        surface.color.set(0xeee9e2)
        surface.roughness = .19
        surface.envMapIntensity = 1.24
      }
      surface.needsUpdate = true
    } else if (color === '#B4ABA1') {
      tintReferenceMap(surface, '#c3bcb4', .99, (context, size) => {
        for (let row = 0; row < size; row++) {
          context.fillStyle = row % 3 ? '#221f1c' : '#fffdf9'
          context.globalAlpha = .045 + ((row * 31) % 19) / 260
          context.fillRect(0, row, size, 1)
        }
      }, 2048)
      surface.normalMap = null
      surface.bumpMap = canvasTexture(1024, (context, size) => {
        for (let row = 0; row < size; row++) {
          const grade = 118 + (row * 23 % 27)
          context.fillStyle = `rgb(${grade}, ${grade}, ${grade})`
          context.fillRect(0, row, size, 1)
        }
      })
      surface.bumpScale = .012
      surface.aoMap = null
      surface.roughnessMap = null
      surface.roughness = .27
      surface.envMapIntensity = 1.19
      surface.needsUpdate = true
    }
  }
  applyRecordFinish(deck)
  const { meshes } = deck.userData.sculptRuntime
  const top = meshes.plinth.material
  const apron = top.clone()
  tintReferenceMap(apron, '#bab9b7', .98, (context, size) => {
    for (let row = 0; row < 151; row++) {
      const y = size * (row + 1.2 + .37 * Math.sin(row * 12.9)) / 152
      const x = (row * 197 % 495) - 50
      context.fillStyle = row % 3 ? '#252522' : '#fdfcfb'
      context.globalAlpha = .035 + (row * 19 % 29) / 193
      context.fillRect(x, y, size * (.73 + (row * 13 % 27) / 100), .75 + row % 3)
    }
  })
  apron.envMapIntensity = .81
  apron.anisotropy = .55
  apron.anisotropyRotation = 0
  apron.roughness = .35
  const edge = apron.clone()
  edge.roughness = .18
  edge.envMapIntensity = 1.65
  const geometry = meshes.plinth.geometry
  const normal = geometry.getAttribute('normal')
  const faces = [[], [], []]
  for (const group of geometry.groups) {
    for (let index = group.start; index < group.start + group.count; index += 3) {
      const ny = (normal.getY(index) + normal.getY(index + 1) + normal.getY(index + 2)) / 3
      const kind = ny > .12 && ny < .96 ? 2 : group.materialIndex === 2 ? 1 : 0
      faces[kind].push(index, index + 1, index + 2)
    }
  }
  geometry.setIndex(faces.flat())
  geometry.clearGroups()
  let start = 0
  for (const [index, group] of faces.entries()) {
    geometry.addGroup(start, group.length, index)
    start += group.length
  }
  meshes.plinth.material = [apron, top, edge]

  const machined = meshes['knob-left'].material.clone()
  const head = meshes.cartridge.material.clone()
  head.color.set(0x45403a)
  head.metalness = .63
  head.roughness = .36
  head.envMapIntensity = .71
  meshes.cartridge.material = head
  machined.color.set(0xaca49b)
  machined.roughness = .24
  machined.envMapIntensity = .80
  for (const id of ['tonearm-base', 'tonearm-yoke', 'tonearm-yoke-left', 'tonearm-yoke-right']) meshes[id].material = machined
  meshes.label.material.color.set(0xffecd0)
  const base = meshes['knob-left'].material
  const cap = base.clone()
  cap.anisotropyMap = radialAnisotropy()
  cap.anisotropy = .78
  cap.roughness = .46
  cap.envMapIntensity = 1.42
  for (const id of ['knob-left', 'knob-right']) {
    const mesh = meshes[id]
    mesh.material = mesh.geometry.groups.length === 3 ? [base, cap, base] : cap
  }
}

export function applyBlackTurntableFinish(deck) {
  const { meshes } = deck.userData.sculptRuntime
  const [apron, top, edge] = meshes.plinth.material
  for (const [surface, color] of [[apron, 0x464749], [top, 0x292a2b], [edge, 0x3a3b3d]]) {
    surface.color.set(color)
    surface.metalness = .33
    surface.roughness = .62
    surface.envMapIntensity = .65
  }
  const platter = meshes.platter.material
  for (const id of ['platter-lower-ring', 'platter-middle-ring', 'platter-upper-ring',
    'strobe-lower-dots', 'strobe-upper-dots', 'spindle', 'spindle-domed-tip']) {
    meshes[id].material = platter
  }
  meshes.label.material.color.set(0x272829)
}

export function makeReviewReflection(renderer) {
  const studio = new Scene()
  studio.background = new Color(0x5c5750)
  const softbox = canvasTexture(128, (context, size) => {
    context.fillStyle = '#fff'
    context.filter = 'blur(12px)'
    context.fillRect(size * .16, size * .04, size * .68, size * .92)
  })
  for (const [x, y, z, width, height, shade, strength] of [
    [-6, 5, 4, 4.6, 8, 0xfff7ef, 3.6],
    [4, 7, -2, 5, 3, 0xfffaf8, 2.9],
    [-1.4, -2.6, 6.4, 2.5, 4.1, 0xfffcf7, 2.1],
    [2.9, -2.4, 6.1, 1.25, 3.5, 0xfbfafd, 2.5],
    [-2.6, 3.4, -6.1, 2.2, 5.5, 0xfff9ef, 3.4],
    [2.5, 3.9, -6.5, 2.2, 5.0, 0xfbfaff, 2.2],
  ]) {
    const light = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: new Color(shade).multiplyScalar(strength), map: softbox, transparent: true, depthWrite: false }))
    light.position.set(x, y, z)
    light.lookAt(0, 0, 0)
    studio.add(light)
  }
  const pmrem = new PMREMGenerator(renderer)
  const environment = pmrem.fromScene(studio, .025)
  for (const panel of studio.children) {
    panel.geometry.dispose()
    panel.material.dispose()
  }
  softbox.dispose()
  pmrem.dispose()
  return environment
}

export function makeTurntableMetalLights(strength = 1) {
  RectAreaLightUniformsLib.init()
  const group = new Group()
  for (const [x, y, z, power, width, height] of [
    [-2.32, 2.60, -2.53, 3.0, .31, 2.35],
    [2.53, 2.93, -2.62, 3.0, .39, 2.5],
    [1.90, 2.48, -2.9, 1.4, .29, 1.9],
  ]) {
    const light = new RectAreaLight(0xfff8ec, power * strength, width, height)
    light.position.set(x, y, z)
    light.lookAt(x * .72, .59, 1.12)
    group.add(light)
  }
  return group
}

export function makeTurntableContactShadow() {
  const shadows = new Group()
  const map = canvasTexture(256, (context, size) => {
    context.fillStyle = '#201b16'
    context.filter = 'blur(12px)'
    context.beginPath()
    context.roundRect(size * .12, size * .13, size * .76, size * .74, 12)
    context.fill()
    context.filter = 'blur(3px)'
    for (const x of [.15, .85]) for (const y of [.19, .82]) {
      context.beginPath()
      context.ellipse(size * x, size * y, 10, 12, 0, 0, 2 * Math.PI)
      context.fill()
    }
  })
  map.colorSpace = SRGBColorSpace
  const mesh = new Mesh(new PlaneGeometry(6.1, 4.55), new MeshBasicMaterial({ map, transparent: true, opacity: .57, depthWrite: false, toneMapped: false }))
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = -.001
  shadows.add(mesh)
  const spot = canvasTexture(128, (context, size) => {
    const gradient = context.createRadialGradient(size / 2, size / 2, size * .22, size / 2, size / 2, size / 2)
    gradient.addColorStop(0, '#13100b')
    gradient.addColorStop(.73, '#13100b91')
    gradient.addColorStop(1, '#13100b00')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)
  })
  spot.colorSpace = SRGBColorSpace
  for (const [x, y, z, width, opacity] of [
    [-2.05, .001, 1.55, .61, .48], [2.05, .001, 1.55, .61, .48],
    [-2.05, .001, -1.49, .61, .43], [2.05, .001, -1.49, .61, .43],
    [-.202, .583, -.031, 3.63, .96],
    [-1.91, .583, 1.34, .49, .28], [1.96, .583, 1.36, .29, .25],
    [1.807, .583, -.796, .76, .34],
  ]) {
    const contact = new Mesh(new PlaneGeometry(width, width), new MeshBasicMaterial({ map: spot, transparent: true, opacity, depthWrite: false, toneMapped: false }))
    contact.rotation.x = -Math.PI / 2
    contact.position.set(x, y, z)
    shadows.add(contact)
  }
  return shadows
}
