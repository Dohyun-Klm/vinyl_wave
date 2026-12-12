import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, CylinderGeometry,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D,
  PlaneGeometry, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { paintLabelArtwork } from './turntableLabel.js'

const recordX = -.42
const recordZ = -.02
const tau = Math.PI * 2

function texture(size, paint, color = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d'), size)
  const result = new CanvasTexture(canvas)
  if (color) result.colorSpace = SRGBColorSpace
  return result
}

function paintLabel(context, size, image, logo, copper) {
  if (image) {
    paintLabelArtwork(context, size, image)
    return
  }
  context.fillStyle = copper ? '#1c1b19' : '#e4d4ad'
  context.fillRect(0, 0, size, size)
  if (copper) return
  context.strokeStyle = '#ad9870'
  context.lineWidth = 1.3
  for (const radius of [.405, .386, .115]) {
    context.beginPath()
    context.arc(size / 2, size / 2, size * radius, 0, tau)
    context.stroke()
  }
  context.fillStyle = '#514535'
  if (logo?.naturalWidth) {
    const width = size * .64
    context.drawImage(logo, size * .18, size * .19, width, width * logo.naturalHeight / logo.naturalWidth)
  }
  context.fillRect(size * .31, size * .63, size * .38, 1)
  context.fillRect(size * .41, size * .67, size * .18, 1)
}

function makeMaterials(copper) {
  const grain = texture(512, (context, size) => {
    for (let row = 0; row < size; row++) {
      const shade = 153 + Math.round(27 * Math.sin(row * 19.41) + 13 * Math.sin(row * .35))
      context.fillStyle = `rgb(${shade}, ${shade}, ${shade})`
      context.fillRect(0, row, size, 1)
      const start = (row * 331) % size
      context.fillStyle = row % 3 ? '#1616162b' : '#f2f2f23a'
      context.fillRect(start, row, 24 + (row * 163) % 230, 1)
    }
  })
  const brushedColor = texture(512, (context, size) => {
    const light = context.createLinearGradient(0, 0, size, 0)
    light.addColorStop(0, '#c0b4a6')
    light.addColorStop(.19, '#f7ece0')
    light.addColorStop(.36, '#dad3cb')
    light.addColorStop(.58, '#ada9a4')
    light.addColorStop(.78, '#d4c6b7')
    light.addColorStop(1, '#918c86')
    context.fillStyle = light
    context.fillRect(0, 0, size, size)
    for (let row = 0; row < size; row++) {
      context.fillStyle = Math.sin(row * 16.24) > .18 ? '#2b230f18' : '#fff1d52d'
      context.fillRect((row * 331) % size - 135, row, 182 + (row * 163) % 230, 1)
    }
  }, true)
  const grooveDirection = texture(128, (context, size) => {
    const center = size / 2
    const pixels = context.createImageData(size, size)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const angle = Math.atan2(center - y, x - center)
        const offset = (y * size + x) * 4
        pixels.data[offset] = 127.5 * (1 + Math.cos(angle))
        pixels.data[offset + 1] = 127.5 * (1 + Math.sin(angle))
        pixels.data[offset + 2] = 255
        pixels.data[offset + 3] = 255
      }
    }
    context.putImageData(pixels, 0, 0)
  })
  const vinylColor = texture(1024, (context, size) => {
    context.fillStyle = '#1b1a18'
    context.fillRect(0, 0, size, size)
  }, true)
  vinylColor.anisotropy = 4
  const label = texture(256, (context, size) => paintLabel(context, size, null, null, copper), true)
  const underbody = texture(256, (context, size) => {
    context.fillStyle = '#211409'
    context.filter = 'blur(10px)'
    context.beginPath()
    context.roundRect(size * .095, size * .11, size * .81, size * .78, size * .06)
    context.fill()
  }, true)
  const shadow = texture(128, (context, size) => {
    const center = size / 2
    const fade = context.createRadialGradient(center, center, 5, center, center, center)
    fade.addColorStop(0, '#211409')
    fade.addColorStop(.48, '#211409b8')
    fade.addColorStop(1, '#21140900')
    context.fillStyle = fade
    context.fillRect(0, 0, size, size)
  }, true)

  return {
    textures: [grain, brushedColor, grooveDirection, vinylColor, label, shadow, underbody],
    label,
    vinylColor,
    brushed: new MeshPhysicalMaterial({
      map: brushedColor, metalness: .95, roughness: .49,
      roughnessMap: grain, bumpMap: grain, bumpScale: .004, anisotropy: .68,
    }),
    ...(copper && {
      copperBody: new MeshPhysicalMaterial({
        color: 0x925b48, metalness: .55, roughness: .52,
        roughnessMap: grain, bumpMap: grain, bumpScale: .004, anisotropy: .68,
      }),
    }),
    chrome: new MeshPhysicalMaterial({ color: 0xd8ccc0, metalness: 1, roughness: .20 }),
    graphite: new MeshPhysicalMaterial({ color: 0x242423, metalness: .32, roughness: .48 }),
    rubber: new MeshPhysicalMaterial({ color: 0x1c1b19, roughness: .83 }),
    record: new MeshPhysicalMaterial({
      map: vinylColor, color: copper ? 0x747474 : 0xffffff,
      roughness: copper ? .51 : .39, bumpMap: vinylColor, bumpScale: .032,
      specularIntensity: .57, anisotropy: .43, anisotropyMap: grooveDirection,
    }),
    paper: new MeshPhysicalMaterial({ map: label, roughness: .8 }),
    indicator: new MeshBasicMaterial({ color: 0x8a9d6d }),
    contact: new MeshBasicMaterial({ map: shadow, transparent: true, opacity: .74, depthWrite: false, toneMapped: false }),
    cast: new MeshBasicMaterial({ map: underbody, transparent: true, opacity: .83, depthWrite: false, toneMapped: false }),
  }
}

function piece(parent, geometry, material, x, y, z) {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function drum(parent, material, radius, height, x, y, z, segments = 64) {
  return piece(parent, new CylinderGeometry(radius, radius, height, segments), material, x, y, z)
}

function box(parent, material, width, height, depth, x, y, z, radius = .03) {
  return piece(parent, new RoundedBoxGeometry(width, height, depth, 2, radius), material, x, y, z)
}

function tabletop(parent, material, width, depth, x, z, y = .001) {
  const mesh = piece(parent, new PlaneGeometry(width, depth), material, x, y, z)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

function addChassis(deck, m) {
  tabletop(deck, m.cast, 5.58, 4.18, .10, .035)
  for (const x of [-1.91, 1.91]) {
    for (const z of [-1.37, 1.53]) {
      tabletop(deck, m.contact, .83, .70, x + .04, z + .035, .002)
      drum(deck, m.rubber, .238, .097, x, .05, z, 48)
      drum(deck, m.graphite, .208, .050, x, .101, z, 48)
    }
  }
  box(deck, m.graphite, 4.64, .083, 3.40, 0, .142, 0, .02)
  box(deck, m.copperBody ?? m.brushed, 4.72, .35, 3.48, 0, .346, 0, .022)

  for (const [x, z, radius, height] of [[-1.92, 1.27, .16, .23], [1.91, 1.10, .103, .17]]) {
    drum(deck, m.graphite, radius + .026, .017, x, .53, z)
    drum(deck, m.brushed, radius, height, x, .53 + height / 2, z)
    piece(deck, new CylinderGeometry(radius - .015, radius, .019, 48), m.brushed, x, .53 + height, z)
  }
  drum(deck, m.indicator, .024, .008, 1.97, .524, -.66, 24)
  for (const x of [-2.13, 2.13]) {
    for (const z of [-1.50, 1.50]) {
      drum(deck, m.graphite, .035, .012, x, .522, z, 20)
      const slot = piece(deck, new BoxGeometry(.039, .007, .009), m.chrome, x, .531, z)
      slot.rotation.y = -.41
    }
  }
}

function addRecord(deck, m) {
  drum(deck, m.graphite, 1.57, .044, recordX, .536, recordZ, 128)
  piece(deck, new CylinderGeometry(1.55, 1.60, .142, 128), m.chrome, recordX, .608, recordZ)
  for (const [radius, y] of [[1.59, .562], [1.574, .606], [1.558, .653]]) {
    drum(deck, m.graphite, radius, .018, recordX, y, recordZ, 128)
  }

  const dots = new InstancedMesh(new CylinderGeometry(.012, .012, .008, 8), m.chrome, 256)
  const marker = new Object3D()
  marker.rotation.order = 'YXZ'
  marker.rotation.x = Math.PI / 2
  for (let index = 0; index < dots.count; index++) {
    const row = Math.floor(index / 128)
    const angle = ((index % 128 + .5 * row) / 128) * tau
    const radius = 1.592 - .014 * row
    marker.position.set(recordX + Math.sin(angle) * radius, .573 + .038 * row, recordZ + Math.cos(angle) * radius)
    marker.rotation.y = angle
    marker.updateMatrix()
    dots.setMatrixAt(index, marker.matrix)
  }
  deck.add(dots)

  const lp = new Group()
  lp.position.set(recordX, .69, recordZ)
  deck.add(lp)
  drum(lp, m.graphite, 1.50, .022, 0, 0, 0, 128)
  const record = piece(lp, new CircleGeometry(1.497, 128), m.record, 0, .012, 0)
  record.rotation.x = -Math.PI / 2
  const label = piece(lp, new CircleGeometry(.425, 64), m.paper, 0, .014, 0)
  label.rotation.x = -Math.PI / 2
  drum(deck, m.chrome, .038, .105, recordX, .717, recordZ, 30)
  return lp
}

function addTonearm(deck, m, copper) {
  const brushed = copper ? m.graphite : m.brushed
  const chrome = copper ? m.graphite : m.chrome
  const x = 1.67
  const z = -1.19
  drum(deck, m.graphite, .31, .086, x, .56, z)
  drum(deck, chrome, .277, .032, x, .619, z)
  drum(deck, m.graphite, .242, .126, x, .676, z)
  drum(deck, brushed, .18, .123, x, .774, z)
  const lever = drum(deck, chrome, .024, .26, x + .31, .683, z + .026, 20)
  lever.rotation.z = Math.PI / 2
  box(deck, m.graphite, .122, .064, .106, x + .46, .683, z + .026, .012)
  const rest = drum(deck, m.graphite, .035, .20, 1.60, .622, .30, 20)
  box(deck, m.graphite, .096, .034, .062, rest.position.x, .726, rest.position.z, .008)
  const arm = new Group()
  arm.position.set(x, .888, z)
  deck.add(arm)
  box(arm, m.graphite, .177, .154, .209, 0, 0, -.008, .016)
  box(arm, brushed, .292, .044, .211, 0, .093, -.036, .009)
  for (const side of [-.128, .128]) {
    box(arm, chrome, .035, .214, .192, side, 0, -.037, .009)
    const pin = drum(arm, m.graphite, .035, .010, side * 1.16, 0, -.037, 24)
    pin.rotation.z = Math.PI / 2
  }
  const weight = drum(arm, brushed, .14, .26, 0, .025, -.245, 64)
  weight.rotation.x = Math.PI / 2
  const weightRim = drum(arm, chrome, .143, .022, 0, .025, -.35, 64)
  weightRim.rotation.x = Math.PI / 2
  const course = new CatmullRomCurve3([
    new Vector3(0, 0, .08), new Vector3(.035, .013, .56), new Vector3(.048, -.008, 1.11),
    new Vector3(-.037, -.053, 1.44), new Vector3(-.205, -.087, 1.64),
    new Vector3(-.25, -.097, 1.90),
  ])
  piece(arm, new TubeGeometry(course, 45, .034, 14, false), chrome, 0, 0, 0)
  box(arm, brushed, .196, .050, .283, -.25, -.115, 1.99, .009)
  box(arm, m.graphite, .157, .053, .158, -.25, -.162, 2.054, .009)
  box(arm, m.chrome, .103, .016, .043, -.25, -.19, 2.107, .005)
  piece(arm, new CylinderGeometry(.011, .003, .024, 10), m.chrome, -.25, -.205, 2.098)
  for (const headZ of [1.94, 2.06]) {
    for (const headX of [-.303, -.197]) drum(arm, m.graphite, .012, .008, headX, -.087, headZ, 16)
  }
  return arm
}

export function makeTurntableModel(onTextureLoad, copper) {
  const deck = new Group()
  const m = makeMaterials(copper)
  addChassis(deck, m)
  const lp = addRecord(deck, m)
  const arm = addTonearm(deck, m, copper)
  const logo = copper ? null : new Image()
  let artwork
  function label(image) {
    artwork = image
    paintLabel(m.label.image.getContext('2d'), m.label.image.width, image, logo, copper)
    m.label.needsUpdate = true
  }
  if (logo) {
    logo.onload = () => {
      if (artwork) return
      label()
      onTextureLoad()
    }
    logo.src = '/vinyl_wave_logo.png'
  }
  const vinylPhoto = new Image()
  vinylPhoto.onload = () => {
    const canvas = m.vinylColor.image
    const inset = vinylPhoto.naturalWidth * .02
    const diameter = vinylPhoto.naturalWidth - inset * 2
    const context = canvas.getContext('2d')
    context.filter = 'brightness(1.5)'
    context.drawImage(vinylPhoto, inset, inset, diameter, diameter, 0, 0, canvas.width, canvas.height)
    m.vinylColor.needsUpdate = true
    onTextureLoad()
  }
  vinylPhoto.src = '/scenes/pressed-vinyl.webp'

  return {
    deck, lp, arm,
    label,
    dispose() {
      if (logo) logo.onload = null
      vinylPhoto.onload = null
      deck.traverse(object => object.geometry?.dispose())
      for (const [name, value] of Object.entries(m)) {
        if (name !== 'textures' && !m.textures.includes(value)) value.dispose()
      }
      for (const map of m.textures) map.dispose()
    },
  }
}
