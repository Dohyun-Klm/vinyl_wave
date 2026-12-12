import { useState } from 'react'
import { getMediaSource } from '../../../shared/mediaUrls.js'
import Cover from './Cover'
import PlaybackControls from './PlaybackControls'
import Turntable from './Turntable'
import { playbackLabels, platformNames, trackKey } from '../services/playerState'

function Queue({ entries, active, onSelect, onMove, onRemove, onClearQueue, onOpenShelf }) {
  const [drag, setDrag] = useState(null)
  const [openTools, setOpenTools] = useState(null)
  const [announcement, setAnnouncement] = useState('')

  function focusEntry(entry) {
    const id = entry ? `queue-${trackKey(entry)}` : 'queue-open-shelf'
    requestAnimationFrame(() => document.getElementById(id)?.focus())
  }

  function move(entry, index, direction) {
    if (!direction || !entries[index + direction]) return
    onMove(index, direction)
    setAnnouncement(`${entry.title}, ${index + direction + 1}번째로 이동했어요.`)
  }

  function dragOver(event, key) {
    if (!drag) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const { top, height } = event.currentTarget.getBoundingClientRect()
    const side = event.clientY < top + height / 2 ? 'before' : 'after'
    if (drag.target !== key || drag.side !== side) setDrag({ ...drag, target: key, side })
  }

  function drop(event, target) {
    if (!drag) return
    event.preventDefault()
    setDrag(null)
    const index = entries.findIndex(entry => trackKey(entry) === drag.key)
    if (index < 0) return
    const { top, height } = event.currentTarget.getBoundingClientRect()
    const insertion = target + Number(event.clientY >= top + height / 2)
    const destination = insertion - Number(index < insertion)
    move(entries[index], index, destination - index)
  }

  return (
    <aside className="queue-sheet" aria-labelledby="queue-title">
      <div className="collection-heading">
        <h2 id="queue-title">현재 대기열</h2>
        <button type="button" className="button-secondary" disabled={!entries.length} onClick={() => {
          onClearQueue()
          setDrag(null)
          setOpenTools(null)
          setAnnouncement('대기열을 비웠어요.')
          focusEntry()
        }}>대기열 비우기</button>
      </div>
      {entries.length === 0 ? <p>대기열이 비어 있어요.</p> : (
        <ol className="queue-list">
          {entries.map((entry, index) => {
            const key = trackKey(entry)
            const toolsOpen = openTools === key
            return (
              <li key={key} data-dragging={drag?.key === key || undefined}
                data-drop={drag?.target === key && drag.key !== key ? drag.side : undefined}
                onDragOver={event => dragOver(event, key)} onDrop={event => drop(event, index)}>
                {entries.length > 1 && (
                  <button type="button" className="queue-icon queue-grip" id={`queue-move-${key}`}
                    aria-label={`${entry.title} 순서 변경`} aria-expanded={toolsOpen} title="끌어서 곡 순서 바꾸기"
                    draggable onDragStart={event => {
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', 'queue')
                      setOpenTools(null)
                      setDrag({ key })
                    }}
                    onDragEnd={() => setDrag(null)}
                    onClick={() => setOpenTools(toolsOpen ? null : key)}>
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
                      <circle cx="5" cy="4" r="1.2" /><circle cx="11" cy="4" r="1.2" />
                      <circle cx="5" cy="8" r="1.2" /><circle cx="11" cy="8" r="1.2" />
                      <circle cx="5" cy="12" r="1.2" /><circle cx="11" cy="12" r="1.2" />
                    </svg>
                  </button>
                )}
                <button type="button" id={`queue-${key}`} className="track-pick" aria-current={key === active ? 'true' : undefined} onClick={() => onSelect(entry)}>
                  <Cover className="cover-small" src={entry.artworkUrl} />
                  <span className="queue-track-name">
                    <strong title={entry.title}>{entry.title}</strong>
                    <small>{entry.artist || platformNames[entry.platform]}</small>
                  </span>
                </button>
                <button className="queue-icon queue-remove" type="button" aria-label={`${entry.title} 대기열에서 제거`} onClick={() => {
                  onRemove(entry)
                  focusEntry(entries[index + 1] || entries[index - 1])
                }}>
                  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" /></svg>
                </button>
                {toolsOpen && entries.length > 1 && (
                  <div className="queue-edit" role="group" aria-label={`${entry.title} 이동`}>
                    {[-1, 1].map(direction => {
                      const label = direction < 0 ? '위로' : '아래로'
                      return <button key={direction} className="button-secondary" type="button" aria-label={`${entry.title} ${label}`}
                        disabled={!entries[index + direction]} onClick={() => {
                          move(entry, index, direction)
                          requestAnimationFrame(() => document.getElementById(`queue-move-${key}`)?.focus())
                        }}>{label}</button>
                    })}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
      <p className="visually-hidden" role="status">{announcement}</p>
      <button type="button" id="queue-open-shelf" className="button-secondary" onClick={onOpenShelf}>음반 고르기</button>
    </aside>
  )
}

export default function Player({
  playback, displayedTrack, queue, onSelect, onMove, onRemove, onClearQueue, onPlay, onPause,
  onSeek, onVolume, onOpenShelf, onSaveTrack, onAddToPlaylist, savePending, saveMessage, turntableStyle, onChangeTurntable,
}) {
  const { track, status, position, duration, notice } = playback
  const active = track && trackKey(track)
  const collection = getMediaSource(track?.sourceUrl)?.kind === 'playlist'
  const saveItem = collection ? track : displayedTrack

  return (
    <>
      <section className="player-station" aria-labelledby="player-heading">
        <div className="player-station-heading collection-heading">
          <h1 id="player-heading" tabIndex={-1}>턴테이블</h1>
          <label className="collection-select">LP 외형
            <select value={turntableStyle} onChange={event => onChangeTurntable(event.target.value)}>
              <option value="c">Type A</option>
              <option value="silver">Type B</option>
              <option value="copper">Type C</option>
            </select>
          </label>
        </div>
        <div className="player-deck"><Turntable variant={turntableStyle} track={displayedTrack} status={status} position={position} duration={duration} /></div>
        <div className="player-controls">
          <div className="now-playing">
            <Cover className="cover-small" src={displayedTrack?.artworkUrl} alt={displayedTrack?.album || ''} />
            <div>
              <h2 title={displayedTrack?.title}>{displayedTrack?.title || '선택한 음반 없음'}</h2>
              {displayedTrack && <p title={displayedTrack.artist}>{displayedTrack.artist || platformNames[displayedTrack.platform]}</p>}
              <p className="playback-status" role="status" title={notice || undefined}>{playbackLabels[status]} {notice}</p>
            </div>
          </div>
          <PlaybackControls playback={playback} queue={queue} onSelect={onSelect} onPlay={onPlay} onPause={onPause}
            onSeek={onSeek} onVolume={onVolume} />
          <div className="collection-actions">
            {displayedTrack && <button id="player-save" type="button" className="button-secondary" disabled={savePending}
              title="내 저장곡에 저장하고 공용 음반 선반에 표시해요." onClick={() => onSaveTrack(saveItem)}>
              {savePending ? '저장 중…' : collection ? '앨범·재생목록 저장' : '곡 저장'}
            </button>}
            {displayedTrack && onAddToPlaylist && <button type="button" className="button-secondary"
              onClick={() => onAddToPlaylist(saveItem)}>재생목록에 넣기</button>}
            {playback.frame && <a className="media-link-discover player-hint" href="#official-playback">공식 플레이어 보기</a>}
          </div>
          {saveMessage && <p className={saveMessage.error ? 'form-error player-hint' : 'player-hint'}
            role={saveMessage.error ? 'alert' : 'status'}>{saveMessage.text}</p>}
        </div>
      </section>
      <Queue entries={queue} active={active} onSelect={onSelect} onMove={onMove} onRemove={onRemove}
        onClearQueue={onClearQueue} onOpenShelf={onOpenShelf} />
    </>
  )
}
