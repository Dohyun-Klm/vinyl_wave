import { useEffect, useRef } from 'react'
import './Turntable.css'

export default function Turntable({ track, status = 'idle', position = 0, duration = 0, view = 'detail' }) {
  const host = useRef(null)
  const activeScene = useRef(null)
  const playback = useRef(null)
  const artworkUrl = track?.artworkUrl
  const useSilverModel = new URLSearchParams(window.location.search).get('turntable') !== 'c'

  useEffect(() => {
    playback.current = { status, artworkUrl, position, duration }
    activeScene.current?.update(playback.current)
  }, [status, artworkUrl, position, duration])

  useEffect(() => {
    let mounted = true
    async function mount() {
      const { mountTurntable } = await import('../services/turntableScene.js')
      let model
      if (useSilverModel) {
        const { makeSilverTurntable } = await import('../services/silver-turntable/sculpt-turntable-model.js')
        if (mounted) model = await makeSilverTurntable({ cafe: true })
      }
      if (!mounted || !host.current) {
        model?.dispose()
        return
      }
      try {
        activeScene.current = mountTurntable(host.current, view, model)
        activeScene.current.update(playback.current)
      } catch (error) {
        if (!activeScene.current) model?.dispose()
        throw error
      }
    }
    mount().catch(() => {})
    return () => {
      mounted = false
      activeScene.current?.dispose()
      activeScene.current = null
    }
  }, [view, useSilverModel])

  const fallback = useSilverModel ? `/scenes/silver-turntable-${view}.webp` : '/scenes/oak-turntable-fallback.webp'

  return (
    <span className="turntable" data-view={view} data-status={status} data-model={useSilverModel ? 'silver' : undefined} aria-hidden="true" ref={host}>
      <img className="turntable-fallback" src={fallback} alt="" draggable="false" />
    </span>
  )
}
