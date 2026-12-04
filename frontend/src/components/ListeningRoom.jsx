import { useEffect, useRef, useState } from 'react'
import Turntable from './Turntable'

export default function ListeningRoom({
  arriving, track, status, position, duration, hasPlayer, motionPaused, onToggleMotion, onOpenShelf, onOpenDeck,
}) {
  const light = useRef(null)
  const [inView, setInView] = useState(false)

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
        <Turntable track={track} status={status} position={position} duration={duration} view="room" />
        <span className="room-label room-entry-label">턴테이블</span>
      </button>
      {track && (
        <a className="room-label room-player-link" href="#official-playback">
          {status === 'waiting' ? '공식 플레이어에서 재생' : hasPlayer ? '공식 플레이어 보기' : '현재 곡'}
        </a>
      )}
      <button className="room-label room-motion-toggle" type="button" disabled={arriving} aria-pressed={motionPaused} onClick={onToggleMotion}>
        배경 움직임 멈춤
      </button>
    </section>
  )
}
