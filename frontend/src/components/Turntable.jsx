import { useEffect, useRef } from 'react'
import './Turntable.css'

export default function Turntable({ track, status = 'idle', position = 0, duration = 0, view = 'detail' }) {
  const host = useRef(null)
  const activeScene = useRef(null)
  const playback = useRef(null)
  const artworkUrl = track?.artworkUrl

  useEffect(() => {
    playback.current = { status, artworkUrl, position, duration }
    activeScene.current?.update(playback.current)
  }, [status, artworkUrl, position, duration])

  useEffect(() => {
    let mounted = true
    import('../services/turntableScene.js').then(({ mountTurntable }) => {
      if (!mounted || !host.current) return
      activeScene.current = mountTurntable(host.current, view)
      activeScene.current.update(playback.current)
    }).catch(() => {})
    return () => {
      mounted = false
      activeScene.current?.dispose()
      activeScene.current = null
    }
  }, [view])

  return (
    <span className="turntable" data-view={view} data-status={status} aria-hidden="true" ref={host}>
      <img className="turntable-fallback" src="/scenes/oak-turntable-fallback.webp" alt="" draggable="false" />
    </span>
  )
}
