import { useState } from 'react'
import { apiRequest } from '../services/api'
import { useApiResource } from '../services/useApiResource'
import { moveQueueItem } from '../services/playerState'
import { useWriteAction } from '../services/useWriteAction'
import ResourceMessage from './ResourceMessage'
import TrackList from './TrackList'

export default function Playlists({ playlists, refreshKey, onPlayCollection, onSelect, onEnqueue, onSave, onAddToPlaylist, savePending }) {
  const [id, setId] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const action = useWriteAction()
  const path = id ? `/playlists/${id}` : null
  const detail = useApiResource(path, refreshKey)
  const tracks = detail.data?.tracks ?? []
  const busy = action.pending || detail.loading

  function create(event) {
    event.preventDefault()
    const form = event.currentTarget
    const name = new FormData(form).get('newName').trim()
    if (!name) return
    action.run(async () => {
      const list = await apiRequest('/playlists', { method: 'POST', body: { name } })
      form.reset()
      setConfirmDelete(false)
      setId(String(list.id))
      playlists.reload()
    }, '재생목록을 만들었어요.')
  }

  function update(method, endpoint, body, success) {
    action.run(async () => {
      try {
        await apiRequest(`${path}${endpoint}`, { method, body })
        if (method === 'DELETE' && !endpoint) {
          setId('')
          setConfirmDelete(false)
        }
        playlists.reload()
      } finally {
        detail.reload()
      }
    }, success)
  }

  function reorder(index, direction) {
    const itemIds = moveQueueItem(tracks, index, direction).map(track => track.itemId)
    update('PATCH', '/order', { itemIds }, '곡 순서를 저장했어요.')
  }

  return (
    <section className="collection-panel" aria-labelledby="collection-playlists">
      <h2 id="collection-playlists">개인 재생목록</h2>
      <ResourceMessage resource={playlists} />
      <form className="collection-form" onSubmit={create}>
        <label>새 재생목록 이름<input name="newName" required maxLength={80} /></label>
        <button type="submit" className="button-primary" disabled={action.pending}>만들기</button>
      </form>
      {!!playlists.data?.length && (
        <label className="collection-select">재생목록 선택
          <select value={id} disabled={action.pending} onChange={event => { setId(event.target.value); setConfirmDelete(false) }}>
            <option value="">목록을 골라 주세요</option>
            {playlists.data.map(list => <option key={list.id} value={list.id}>{list.name}</option>)}
          </select>
        </label>
      )}
      {playlists.data?.length === 0 && <p>아직 만든 재생목록이 없어요.</p>}
      {action.message && <p role={action.message.error ? 'alert' : 'status'}>{action.message.text}</p>}
      <ResourceMessage resource={detail} loading="재생목록을 불러오는 중…" />
      {detail.data && !detail.error && (
        <>
          <form key={`${detail.data.id}:${detail.data.name}`} className="collection-form" onSubmit={event => {
            event.preventDefault()
            const name = new FormData(event.currentTarget).get('name').trim()
            if (name) update('PATCH', '', { name }, '재생목록 이름을 바꿨어요.')
          }}>
            <label>재생목록 이름<input name="name" required maxLength={80} defaultValue={detail.data.name} /></label>
            <button type="submit" className="button-secondary" disabled={busy}>이름 저장</button>
          </form>
          <div className="collection-actions">
            <button type="button" className="button-secondary" disabled={busy || !tracks.length} onClick={() => onPlayCollection(tracks)}>목록 재생</button>
            <button type="button" className="button-secondary" disabled={busy || confirmDelete} onClick={() => setConfirmDelete(true)}>목록 삭제</button>
          </div>
          {confirmDelete && (
            <div className="collection-confirm">
              <p>‘{detail.data.name}’ 재생목록을 삭제할까요?</p>
              <div className="collection-actions">
                <button type="button" className="button-primary" disabled={busy} onClick={() => update('DELETE', '', undefined, '재생목록을 삭제했어요.')}>삭제 확인</button>
                <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>취소</button>
              </div>
            </div>
          )}
          {tracks.length ? (
            <TrackList tracks={tracks} onSelect={onSelect} onEnqueue={onEnqueue} onSave={onSave} onAddToPlaylist={onAddToPlaylist} savePending={savePending}
              controls={(track, index) => (
                <div className="collection-actions">
                  <button type="button" className="button-secondary" disabled={busy || index === 0}
                    aria-label={`${track.title} 위로`} onClick={() => reorder(index, -1)}>위로</button>
                  <button type="button" className="button-secondary" disabled={busy || index === tracks.length - 1}
                    aria-label={`${track.title} 아래로`} onClick={() => reorder(index, 1)}>아래로</button>
                  <button type="button" className="button-secondary" disabled={busy} aria-label={`${track.title} 목록에서 빼기`}
                    onClick={() => update('DELETE', `/tracks/${track.itemId}`, undefined, '재생목록에서 곡을 뺐어요.')}>곡 빼기</button>
                </div>
              )} />
          ) : <p>곡이나 링크를 골라 이 목록에 저장해 보세요.</p>}
        </>
      )}
    </section>
  )
}
