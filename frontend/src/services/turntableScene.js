import {
  ACESFilmicToneMapping, DirectionalLight, HemisphereLight, PerspectiveCamera,
  PMREMGenerator, Scene, Vector3, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { makeTurntableModel } from './turntableModel.js'

const revolution = 2 * Math.PI
const recordSpeed = revolution / 1.8
const parked = -.015
const onRecord = -.53

export function turntablePose(previous, status, seconds, reduced) {
  const engaged = status === 'playing' || status === 'paused' || status === 'buffering'
  const target = engaged ? onRecord : parked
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

export function mountTurntable(host, view) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true })
  const scene = new Scene()
  const close = view === 'detail'
  const camera = new PerspectiveCamera(25, 1, .1, 50)
  const start = new Vector3(.55, 3.55, 10.5)
  const end = close ? new Vector3(1.65, 5.7, 8.8) : start
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const model = makeTurntableModel()
  const softbox = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  const environment = pmrem.fromScene(softbox, .055)
  softbox.dispose()
  pmrem.dispose()

  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  scene.environment = environment.texture
  scene.environmentIntensity = .92
  scene.environmentRotation.y = .42
  scene.add(model.deck, new HemisphereLight(0xffedcf, 0x594538, .65))
  const daylight = new DirectionalLight(0xffdfae, 1.65)
  daylight.position.set(-4.5, 7, 3.2)
  scene.add(daylight)
  const bounce = new DirectionalLight(0xc9d4e0, .6)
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
  let status = 'idle'
  let currentArtwork
  const horizontal = close ? 34.5 : 31.5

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
    camera.lookAt(0, close ? .39 : .35, 0)
    pose = turntablePose(pose, status, seconds, motion.matches)
    model.lp.rotation.y = pose.record
    model.arm.rotation.y = pose.arm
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
    update({ status: nextStatus, artworkUrl, position }) {
      if (firstPose) {
        pose.record = (position * recordSpeed) % revolution
        pose = turntablePose(pose, nextStatus, 0, true)
        firstPose = false
      }
      const stateChanged = status !== nextStatus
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
      } else if (stateChanged) {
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
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
      delete host.dataset.renderer
    },
  }
}
