import Cover from './Cover'
import PlaybackControls from './PlaybackControls'
import Turntable from './Turntable'
import { playbackLabels, platformNames, trackKey } from '../services/playerState'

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

export default function Player({
  playback, displayedTrack, queue, onSelect, onMove, onRemove, onPlay, onPause, onStop,
  onSeek, onVolume, onOpenShelf, onSaveTrack, turntableStyle, onChangeTurntable,
}) {
  const { track, status, position, duration, notice } = playback
  const active = track && trackKey(track)

  return (
    <section className="player-layout" aria-labelledby="player-heading">
      <div className="player-station">
        <div className="player-station-heading collection-heading">
          <h1 id="player-heading" tabIndex={-1}>턴테이블</h1>
          <label className="collection-select">LP 외형
            <select value={turntableStyle} onChange={event => onChangeTurntable(event.target.value)}>
              <option value="silver">기본 은색</option>
              <option value="c">C안</option>
            </select>
          </label>
        </div>
        <div className="player-deck"><Turntable variant={turntableStyle} track={displayedTrack} status={status} position={position} duration={duration} /></div>
        <div className="player-controls">
          <div className="now-playing">
            <Cover className="cover-small" src={displayedTrack?.artworkUrl} alt={displayedTrack?.album || ''} />
            <div>
              <h2>{displayedTrack?.title || '선택한 음반 없음'}</h2>
              {displayedTrack && <p>{displayedTrack.artist || platformNames[displayedTrack.platform]}</p>}
            </div>
          </div>
          <p className="playback-status" role="status">{playbackLabels[status]} {notice}</p>
          <PlaybackControls playback={playback} queue={queue} onSelect={onSelect} onPlay={onPlay} onPause={onPause}
            onStop={onStop} onSeek={onSeek} onVolume={onVolume} />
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
