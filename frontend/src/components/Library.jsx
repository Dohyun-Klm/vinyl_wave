import { useState } from 'react'
import Cover from './Cover'
import ControlPanel from './ControlPanel'
import Playlists from './Playlists'
import ResourceMessage from './ResourceMessage'
import TrackList from './TrackList'
import TrackSave from './TrackSave'
import { apiRequest } from '../services/api'
import { trackKey } from '../services/playerState'
import { useApiResource } from '../services/useApiResource'
import { useWriteAction } from '../services/useWriteAction'

const pageSize = 20

function SearchResults({ scope, query, refreshKey, trackActions }) {
  const [page, setPage] = useState(0)
  const action = useWriteAction()
  const parameters = new URLSearchParams({ q: query, offset: page * pageSize })
  const results = useApiResource(`/library/${scope}?${parameters}`, refreshKey)
  const tracks = results.data ?? []

  function removeTrack(track) {
    action.run(async () => {
      await apiRequest(`/library/saved/${track.trackId}`, { method: 'DELETE' })
      if (page > 0 && tracks.length === 1) setPage(previous => previous - 1)
      else results.reload()
    }, '저장을 취소했어요.')
  }

  return (
    <div className="search-results collection-panel">
      <ResourceMessage resource={results} loading="음반을 불러오는 중…" />
      {action.message && <p role={action.message.error ? 'alert' : 'status'}>{action.message.text}</p>}
      {!results.loading && !results.error && !tracks.length && (
        <p role="status">{query ? '검색 결과가 없어요.' : '선반에 음반이 없어요.'}</p>
      )}
      {!!tracks.length && !results.error && <TrackList tracks={tracks} {...trackActions} controls={track => {
        if (scope !== 'mine' || !track.saved) return null
        return <button type="button" className="button-secondary" disabled={action.pending || results.loading}
          aria-label={`${track.title} 저장 취소`} onClick={() => removeTrack(track)}>저장 취소</button>
      }} />}
      {(page > 0 || tracks.length === pageSize) && <div className="collection-actions">
        <button type="button" className="button-secondary" disabled={page === 0 || results.loading || action.pending}
          onClick={() => setPage(page - 1)}>이전</button>
        <span aria-live="polite">{page + 1}페이지</span>
        <button type="button" className="button-secondary" disabled={tracks.length !== pageSize || page >= 500 || results.loading || action.pending}
          onClick={() => setPage(page + 1)}>다음</button>
      </div>}
    </div>
  )
}

export default function Library({
  user, track, queueCount, onSelect, onEnqueue, onSaveTrack, onAddToPlaylist, playlistDraft, onClosePlaylist,
  onPlayCollection, saveRevision, savePending, saveMessage, collectionPending, collectionMessage,
}) {
  const [scope, setScope] = useState(playlistDraft && user ? 'mine' : 'shared')
  const [search, setSearch] = useState({ query: '', attempt: 0 })
  const [playlistRevision, setPlaylistRevision] = useState(0)
  const refreshKey = `${saveRevision}:${playlistRevision}`
  const playlists = useApiResource(user ? '/playlists' : null)
  const trackActions = { onSelect, onEnqueue, onSave: onSaveTrack, onAddToPlaylist, savePending }

  function submitSearch(event) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('query').trim()
    setSearch(previous => ({ query, attempt: previous.attempt + 1 }))
  }

  function refreshSaved() {
    setPlaylistRevision(key => key + 1)
    playlists.reload()
  }

  function closePlaylist() {
    onClosePlaylist()
    requestAnimationFrame(() => document.getElementById('library-heading')?.focus())
  }

  return (
    <section className="library" aria-labelledby="library-heading">
      <figure className="library-feature">
        <Cover className="library-cover" src={track?.artworkUrl} alt={track?.album || ''} />
        <figcaption>
          <strong>{track?.title || '음반 선반'}</strong>
          {track?.artist && <span>{track.artist}</span>}
        </figcaption>
      </figure>
      <div className="library-content">
        <h1 id="library-heading" tabIndex={-1}>라이브러리</h1>
        <div className="shelf-switch" aria-label="검색 범위" role="group">
          <button type="button" className="platform-btn" aria-pressed={scope === 'shared'} onClick={() => setScope('shared')}>공용 음반 선반</button>
          <button type="button" className="platform-btn" aria-pressed={scope === 'mine'} onClick={() => setScope('mine')}>내 저장곡</button>
        </div>
        <p className="queue-count">저장한 곡과 앨범은 공용 음반 선반에도 표시돼요.</p>
        {savePending && <p role="status">저장하는 중…</p>}
        {saveMessage && <p className={saveMessage.error ? 'form-error' : undefined}
          role={saveMessage.error ? 'alert' : 'status'}>{saveMessage.text}</p>}
        {playlistDraft && user && (
          <TrackSave key={trackKey(playlistDraft)} track={playlistDraft} playlists={playlists} onClose={closePlaylist} onSaved={refreshSaved} />
        )}
        {scope === 'mine' && !user ? (
          <p role="status">로그인하면 내 저장곡과 재생목록에서 검색할 수 있어요.</p>
        ) : (
          <>
            <form className="search-form" role="search" onSubmit={submitSearch}>
              <input name="query" type="search" aria-label="곡, 아티스트, 앨범 검색" placeholder="곡, 아티스트, 앨범 검색" maxLength={120} defaultValue={search.query} />
              <button className="button-secondary" type="submit">검색</button>
            </form>
            <SearchResults key={`${scope}:${search.attempt}`} scope={scope} query={search.query} refreshKey={refreshKey}
              trackActions={trackActions} />
          </>
        )}
        {scope === 'mine' && user && (
          <details className="library-playlists">
            <summary>개인 재생목록 관리</summary>
            <Playlists playlists={playlists} refreshKey={refreshKey} onPlayCollection={onPlayCollection} {...trackActions} />
          </details>
        )}
        <ControlPanel onSelect={onSelect} onEnqueue={onEnqueue} onSave={onSaveTrack} collectionPending={collectionPending} savePending={savePending} />
        {collectionMessage && <p className={collectionMessage.error ? 'form-error' : undefined}
          role={collectionMessage.error ? 'alert' : 'status'}>{collectionMessage.text}</p>}
        {queueCount > 0 && <p className="queue-count" role="status">대기열 {queueCount}곡</p>}
      </div>
    </section>
  )
}
