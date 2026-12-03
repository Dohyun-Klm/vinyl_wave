import { useEffect, useRef, useState } from 'react'
import Turntable from './Turntable'

function moveView(event) {
  if (event.pointerType !== 'mouse') return
  const room = event.currentTarget
  const { left, top, width, height } = room.getBoundingClientRect()
  room.style.setProperty('--room-look-x', `${((event.clientX - left) / width - .5) * 16}px`)
  room.style.setProperty('--room-look-y', `${((event.clientY - top) / height - .5) * 10}px`)
}

function centerView(event) {
  event.currentTarget.style.removeProperty('--room-look-x')
  event.currentTarget.style.removeProperty('--room-look-y')
}

export default function ListeningRoom({
  arriving, track, status, hasPlayer, motionPaused, onToggleMotion, onOpenShelf, onOpenDeck,
}) {
  const room = useRef(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    let visible = false
    const sync = () => setInView(visible && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .01
      sync()
    }, { threshold: .01 })
    observer.observe(room.current)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return (
    <section
      className="listening-room"
      ref={room}
      data-arriving={arriving}
      data-in-view={inView}
      data-motion-paused={motionPaused}
      aria-labelledby="room-heading"
      onPointerMove={motionPaused ? undefined : moveView}
      onPointerLeave={centerView}
    >
      <div className="room-ambience" aria-hidden="true">
        <div className="room-photo">
          <span className="room-sunlight" />
          <span className="room-steam" />
        </div>
      </div>
      <h1 className="visually-hidden" id="room-heading" tabIndex={-1}>감상석</h1>
      <button className="room-shelf" type="button" id="shelf-entry" onClick={onOpenShelf}>
        <span className="room-label room-entry-label">음반 선반</span>
      </button>
      <button className="room-deck" type="button" id="deck-entry" onClick={onOpenDeck}>
        <Turntable track={track} status={status} />
        <span className="room-label room-entry-label">턴테이블</span>
      </button>
      {track && (
        <a className="room-label room-player-link" href="#official-playback">
          {hasPlayer ? '공식 플레이어' : '현재 곡'}
        </a>
      )}
      <button className="room-label room-motion-toggle" type="button" aria-pressed={motionPaused} onClick={onToggleMotion}>
        배경 움직임 멈춤
      </button>
    </section>
  )
}
