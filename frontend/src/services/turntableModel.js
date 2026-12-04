import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, CylinderGeometry,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D,
  PlaneGeometry, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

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

function paintLabel(context, size, image) {
  context.fillStyle = '#e4d4ad'
  context.fillRect(0, 0, size, size)
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight)
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size)
    return
  }
  context.strokeStyle = '#ad9870'
  context.lineWidth = 1.3
  for (const radius of [.405, .386, .115]) {
    context.beginPath()
    context.arc(size / 2, size / 2, size * radius, 0, tau)
    context.stroke()
  }
  context.fillStyle = '#514535'
  context.font = '600 18px Georgia'
  context.textAlign = 'center'
  context.fillText('Vinyl Wave', size / 2, size * .34)
  context.fillRect(size * .31, size * .63, size * .38, 1)
  context.fillRect(size * .41, size * .67, size * .18, 1)
}

function makeMaterials() {
  const grain = texture(384, (context, size) => {
    for (let row = 0; row < size; row++) {
      const shade = 143 + Math.round(24 * Math.sin(row * 19.41) + 11 * Math.sin(row * .35))
      context.fillStyle = `rgb(${shade}, ${shade}, ${shade})`
      context.fillRect(0, row, size, 1)
    }
  })
  const grooves = texture(768, (context, size) => {
    context.fillStyle = '#858585'
    context.fillRect(0, 0, size, size)
    context.lineWidth = .7
    for (let radius = 100; radius < size / 2; radius += 1.57) {
      context.strokeStyle = Math.floor(radius) % 11 === 0 ? '#555555' : '#999999'
      context.beginPath()
      context.arc(size / 2, size / 2, radius, 0, tau)
      context.stroke()
    }
  })
  const recordColor = texture(768, (context, size) => {
    const center = size / 2
    const bands = context.createRadialGradient(center, center, 100, center, center, center)
    bands.addColorStop(0, '#181614')
    bands.addColorStop(.25, '#1d1b19')
    bands.addColorStop(.47, '#1a1816')
    bands.addColorStop(.52, '#201e1b')
    bands.addColorStop(.68, '#1c1a18')
    bands.addColorStop(.71, '#171614')
    bands.addColorStop(.76, '#1c1a18')
    bands.addColorStop(.95, '#1a1917')
    bands.addColorStop(1, '#23211e')
    context.fillStyle = bands
    context.fillRect(0, 0, size, size)
  }, true)
  const label = texture(256, paintLabel, true)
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
    textures: [grain, grooves, recordColor, label, shadow],
    label,
    brushed: new MeshPhysicalMaterial({
      color: 0x9f9688, metalness: .98, roughness: .53,
      bumpMap: grain, bumpScale: .003, anisotropy: .36,
    }),
    chrome: new MeshPhysicalMaterial({ color: 0xb7ad9e, metalness: 1, roughness: .27 }),
    graphite: new MeshPhysicalMaterial({ color: 0x242423, metalness: .32, roughness: .48 }),
    rubber: new MeshPhysicalMaterial({ color: 0x1c1b19, roughness: .83 }),
    record: new MeshPhysicalMaterial({
      map: recordColor, roughness: .42, bumpMap: grooves, bumpScale: .006,
      specularIntensity: .19, clearcoat: .05, clearcoatRoughness: .31, anisotropy: .31,
    }),
    paper: new MeshPhysicalMaterial({ map: label, roughness: .8 }),
    indicator: new MeshBasicMaterial({ color: 0x8a9d6d }),
    contact: new MeshBasicMaterial({ map: shadow, transparent: true, opacity: .74, depthWrite: false, toneMapped: false }),
    cast: new MeshBasicMaterial({ map: shadow, transparent: true, opacity: .88, depthWrite: false, toneMapped: false }),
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
  tabletop(deck, m.cast, 5.9, 4.55, .34, -.18)
  for (const x of [-1.91, 1.91]) {
    for (const z of [-1.44, 1.53]) {
      tabletop(deck, m.contact, .83, .70, x + .04, z + .035, .002)
      drum(deck, m.rubber, .23, .116, x, .059, z, 32)
      drum(deck, m.graphite, .205, .144, x, .171, z, 32)
    }
  }
  box(deck, m.graphite, 4.61, .075, 3.38, 0, .245, 0, .035)
  box(deck, m.brushed, 4.72, .217, 3.48, 0, .385, 0, .046)
  box(deck, m.chrome, 4.65, .031, 3.41, 0, .493, 0, .014)
  box(deck, m.brushed, 4.62, .032, 3.39, 0, .507, 0, .014)

  for (const [x, z, radius] of [[-1.95, 1.24, .15], [1.86, 1.17, .109], [1.92, .72, .08]]) {
    drum(deck, m.graphite, radius + .034, .017, x, .53, z)
    drum(deck, m.brushed, radius, .15, x, .60, z)
    drum(deck, m.chrome, radius - .008, .018, x, .682, z)
  }
  drum(deck, m.indicator, .036, .013, 2.04, .527, 1.39, 24)
  for (const x of [-2.13, 2.13]) {
    for (const z of [-1.50, 1.50]) {
      drum(deck, m.graphite, .040, .016, x, .522, z, 20)
      const slot = piece(deck, new BoxGeometry(.037, .008, .012), m.chrome, x, .533, z)
      slot.rotation.y = -.41
    }
  }
}

function addRecord(deck, m) {
  drum(deck, m.graphite, 1.53, .041, recordX, .536, recordZ, 128)
  drum(deck, m.chrome, 1.56, .104, recordX, .604, recordZ, 128)
  drum(deck, m.graphite, 1.563, .039, recordX, .594, recordZ, 128)
  drum(deck, m.brushed, 1.565, .012, recordX, .620, recordZ, 128)

  const dots = new InstancedMesh(new BoxGeometry(.018, .012, .012), m.chrome, 128)
  const marker = new Object3D()
  for (let index = 0; index < dots.count; index++) {
    const angle = index / dots.count * tau
    marker.position.set(recordX + Math.sin(angle) * 1.566, .597, recordZ + Math.cos(angle) * 1.566)
    marker.rotation.y = angle
    marker.updateMatrix()
    dots.setMatrixAt(index, marker.matrix)
  }
  deck.add(dots)

  const lp = new Group()
  lp.position.set(recordX, .674, recordZ)
  deck.add(lp)
  drum(lp, m.graphite, 1.50, .035, 0, 0, 0, 128)
  const record = piece(lp, new CircleGeometry(1.497, 128), m.record, 0, .019, 0)
  record.rotation.x = -Math.PI / 2
  const label = piece(lp, new CircleGeometry(.405, 64), m.paper, 0, .021, 0)
  label.rotation.x = -Math.PI / 2
  drum(deck, m.chrome, .038, .105, recordX, .717, recordZ, 30)
  return lp
}

function addTonearm(deck, m) {
  const x = 1.67
  const z = -1.19
  drum(deck, m.graphite, .316, .058, x, .548, z)
  drum(deck, m.brushed, .254, .151, x, .647, z)
  drum(deck, m.chrome, .176, .151, x, .774, z)
  const arm = new Group()
  arm.position.set(x, .888, z)
  deck.add(arm)
  box(arm, m.brushed, .262, .207, .198, 0, 0, 0, .025)
  const weight = drum(arm, m.chrome, .145, .22, 0, .026, -.24, 48)
  weight.rotation.x = Math.PI / 2
  const course = new CatmullRomCurve3([
    new Vector3(0, 0, .08), new Vector3(.035, .013, .56), new Vector3(.048, -.008, 1.11),
    new Vector3(-.037, -.053, 1.44), new Vector3(-.205, -.087, 1.64),
    new Vector3(-.25, -.097, 1.90),
  ])
  piece(arm, new TubeGeometry(course, 45, .046, 12, false), m.chrome, 0, 0, 0)
  const head = box(arm, m.graphite, .208, .055, .32, -.25, -.118, 1.99, .014)
  head.rotation.y = -.08
  box(arm, m.brushed, .168, .054, .105, -.25, -.171, 2.078, .011)
  piece(arm, new CylinderGeometry(.015, .004, .028, 10), m.chrome, -.25, -.206, 2.098)
  for (const headX of [-.304, -.198]) drum(arm, m.chrome, .021, .014, headX, -.083, 1.997, 16)
  return arm
}

export function makeTurntableModel() {
  const deck = new Group()
  const m = makeMaterials()
  addChassis(deck, m)
  const lp = addRecord(deck, m)
  const arm = addTonearm(deck, m)

  return {
    deck, lp, arm,
    label(image) {
      paintLabel(m.label.image.getContext('2d'), m.label.image.width, image)
      m.label.needsUpdate = true
    },
    dispose() {
      deck.traverse(object => object.geometry?.dispose())
      for (const [name, value] of Object.entries(m)) {
        if (name !== 'textures' && name !== 'label') value.dispose()
      }
      for (const map of m.textures) map.dispose()
    },
  }
}
