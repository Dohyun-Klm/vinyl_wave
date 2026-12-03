import { useEffect, useState } from 'react'
import Cover from './Cover'
import ControlPanel from './ControlPanel'
import { platformNames, trackKey } from '../services/playerState'

function SearchResults({ scope, query, onSelect, onEnqueue }) {
  const [result, setResult] = useState({ state: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    const parameters = new URLSearchParams({ q: query })
    fetch(`/api/v1/library/${scope}?${parameters}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Library search failed')
        return response.json()
      })
      .then(tracks => setResult({ state: 'ready', tracks }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ state: 'error' })
      })
    return () => controller.abort()
  }, [scope, query])

  if (result.state === 'loading') return <p role="status">음반을 불러오는 중…</p>
  if (result.state === 'error') return <p role="alert">음반을 불러오지 못했어요. 다시 검색해 주세요.</p>
  if (result.tracks.length === 0) {
    return <p role="status">{query ? '검색 결과가 없어요.' : '선반에 음반이 없어요. 음악 링크를 열어 보세요.'}</p>
  }

  return (
    <ul className="track-list">
      {result.tracks.map(track => (
        <li key={trackKey(track)}>
          <button type="button" className="track-pick" onClick={() => onSelect(track)}>
            <Cover className="cover-small" src={track.artworkUrl} />
            <span><strong>{track.title}</strong><small>{track.artist || platformNames[track.platform]}</small></span>
          </button>
          <button type="button" className="button-secondary" aria-label={`${track.title} 대기열에 추가`} onClick={() => onEnqueue(track)}>추가</button>
        </li>
      ))}
    </ul>
  )
}

export default function Library({ user, track, queueCount, onSelect, onEnqueue }) {
  const [scope, setScope] = useState('shared')
  const [search, setSearch] = useState({ query: '', attempt: 0 })

  function submitSearch(event) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('query').trim()
    setSearch(previous => ({ query, attempt: previous.attempt + 1 }))
  }

  return (
    <section className="library" aria-labelledby="library-heading">
      <figure className="library-feature">
        <Cover className="library-cover" src={track?.artworkUrl} alt={track?.album || ''} />
        <figcaption>
          <strong>{track?.title || '음반 선반'}</strong>
          {track && <span>{track.artist || platformNames[track.platform]}</span>}
        </figcaption>
      </figure>
      <div className="library-content">
        <h1 id="library-heading" tabIndex={-1}>라이브러리</h1>
        <div className="shelf-switch" aria-label="검색 범위" role="group">
          <button type="button" className="platform-btn" aria-pressed={scope === 'shared'} onClick={() => setScope('shared')}>공용 음반 선반</button>
          <button type="button" className="platform-btn" aria-pressed={scope === 'mine'} onClick={() => setScope('mine')}>내 저장곡</button>
        </div>
        {scope === 'mine' && !user ? (
          <p role="status">로그인하면 내 재생목록과 즐겨찾기에서 검색할 수 있어요.</p>
        ) : (
          <>
            <form className="search-form" role="search" onSubmit={submitSearch}>
              <input name="query" type="search" aria-label="곡, 아티스트, 앨범 검색" placeholder="곡, 아티스트, 앨범 검색" maxLength={120} defaultValue={search.query} />
              <button className="button-secondary" type="submit">검색</button>
            </form>
            <div className="search-results">
              <SearchResults key={`${scope}:${search.attempt}`} scope={scope} query={search.query} onSelect={onSelect} onEnqueue={onEnqueue} />
            </div>
          </>
        )}
        <ControlPanel onSelect={onSelect} onEnqueue={onEnqueue} />
        {queueCount > 0 && <p className="queue-count" role="status">대기열 {queueCount}곡</p>}
      </div>
    </section>
  )
}
