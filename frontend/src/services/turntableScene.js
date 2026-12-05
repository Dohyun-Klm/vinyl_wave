import {
  ACESFilmicToneMapping, CanvasTexture, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Vector3, WebGLRenderer,
} from 'three'
import { makeTurntableModel } from './turntableModel.js'

const revolution = 2 * Math.PI
const recordSpeed = revolution / 1.8
const parked = -.055
const outerGroove = -.31
const innerGroove = -.69

export function turntablePose(previous, status, seconds, reduced, progress = 0) {
  const engaged = status === 'playing' || status === 'paused' || status === 'buffering'
  const target = engaged ? outerGroove + (innerGroove - outerGroove) * progress : parked
  const armError = target - previous.arm
  const arm = reduced || Math.abs(armError) < .001
    ? target
    : previous.arm + armError * (1 - Math.exp(-12 * seconds))
  const spinning = status === 'playing' && !reduced
  return {
    arm,
    record: spinning ? (previous.record + seconds * recordSpeed) % revolution : previous.record,
    moving: spinning || arm !== target,
  }
}

function reflectCafe(renderer, silver) {
  const room = new Scene()
  room.background = new Color(0x746d64)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')
  const glow = context.createRadialGradient(64, 64, 4, 64, 64, 64)
  glow.addColorStop(0, '#fff')
  glow.addColorStop(.48, '#fff9')
  glow.addColorStop(1, '#fff0')
  context.fillStyle = glow
  context.fillRect(0, 0, 128, 128)
  const diffused = new CanvasTexture(canvas)
  const origin = new Vector3()
  // The left window and its mullions should read as distinct reflections in the LP.
  for (const [width, height, x, y, z, color, intensity, map] of [
    [1.6, 4.6, -5.4, 3.6, -3.8, 0xffe1b1, 2.2],
    [1.4, 4.6, -6, 3.6, -2.1, 0xffebcf, 3.1],
    [1.4, 4.6, -6.6, 3.6, -.35, 0xfff1d9, 1.5],
    [5.5, 3.7, .5, -2.9, 6, 0xd6ba9e, .94, diffused],
    [1.5, 3.6, -1.5, -1.6, 5.4, 0xffe1b8, 2.6, diffused],
    [2, 3, 1.4, -2.1, 5.4, 0xdceaff, 1.5, diffused],
    [4.5, 5.8, -.8, 3.85, -5.2, 0xffedd7, 1.6, diffused],
    [1.4, 3.6, -1.7, 2.4, -4.85, 0xffdbab, 2.5, diffused],
    [2.2, 5.3, 2.3, 4.1, -5.3, 0xe8e8fa, 1.2, diffused],
    ...(silver ? [
      [1.05, 3.4, -2.4, 2.85, -5.1, 0xfff0dc, 3.6],
      [.75, 3.1, -.85, 3.4, -5.8, 0xfff7ec, 2.9],
      [1.9, 3.2, -1.8, -2.15, 6.1, 0xf4e6d4, 2.6, diffused],
      [1.15, 3.1, 1.8, -2.45, 5.8, 0xfff0e0, 1.9, diffused],
    ] : []),
  ]) {
    const face = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({
      color: new Color(color).multiplyScalar(intensity),
      map: map ?? null,
      transparent: Boolean(map),
      depthWrite: !map,
    }))
    face.position.set(x, y, z)
    face.lookAt(origin)
    room.add(face)
  }
  const pmrem = new PMREMGenerator(renderer)
  const reflection = pmrem.fromScene(room, silver ? .023 : .041)
  for (const face of room.children) {
    face.geometry.dispose()
    face.material.dispose()
  }
  diffused.dispose()
  pmrem.dispose()
  return reflection
}

export function mountTurntable(host, view, silverModel) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  const scene = new Scene()
  const close = view === 'detail'
  const camera = new PerspectiveCamera(25, 1, .1, 50)
  const start = silverModel ? new Vector3(0, 7.238, 11.391) : new Vector3(.20, 3.44, 11)
  const end = !close ? start : silverModel ? new Vector3(0, 6.33, 9.90) : new Vector3(1.5, 5.65, 8.1)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const model = silverModel ?? makeTurntableModel(requestDraw)
  renderer.domElement.dataset.model = model.deck.userData.sculptRuntime ? 'silver' : 'c'
  const environment = reflectCafe(renderer, Boolean(silverModel))

  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  scene.environment = environment.texture
  scene.add(model.deck, new HemisphereLight(0xffedcf, 0x594538, .38))
  if (model.lights) scene.add(model.lights)
  const daylight = new DirectionalLight(0xffdfae, 1.8)
  daylight.position.set(-5, 7, -2.1)
  daylight.castShadow = true
  daylight.shadow.autoUpdate = false
  daylight.shadow.mapSize.set(512, 512)
  Object.assign(daylight.shadow.camera, { left: -3.7, right: 3.7, bottom: -3, top: 3, near: 4, far: 13 })
  daylight.shadow.camera.updateProjectionMatrix()
  daylight.shadow.normalBias = .012
  daylight.shadow.radius = 4
  scene.add(daylight)
  model.deck.traverse(object => {
    if (object.isMesh && !object.material.transparent) {
      object.castShadow = true
      object.receiveShadow = true
    }
  })
  const counter = new Mesh(new PlaneGeometry(7.2, 5.5), new ShadowMaterial({ color: 0x382012, opacity: .27 }))
  counter.visible = !silverModel
  counter.position.y = .003
  counter.rotation.x = -Math.PI / 2
  counter.receiveShadow = true
  scene.add(counter)
  const bounce = new DirectionalLight(0xc9d4e0, .3)
  bounce.position.set(4, 3, -4)
  scene.add(bounce)
  host.append(renderer.domElement)

  let open = true
  let contextLost = false
  let visible = false
  let job = 0
  let last = null
  let startTime
  let firstPose = true
  let pose = { arm: parked, record: 0 }
  let shadowArm
  let status = 'idle'
  let currentArtwork
  let progress = 0
  const horizontal = close ? (silverModel ? 29.5 : 34) : 31.5

  function draw(time) {
    job = 0
    if (!visible || document.hidden || contextLost) {
      last = null
      return
    }
    const seconds = last === null ? 0 : Math.min((time - last) / 1000, .05)
    startTime ??= time
    last = time
    const approach = !close || motion.matches ? 1 : Math.min(1, (time - startTime) / 440)
    camera.position.copy(start).lerp(end, 1 - (1 - approach) ** 3)
    camera.lookAt(0, close ? .30 : .29, 0)
    pose = turntablePose(pose, status, seconds, motion.matches, progress)
    if (model.pose) model.pose(pose.record, pose.arm)
    else {
      model.lp.rotation.y = pose.record
      model.arm.rotation.y = pose.arm
    }
    if (shadowArm === undefined || Math.abs(pose.arm - shadowArm) >= .018 || (!pose.moving && pose.arm !== shadowArm)) {
      daylight.shadow.needsUpdate = true
      shadowArm = pose.arm
    }
    renderer.render(scene, camera)
    host.dataset.renderer = 'webgl'
    if (pose.moving || approach < 1) requestDraw()
    else last = null
  }

  function requestDraw() {
    if (open && !job && visible && !document.hidden && !contextLost) job = requestAnimationFrame(draw)
  }

  function resize() {
    const { clientWidth, clientHeight } = host
    if (!clientWidth || !clientHeight) return
    camera.aspect = clientWidth / clientHeight
    camera.fov = 2 * Math.atan(Math.tan(horizontal * Math.PI / 360) / camera.aspect) * 180 / Math.PI
    camera.updateProjectionMatrix()
    renderer.setSize(clientWidth, clientHeight, false)
    requestDraw()
  }

  function lost(event) {
    event.preventDefault()
    contextLost = true
    delete host.dataset.renderer
  }

  function restored() {
    contextLost = false
    daylight.shadow.needsUpdate = true
    requestDraw()
  }

  const sizes = new ResizeObserver(resize)
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (!visible) last = null
    requestDraw()
  })
  sizes.observe(host)
  viewport.observe(host)
  motion.addEventListener('change', requestDraw)
  document.addEventListener('visibilitychange', requestDraw)
  renderer.domElement.addEventListener('webglcontextlost', lost)
  renderer.domElement.addEventListener('webglcontextrestored', restored)

  return {
    update({ status: nextStatus, artworkUrl, position, duration }) {
      const nextProgress = duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0
      const poseChanged = status !== nextStatus || nextProgress !== progress
      progress = nextProgress
      if (firstPose) {
        pose.record = (position * recordSpeed) % revolution
        pose = turntablePose(pose, nextStatus, 0, true, progress)
        firstPose = false
      }
      status = nextStatus
      if (currentArtwork !== artworkUrl) {
        currentArtwork = artworkUrl
        model.label()
        if (artworkUrl) {
          const image = new Image()
          image.crossOrigin = 'anonymous'
          image.onload = () => {
            if (open && artworkUrl === currentArtwork) {
              model.label(image)
              requestDraw()
            }
          }
          image.src = artworkUrl
        }
        requestDraw()
      } else if (poseChanged) {
        requestDraw()
      }
    },
    dispose() {
      open = false
      cancelAnimationFrame(job)
      sizes.disconnect()
      viewport.disconnect()
      motion.removeEventListener('change', requestDraw)
      document.removeEventListener('visibilitychange', requestDraw)
      renderer.domElement.removeEventListener('webglcontextlost', lost)
      renderer.domElement.removeEventListener('webglcontextrestored', restored)
      model.dispose()
      environment.dispose()
      daylight.shadow.dispose()
      counter.geometry.dispose()
      counter.material.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
      delete host.dataset.renderer
    },
  }
}
