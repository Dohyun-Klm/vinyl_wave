import { useEffect } from 'react'
import { apiRequest } from '../services/api'
import { useWriteAction } from '../services/useWriteAction'
import { trackKey } from '../services/playerState'
import ResourceMessage from './ResourceMessage'

export default function TrackSave({ track, playlists, favorites, onClose, onSaved }) {
  const action = useWriteAction()
  const favorite = favorites.data?.find(item => trackKey(item) === trackKey(track))
  const savedTrack = favorite ?? track
  const savedId = track.trackId || favorite?.trackId

  useEffect(() => { document.getElementById('track-save-title')?.focus() }, [])

  function submit(event) {
    event.preventDefault()
    const toPlaylist = event.nativeEvent.submitter?.value === 'playlist'
    if (action.pending || (toPlaylist ? playlists.loading : favorites.loading || !favorites.data)) return
    const { title, artist, album, playlist } = Object.fromEntries(new FormData(event.currentTarget))
    const body = { url: track.sourceUrl, title: title ?? savedTrack.title, artist: artist ?? savedTrack.artist, album: album ?? savedTrack.album }
    if (toPlaylist && !playlist) return
    const remove = !toPlaylist && Boolean(favorite)
    const path = toPlaylist ? `/playlists/${playlist}/tracks` : remove ? `/favorites/${favorite.trackId}` : '/favorites'
    action.run(async () => {
      await apiRequest(path, remove ? { method: 'DELETE' } : { method: 'POST', body })
      if (!toPlaylist) favorites.reload()
      onSaved()
    }, toPlaylist ? '재생목록에 저장했어요.' : remove ? '즐겨찾기에서 뺐어요.' : '즐겨찾기에 저장했어요.')
  }

  return (
    <section className="collection-panel save-panel" aria-labelledby="track-save-title">
      <div className="collection-heading">
        <h2 id="track-save-title" tabIndex={-1}>곡 저장</h2>
        <button type="button" className="button-secondary" disabled={action.pending} onClick={onClose}>닫기</button>
      </div>
      <ResourceMessage resource={favorites} />
      <ResourceMessage resource={playlists} />
      <form className="collection-panel" onSubmit={submit}>
        {savedId ? <p><strong>{savedTrack.title}</strong></p> : (
          <div className="save-fields">
            <label>곡 제목<input name="title" required maxLength={150} defaultValue={track.title} /></label>
            <label>아티스트<input name="artist" maxLength={120} defaultValue={track.artist ?? ''} /></label>
            <label>앨범<input name="album" maxLength={120} defaultValue={track.album ?? ''} /></label>
          </div>
        )}
        <div className="collection-actions">
          <button type="submit" className="button-primary" value="favorite" aria-pressed={Boolean(favorite)}
            disabled={!favorites.data} aria-disabled={action.pending || favorites.loading || undefined}>
            {favorite ? '즐겨찾기에서 빼기' : '즐겨찾기에 저장'}
          </button>
          {!!playlists.data?.length && <>
            <select name="playlist" aria-label="저장할 재생목록" disabled={action.pending}>
              {playlists.data.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
            </select>
            <button type="submit" className="button-secondary" value="playlist" aria-disabled={action.pending || playlists.loading || undefined}>재생목록에 저장</button>
          </>}
        </div>
        {playlists.data?.length === 0 && <p>재생목록을 만들면 여기에 곡을 저장할 수 있어요.</p>}
        {action.message && <p role={action.message.error ? 'alert' : 'status'}>{action.message.text}</p>}
      </form>
    </section>
  )
}
