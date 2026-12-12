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
            <div className="track-pick">
              <Cover className="cover-small" src={track.artworkUrl} />
              <span><strong>{track.title}</strong>
                <small>{track.artist || platformNames[track.platform]}{track.album ? ` / ${track.album}` : ''}</small>
              </span>
            </div>
            <div className="collection-actions">
              <button type="button" className="button-secondary" aria-label={`${track.title} 새로 재생`}
                onClick={() => onSelect(track)}>새로 재생</button>
              {onEnqueue && <button type="button" className="button-secondary" aria-label={`${track.title} 끝에 추가`}
                onClick={() => onEnqueue(track)}>끝에 추가</button>}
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
