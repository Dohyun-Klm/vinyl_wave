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
const collections = [
  ['search', '곡 검색'], ['playlists', '재생목록'], ['favorites', '즐겨찾기'], ['published', '내 공개 곡'],
]

function SearchResults({ scope, query, refreshKey, trackActions, canPublish = false }) {
  const [page, setPage] = useState(0)
  const [confirmation, setConfirmation] = useState(null)
  const action = useWriteAction()
  const parameters = new URLSearchParams({ q: query, offset: page * pageSize })
  const results = useApiResource(`/library/${scope}?${parameters}`, refreshKey)
  const tracks = results.data ?? []

  function publish(track, remove) {
    action.run(async () => {
      if (remove) await apiRequest(`/library/shared/${track.sharedId}`, { method: 'DELETE' })
      else await apiRequest('/library/shared', { method: 'POST', body: { trackId: track.trackId } })
      setConfirmation(null)
      results.reload()
    }, remove ? '공용 선반 등록을 취소했어요.' : '공용 음반 선반에 올렸어요.')
  }

  return (
    <div className="search-results collection-panel">
      <ResourceMessage resource={results} loading="음반을 불러오는 중…" />
      {confirmation && (
        <div className="collection-confirm">
          <p>‘{confirmation.title}’의 제목, 아티스트, 앨범과 재생 링크를 공용 선반에 공개할까요?</p>
          <div className="collection-actions">
            <button type="button" className="button-primary" disabled={action.pending} onClick={() => publish(confirmation, false)}>공개 확인</button>
            <button type="button" className="button-secondary" disabled={action.pending} onClick={() => setConfirmation(null)}>취소</button>
          </div>
        </div>
      )}
      {action.message && <p role={action.message.error ? 'alert' : 'status'}>{action.message.text}</p>}
      {!results.loading && !results.error && !tracks.length && (
        <p role="status">{query ? '검색 결과가 없어요.' : scope === 'shared/mine' ? '공개한 곡이 없어요.' : '선반에 음반이 없어요.'}</p>
      )}
      {!!tracks.length && !results.error && <TrackList tracks={tracks} {...trackActions}
        controls={canPublish ? track => (
          <button type="button" className="button-secondary" disabled={action.pending || results.loading}
            aria-label={`${track.title} ${track.sharedId ? '공개 취소' : '공용 선반에 공개'}`}
            onClick={() => track.sharedId ? publish(track, true) : setConfirmation(track)}>
            {track.sharedId ? '공개 취소' : '공용 선반에 공개'}
          </button>
        ) : undefined}
      />}
      {(page > 0 || tracks.length === pageSize) && <div className="collection-actions">
        <button type="button" className="button-secondary" disabled={page === 0 || results.loading || action.pending}
          onClick={() => { setConfirmation(null); setPage(page - 1) }}>이전</button>
        <span aria-live="polite">{page + 1}페이지</span>
        <button type="button" className="button-secondary" disabled={tracks.length !== pageSize || page >= 500 || results.loading || action.pending}
          onClick={() => { setConfirmation(null); setPage(page + 1) }}>다음</button>
      </div>}
    </div>
  )
}

export default function Library({
  user, track, queueCount, onSelect, onEnqueue, onSaveTrack, saveDraft, onCloseSave, onPlayCollection, onImportPlaylist,
}) {
  const [scope, setScope] = useState(saveDraft && user ? 'mine' : 'shared')
  const [collection, setCollection] = useState('search')
  const [search, setSearch] = useState({ query: '', attempt: 0 })
  const [refreshKey, setRefreshKey] = useState(0)
  const playlists = useApiResource(user ? '/playlists' : null)
  const favorites = useApiResource(user ? '/favorites' : null)
  const linkPanel = <ControlPanel onSelect={onSelect} onEnqueue={onEnqueue} onSave={onSaveTrack} onImportPlaylist={onImportPlaylist} />
  const trackActions = { onSelect, onEnqueue, onSave: onSaveTrack, favorites: favorites.data }

  function submitSearch(event) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('query').trim()
    setSearch(previous => ({ query, attempt: previous.attempt + 1 }))
  }

  function refreshSaved() {
    setRefreshKey(key => key + 1)
    playlists.reload()
  }

  function closeSave() {
    onCloseSave()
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
        {saveDraft && user && (
          <TrackSave key={saveDraft.url ?? trackKey(saveDraft)}
            track={saveDraft} playlists={playlists} favorites={favorites} onClose={closeSave} onSaved={refreshSaved} />
        )}
        {scope === 'mine' && user && (
          <div className="collection-actions" aria-label="내 저장곡 메뉴" role="group">
            {collections.map(([key, title]) => (
              <button key={key} type="button" className="platform-btn" aria-pressed={collection === key}
                onClick={() => setCollection(key)}>{title}</button>
            ))}
          </div>
        )}
        {scope === 'mine' && !user ? (
          <p role="status">로그인하면 내 재생목록과 즐겨찾기에서 검색할 수 있어요.</p>
        ) : scope === 'shared' || collection === 'search' ? (
          <>
            <form className="search-form" role="search" onSubmit={submitSearch}>
              <input name="query" type="search" aria-label="곡, 아티스트, 앨범 검색" placeholder="곡, 아티스트, 앨범 검색" maxLength={120} defaultValue={search.query} />
              <button className="button-secondary" type="submit">검색</button>
            </form>
            <SearchResults key={`${scope}:${search.attempt}`} scope={scope} query={search.query} refreshKey={refreshKey}
              trackActions={trackActions} canPublish={scope === 'mine'} />
          </>
        ) : collection === 'playlists' ? (
          <Playlists playlists={playlists} refreshKey={refreshKey} onPlayCollection={onPlayCollection} {...trackActions} />
        ) : collection === 'favorites' ? (
          <section className="collection-panel" aria-labelledby="collection-favorites">
            <h2 id="collection-favorites">즐겨찾기</h2>
            <ResourceMessage resource={favorites} />
            {favorites.data?.length ? <TrackList tracks={favorites.data} {...trackActions} />
              : favorites.data && <p>즐겨찾기에 담은 곡이 없어요.</p>}
          </section>
        ) : (
          <SearchResults scope="shared/mine" query="" refreshKey={refreshKey} trackActions={trackActions} canPublish />
        )}
        {linkPanel}
        {queueCount > 0 && <p className="queue-count" role="status">대기열 {queueCount}곡</p>}
      </div>
    </section>
  )
}
