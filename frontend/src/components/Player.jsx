import Cover from './Cover'
import Turntable from './Turntable'
import { playbackLabels, platformNames, trackKey } from '../services/playerState'

const icons = {
  previous: 'M5 5v14h2V5zm13 0L8 12l10 7z',
  next: 'M17 5v14h2V5zM6 5v14l10-7z',
  play: 'M8 5v14l11-7z',
  pause: 'M7 5h3v14H7zm7 0h3v14h-3z',
  stop: 'M6 6h12v12H6z',
}

function TransportButton({ id, icon, label, disabled, onClick, primary }) {
  return (
    <button id={id} type="button" className={primary ? 'button-primary' : 'button-secondary'} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor"><path d={icons[icon]} /></svg>
    </button>
  )
}

function Queue({ entries, active, onSelect, onMove, onRemove, onOpenShelf }) {
  function focusEntry(entry) {
    const id = entry ? `queue-${trackKey(entry)}` : 'queue-open-shelf'
    requestAnimationFrame(() => document.getElementById(id)?.focus())
  }

  return (
    <aside className="queue-sheet" aria-labelledby="queue-title">
      <h2 id="queue-title">현재 대기열</h2>
      {entries.length === 0 ? <p>대기열이 비어 있어요.</p> : (
        <ol className="queue-list">
          {entries.map((entry, index) => {
            const key = trackKey(entry)
            return (
              <li key={key}>
                <button type="button" id={`queue-${key}`} className="track-pick" aria-current={key === active ? 'true' : undefined} onClick={() => onSelect(entry)}>
                  <Cover className="cover-small" src={entry.artworkUrl} />
                  <span><strong>{entry.title}</strong><small>{entry.artist || platformNames[entry.platform]}</small></span>
                </button>
                <div className="queue-edit">
                  <button type="button" aria-label={`${entry.title} 위로`} disabled={index === 0} onClick={() => {
                    onMove(index, -1)
                    focusEntry(entry)
                  }}>
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m3 10 5-5 5 5" /></svg>
                  </button>
                  <button type="button" aria-label={`${entry.title} 아래로`} disabled={index === entries.length - 1} onClick={() => {
                    onMove(index, 1)
                    focusEntry(entry)
                  }}>
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>
                  </button>
                  <button type="button" aria-label={`${entry.title} 대기열에서 제거`} onClick={() => {
                    onRemove(entry)
                    focusEntry(entries[index + 1] || entries[index - 1])
                  }}>
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" /></svg>
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <button type="button" id="queue-open-shelf" className="button-secondary" onClick={onOpenShelf}>음반 고르기</button>
    </aside>
  )
}

function timeLabel(seconds) {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export default function Player({
  playback, displayedTrack, queue, onSelect, onMove, onRemove, onPlay, onPause, onStop,
  onSeek, onVolume, onOpenShelf, onSaveTrack,
}) {
  const { track, status, position, duration, volume, ready, seekable, notice } = playback
  const terminal = ['error', 'ended', 'stopped'].includes(status)
  const active = track && trackKey(track)
  const index = queue.findIndex(entry => trackKey(entry) === active)
  const previous = queue[index - 1]
  const next = queue[index + 1]

  function shift(item, isEdge) {
    onSelect(item)
    if (isEdge) requestAnimationFrame(() => document.getElementById('player-open')?.focus())
  }

  return (
    <section className="player-layout" aria-labelledby="player-heading">
      <div className="player-station">
        <h1 id="player-heading" tabIndex={-1}>턴테이블</h1>
        <div className="player-deck"><Turntable track={displayedTrack} status={status} position={position} duration={duration} /></div>
        <div className="player-controls">
          <div className="now-playing">
            <Cover className="cover-small" src={displayedTrack?.artworkUrl} alt={displayedTrack?.album || ''} />
            <div>
              <h2>{displayedTrack?.title || '선택한 음반 없음'}</h2>
              {displayedTrack && <p>{displayedTrack.artist || platformNames[displayedTrack.platform]}</p>}
            </div>
          </div>
          <p className="playback-status" role="status">{playbackLabels[status]} {notice}</p>
          <label className="player-progress">
            <span className="player-time">
              <span>재생 위치</span>
              <span aria-hidden="true">{timeLabel(position)} / {duration ? timeLabel(duration) : '–:––'}</span>
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step="any"
              value={Math.min(position, duration || 1)}
              aria-valuetext={timeLabel(position)}
              disabled={!seekable || !duration || terminal}
              onChange={event => onSeek(event.currentTarget.valueAsNumber)}
            />
          </label>
          <div className="player-actions">
            <div className="transport" aria-label="재생 제어" role="group">
              <TransportButton icon="previous" label="이전 곡" disabled={!previous} onClick={() => shift(previous, index === 1)} />
              <TransportButton id="player-open" icon="play" label="재생" disabled={!track} onClick={onPlay} primary />
              <TransportButton icon="pause" label="일시정지" disabled={!ready || terminal} onClick={onPause} />
              <TransportButton icon="stop" label="정지" disabled={!track || status === 'stopped'} onClick={onStop} />
              <TransportButton icon="next" label="다음 곡" disabled={!next} onClick={() => shift(next, index === queue.length - 2)} />
            </div>
            <label className="player-volume">
              볼륨
              <input
                type="range"
                min={0}
                max={100}
                value={volume ?? 100}
                aria-valuetext={volume === null ? '기본 볼륨' : `${Math.round(volume)}%`}
                disabled={!ready || terminal}
                onChange={event => onVolume(event.currentTarget.valueAsNumber)}
              />
            </label>
          </div>
          <div className="collection-actions">
            {displayedTrack && <button id="player-save" type="button" className="button-secondary" onClick={() => onSaveTrack(displayedTrack)}>곡 저장</button>}
            {playback.frame && <a className="media-link-discover player-hint" href="#official-playback">공식 플레이어 보기</a>}
          </div>
        </div>
      </div>
      <Queue entries={queue} active={active} onSelect={onSelect} onMove={onMove} onRemove={onRemove} onOpenShelf={onOpenShelf} />
    </section>
  )
}
