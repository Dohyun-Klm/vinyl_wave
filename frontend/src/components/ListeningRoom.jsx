import { useEffect, useRef, useState } from 'react'
import PlaybackControls from './PlaybackControls'
import Turntable from './Turntable'

export default function ListeningRoom({
  arriving, turntableStyle, track, playback, queue, onSelect, onPlay, onPause, onSeek, onVolume,
  motionPaused, onToggleMotion, onOpenShelf, onOpenDeck,
}) {
  const light = useRef(null)
  const [inView, setInView] = useState(false)
  const [fullscreen, setFullscreen] = useState(() => document.fullscreenElement === document.documentElement)
  const [fullscreenError, setFullscreenError] = useState(false)
  const { status, position, duration } = playback
  const fullscreenLabel = fullscreen ? '전체화면 종료' : '전체화면'

  useEffect(() => {
    let visible = false
    const sync = () => setInView(visible && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(light.current)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  useEffect(() => {
    function syncFullscreen() {
      setFullscreen(document.fullscreenElement === document.documentElement)
      setFullscreenError(false)
    }
    document.addEventListener('fullscreenchange', syncFullscreen)
    return () => document.removeEventListener('fullscreenchange', syncFullscreen)
  }, [])

  async function toggleFullscreen() {
    try {
      setFullscreenError(false)
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFullscreenError(true)
    }
  }

  return (
    <section className="listening-room" aria-labelledby="room-heading">
      <div className="room-ambience" aria-hidden="true">
        <div className="room-window-light" ref={light} data-moving={inView && !motionPaused && !arriving} />
      </div>
      <h1 className="visually-hidden" id="room-heading" tabIndex={-1}>감상석</h1>
      <button className="room-shelf" type="button" id="shelf-entry" disabled={arriving} onClick={onOpenShelf}>
        <span className="room-label room-entry-label">음반 선반</span>
      </button>
      <button className="room-deck" type="button" id="deck-entry" disabled={arriving} onClick={onOpenDeck}>
        <Turntable variant={turntableStyle} track={track} status={status} position={position} duration={duration} view="room" />
        <span className="room-label room-entry-label">턴테이블</span>
      </button>
      <button className="room-label room-motion-toggle" type="button" disabled={arriving} aria-pressed={motionPaused} onClick={onToggleMotion}>
        배경 움직임 멈춤
      </button>
      {track && !arriving && (
        <section className="room-quick-player" aria-label="감상석 재생 조작">
          <div className="room-playing">
            <strong title={track.title} aria-live="polite">{track.title}</strong>
            {(status === 'error' || status === 'manual') && (
              <a className="media-link-discover" href={track.sourceUrl} target="_blank" rel="noopener">원본에서 열기</a>
            )}
            {status === 'blocked' && <a className="media-link-discover" href="#official-playback">TV에서 재생</a>}
          </div>
          <PlaybackControls playback={playback} queue={queue} onSelect={onSelect}
            onPlay={onPlay} onPause={onPause} onSeek={onSeek} onVolume={onVolume} />
        </section>
      )}
      <button type="button" className="room-label room-fullscreen" aria-label={fullscreenLabel} title={fullscreenLabel}
        disabled={arriving || !document.fullscreenEnabled} onClick={toggleFullscreen}>
        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d={fullscreen ? 'M3 7h4V3m10 4h-4V3M3 13h4v4m10-4h-4v4' : 'M3 7V3h4m10 4V3h-4M3 13v4h4m10-4v4h-4'} />
        </svg>
        <span>{fullscreenLabel}</span>
      </button>
      {fullscreenError && <p className="room-label room-fullscreen-error" role="status">전체화면을 전환하지 못했어요.</p>}
    </section>
  )
}
