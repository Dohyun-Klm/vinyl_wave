import Cover from './Cover'
import { platformNames, trackKey } from '../services/playerState'

export default function TrackList({ tracks, onSelect, onEnqueue, onSave, favorites, controls }) {
  return (
    <ul className="track-list collection-tracks">
      {tracks.map((track, index) => {
        const key = trackKey(track)
        const favorite = favorites?.some(item => trackKey(item) === key)
        return (
          <li key={track.itemId ?? track.sharedId ?? key}>
            <button type="button" className="track-pick" onClick={() => onSelect(track)}>
              <Cover className="cover-small" src={track.artworkUrl} />
              <span><strong>{track.title}</strong>
                <small>{track.artist || platformNames[track.platform]}{track.album ? ` / ${track.album}` : ''}</small>
              </span>
            </button>
            <div className="collection-actions">
              {onEnqueue && <button type="button" className="button-secondary" aria-label={`${track.title} 대기열에 추가`}
                onClick={() => onEnqueue(track)}>대기열 추가</button>}
              {onSave && <button type="button" className="button-secondary" aria-label={`${track.title} ${favorite ? '저장 옵션 (즐겨찾기에 저장됨)' : '저장 옵션'}`}
                onClick={() => onSave(track)}>{favorite ? '저장됨' : '저장'}</button>}
              {controls?.(track, index)}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
