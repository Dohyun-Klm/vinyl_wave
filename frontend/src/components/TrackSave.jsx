import { useEffect } from 'react'
import { apiRequest } from '../services/api'
import { useWriteAction } from '../services/useWriteAction'
import ResourceMessage from './ResourceMessage'

export default function TrackSave({ track, playlists, onClose, onSaved }) {
  const action = useWriteAction()

  useEffect(() => { document.getElementById('track-save-title')?.focus() }, [])

  function submit(event) {
    event.preventDefault()
    if (action.pending || playlists.loading) return
    const { title, artist, album, playlist } = Object.fromEntries(new FormData(event.currentTarget))
    if (!playlist) return
    const body = track.trackId ? { trackId: track.trackId } : { url: track.sourceUrl, title, artist, album, artworkUrl: track.artworkUrl }
    action.run(async () => {
      await apiRequest(`/playlists/${playlist}/tracks`, { method: 'POST', body })
      onSaved()
    }, '재생목록에 넣었어요.')
  }

  return (
    <section className="collection-panel save-panel" aria-labelledby="track-save-title">
      <div className="collection-heading">
        <h2 id="track-save-title" tabIndex={-1}>재생목록에 넣기</h2>
        <button type="button" className="button-secondary" disabled={action.pending} onClick={onClose}>닫기</button>
      </div>
      <ResourceMessage resource={playlists} />
      <form className="collection-panel" onSubmit={submit}>
        {track.trackId ? <p><strong>{track.title}</strong></p> : (
          <div className="save-fields">
            <label>곡 제목<input name="title" required maxLength={150} defaultValue={track.title} /></label>
            <label>아티스트<input name="artist" maxLength={120} defaultValue={track.artist ?? ''} /></label>
            <label>앨범<input name="album" maxLength={120} defaultValue={track.album ?? ''} /></label>
          </div>
        )}
        <div className="collection-actions">
          {!!playlists.data?.length && <>
            <select name="playlist" aria-label="저장할 재생목록" disabled={action.pending}>
              {playlists.data.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
            </select>
            <button type="submit" className="button-primary" disabled={action.pending || playlists.loading}>
              {action.pending ? '추가 중…' : '재생목록에 넣기'}
            </button>
          </>}
        </div>
        {playlists.data?.length === 0 && <p>재생목록을 만들면 여기에 곡을 저장할 수 있어요.</p>}
        {action.message && <p role={action.message.error ? 'alert' : 'status'}>{action.message.text}</p>}
      </form>
    </section>
  )
}
