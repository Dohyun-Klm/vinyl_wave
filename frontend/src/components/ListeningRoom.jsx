import { useEffect, useRef, useState } from 'react'
import PlaybackControls from './PlaybackControls'
import Turntable from './Turntable'

export default function ListeningRoom({
  arriving, turntableStyle, track, playback, queue, onSelect, onPlay, onPause, onStop, onSeek, onVolume,
  motionPaused, onToggleMotion, onOpenShelf, onOpenDeck,
}) {
  const light = useRef(null)
  const [inView, setInView] = useState(false)
  const { status, position, duration } = playback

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
          <PlaybackControls compact playback={playback} queue={queue} onSelect={onSelect}
            onPlay={onPlay} onPause={onPause} onStop={onStop} onSeek={onSeek} onVolume={onVolume} />
        </section>
      )}
    </section>
  )
}
