import Cover from './Cover'
import { getMediaSource } from '../../../shared/mediaUrls.js'
import { platformNames, trackKey } from '../services/playerState'

export default function TrackList({ tracks, onSelect, onEnqueue, onSave, onAddToPlaylist, savePending, controls }) {
  return (
    <ul className="track-list collection-tracks">
      {tracks.map((track, index) => {
        const key = trackKey(track)
        const saved = Boolean(track.saved && track.sharedId)
        const collection = getMediaSource(track.sourceUrl)?.kind === 'playlist'
        const saveLabel = saved ? '저장됨' : collection ? '앨범·재생목록 저장' : '곡 저장'
        return (
          <li key={track.itemId ?? track.sharedId ?? key}>
            <div className="track-pick">
              <Cover className="cover-small" src={track.artworkUrl} />
              <span><strong>{track.title}</strong>
                <small>{collection ? '앨범·재생목록 / ' : ''}{track.artist || platformNames[track.platform]}{track.album ? ` / ${track.album}` : ''}</small>
              </span>
            </div>
            <div className="collection-actions">
              <button type="button" className="button-secondary" aria-label={`${track.title} 새로 재생`}
                onClick={() => onSelect(track)}>새로 재생</button>
              {onEnqueue && <button type="button" className="button-secondary" aria-label={`${track.title} 끝에 추가`}
                onClick={() => onEnqueue(track)}>끝에 추가</button>}
              {onSave && <button type="button" className="button-secondary" aria-label={`${track.title} ${saveLabel}`}
                disabled={savePending || saved} onClick={() => onSave(track)}>{saveLabel}</button>}
              {onAddToPlaylist && <button type="button" className="button-secondary" aria-label={`${track.title} 재생목록에 넣기`}
                onClick={() => onAddToPlaylist(track)}>재생목록에 넣기</button>}
              {controls?.(track, index)}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
