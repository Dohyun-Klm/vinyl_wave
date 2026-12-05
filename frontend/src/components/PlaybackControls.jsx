import { useRef } from 'react'
import { trackKey } from '../services/playerState'

const icons = {
  previous: 'M5 5v14h2V5zm13 0L8 12l10 7z',
  next: 'M17 5v14h2V5zM6 5v14l10-7z',
  play: 'M8 5v14l11-7z',
  pause: 'M7 5h3v14H7zm7 0h3v14h-3z',
  stop: 'M6 6h12v12H6z',
}

function TransportButton({ id, buttonRef, icon, label, disabled, onClick, primary }) {
  return (
    <button id={id} ref={buttonRef} type="button" className={primary ? 'button-primary' : 'button-secondary'}
      aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor"><path d={icons[icon]} /></svg>
    </button>
  )
}

function timeLabel(seconds) {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export default function PlaybackControls({ playback, queue, onSelect, onPlay, onPause, onStop, onSeek, onVolume, compact = false }) {
  const playButton = useRef(null)
  const { track, status, position, duration, volume, ready, seekable } = playback
  const terminal = ['error', 'ended', 'stopped'].includes(status)
  const active = track && trackKey(track)
  const index = queue.findIndex(entry => trackKey(entry) === active)
  const previous = queue[index - 1]
  const next = queue[index + 1]
  const pause = compact && (status === 'playing' || (status === 'buffering' && seekable))
  const starting = compact && status === 'buffering' && !seekable

  function shift(item, isEdge) {
    onSelect(item)
    if (isEdge) requestAnimationFrame(() => playButton.current?.focus({ preventScroll: true }))
  }

  return (
    <>
      <label className="player-progress">
        <span className="player-time">
          <span>재생 위치</span>
          <span aria-hidden="true">{timeLabel(position)} / {duration ? timeLabel(duration) : '–:––'}</span>
        </span>
        <input type="range" min={0} max={duration || 1} step="any" value={Math.min(position, duration || 1)}
          aria-valuetext={timeLabel(position)} disabled={!seekable || !duration || terminal}
          onChange={event => onSeek(event.currentTarget.valueAsNumber)} />
      </label>
      <div className="player-actions">
        <div className="transport" aria-label="재생 제어" role="group">
          <TransportButton icon="previous" label="이전 곡" disabled={!previous} onClick={() => shift(previous, index === 1)} />
          <TransportButton id={compact ? undefined : 'player-open'} buttonRef={playButton} icon={pause ? 'pause' : 'play'}
            label={pause ? '일시정지' : '재생'} disabled={!track || starting} onClick={pause ? onPause : onPlay} primary />
          {!compact && (
            <>
              <TransportButton icon="pause" label="일시정지" disabled={!ready || terminal} onClick={onPause} />
              <TransportButton icon="stop" label="정지" disabled={!track || status === 'stopped'} onClick={onStop} />
            </>
          )}
          <TransportButton icon="next" label="다음 곡" disabled={!next} onClick={() => shift(next, index === queue.length - 2)} />
        </div>
        <label className="player-volume">
          볼륨
          <input type="range" min={0} max={100} value={volume ?? 100}
            aria-valuetext={volume === null ? '기본 볼륨' : `${Math.round(volume)}%`} disabled={!ready || terminal}
            onChange={event => onVolume(event.currentTarget.valueAsNumber)} />
        </label>
      </div>
    </>
  )
}
