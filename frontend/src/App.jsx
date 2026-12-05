import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import CafeNav from './components/CafeNav'
import Entrance from './components/Entrance'
import ListeningRoom from './components/ListeningRoom'
import Library from './components/Library'
import Player from './components/Player'
import OfficialPlayer from './components/OfficialPlayer'
import Admin from './components/Admin'
import { advanceSession, apiRequest, sessionExpiredEvent } from './services/api'
import { createPlayback, initialPlayback } from './services/playback'
import { addToQueue, moveQueueItem, platformNames, playbackLabels, queuePlaylist, trackKey } from './services/playerState'
import './styles/vinyl-player.css'
import './components/Collection.css'

const turntablePreference = 'vinyl-wave-turntable'

export default function App() {
  const [screen, setScreen] = useState(() => window.location.pathname === '/admin' ? 'admin' : 'entrance')
  const [arriving, setArriving] = useState(false)
  const [motionPaused, setMotionPaused] = useState(false)
  const [turntableStyle, setTurntableStyle] = useState(() => {
    const preset = new URLSearchParams(window.location.search).get('turntable')
    if (preset === 'c' || preset === 'silver') return preset
    try { return localStorage.getItem(turntablePreference) === 'c' ? 'c' : 'silver' } catch { return 'silver' }
  })
  const [user, setUser] = useState(null)
  const [sessionReady, setSessionReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [saveDraft, setSaveDraft] = useState(null)
  const [queue, setQueue] = useState([])
  const [playback, setPlayback] = useState(initialPlayback)
  const [engine] = useState(() => createPlayback(setPlayback))
  const focusTarget = useRef()
  const restoreSession = useRef()
  const { track, frame, status, metadata } = playback
  const stopped = status === 'stopped'
  const atEntrance = screen === 'entrance' || (screen === 'admin' && !user)
  const playerDock = screen === 'player' ? track?.platform : undefined
  const displayedTrack = track && metadata ? {
    ...track,
    title: ((track.linkOnly || metadata.playlist) && metadata.title) || track.title,
    artist: (metadata.playlist && metadata.artist) || track.artist || metadata.artist,
    artworkUrl: (metadata.playlist && metadata.artworkUrl) || track.artworkUrl || metadata.artworkUrl,
  } : track

  useLayoutEffect(() => { engine.setQueue(queue) }, [engine, queue])
  useLayoutEffect(() => { engine.setSuspended(atEntrance) }, [engine, atEntrance])
  useEffect(() => engine.dispose, [engine])

  useEffect(() => {
    const controller = new AbortController()
    restoreSession.current = controller
    apiRequest('/auth/me', { signal: controller.signal })
      .then(account => {
        if (controller.signal.aborted) return
        setUser(account)
        setScreen(current => current === 'entrance' ? 'room' : current)
      })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setSessionReady(true) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    function expireSession() {
      advanceSession()
      setUser(null)
      setSaveDraft(null)
      setQueue([])
      engine.reset()
      setArriving(false)
      setNotice('로그인 세션이 만료됐어요. 다시 로그인해 주세요.')
      focusTarget.current = 'entrance-title'
      setScreen(window.location.pathname === '/admin' ? 'admin' : 'entrance')
    }
    window.addEventListener(sessionExpiredEvent, expireSession)
    return () => window.removeEventListener(sessionExpiredEvent, expireSession)
  }, [engine])

  useEffect(() => {
    function restoreRoute() {
      const isAdmin = window.location.pathname === '/admin'
      if (isAdmin === (screen === 'admin')) return
      setArriving(false)
      focusTarget.current = isAdmin ? 'admin-heading' : user ? 'room-heading' : 'entrance-title'
      setScreen(isAdmin ? 'admin' : user ? 'room' : 'entrance')
    }
    window.addEventListener('popstate', restoreRoute)
    return () => window.removeEventListener('popstate', restoreRoute)
  }, [screen, user])

  useEffect(() => {
    const id = focusTarget.current
    if (!id) return
    const target = document.getElementById(id)
    if (id !== 'player-open') window.scrollTo(0, 0)
    target?.focus({ preventScroll: true })
    focusTarget.current = null
  }, [screen, stopped, user])

  function goTo(next, id) {
    focusTarget.current = id
    if (next === 'admin' && window.location.pathname !== '/admin') window.history.pushState(null, '', '/admin')
    if (next !== 'admin' && window.location.pathname === '/admin') window.history.pushState(null, '', '/')
    setArriving(screen === 'entrance' && next === 'room' && !frame && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    setScreen(next)
  }

  function enter(account) {
    advanceSession()
    restoreSession.current?.abort()
    setSessionReady(true)
    setUser(account)
    setNotice('')
    if (account && screen === 'admin') goTo('admin', 'admin-heading')
    else if (account && saveDraft) goTo('library', 'track-save-title')
    else goTo('room', 'room-heading')
  }

  function exit() {
    advanceSession()
    setUser(null)
    setNotice('')
    setSaveDraft(null)
    engine.reset()
    setQueue([])
    goTo('entrance', 'entrance-title')
  }

  function enqueue(item) {
    setQueue(items => addToQueue(items, item))
    engine.upgrade(item)
  }

  function selectTrack(item) {
    const known = queue.find(entry => trackKey(entry) === trackKey(item))
    enqueue(item)
    engine.select(known && !known.linkOnly ? known : item)
  }

  function openFromLibrary(item) {
    selectTrack(item)
    goTo('room', 'room-heading')
  }

  function importPlaylist(tracks, play) {
    if (!play) {
      setQueue(items => queuePlaylist(items, tracks, false))
      tracks.forEach(engine.upgrade)
      return
    }
    const next = queuePlaylist(queue, tracks, true)
    const first = next.find(item => trackKey(item) === trackKey(tracks[0]))
    setQueue(next)
    engine.setQueue(next)
    engine.upgrade(first)
    engine.select(first)
    goTo('room', 'room-heading')
  }

  function playCollection(tracks) {
    setQueue(tracks)
    engine.setQueue(tracks)
    engine.select(tracks[0])
    goTo('room', 'room-heading')
  }

  function saveTrack(item) {
    setSaveDraft(item)
    if (user) goTo('library', 'track-save-title')
    else {
      setNotice('로그인하면 이 곡을 저장할 수 있어요.')
      goTo('entrance', 'entrance-title')
    }
  }

  function stopPlayback() {
    focusTarget.current = 'player-open'
    engine.stop()
  }

  function changeTurntable(style) {
    setTurntableStyle(style)
    const url = new URL(window.location.href)
    if (url.searchParams.has('turntable')) {
      url.searchParams.set('turntable', style)
      window.history.replaceState(window.history.state, '', url)
    }
    try { localStorage.setItem(turntablePreference, style) } catch { /* The choice still applies for this visit. */ }
  }

  if (screen === 'admin' && !sessionReady) {
    return <main className="cafe"><p className="account-status" role="status">로그인 상태를 확인하는 중…</p></main>
  }
  return (
    <div className={atEntrance ? undefined : 'cafe'} data-arriving={arriving}>
      {atEntrance && <Entrance onEnter={enter} notice={notice || (screen === 'admin' ? '관리자 계정으로 로그인해 주세요.' : '')}
        onBrowse={() => { setSaveDraft(null); enter(null) }} />}
      {arriving && (
        <div className="cafe-arrival" aria-hidden="true" onAnimationEnd={event => {
          if (event.target === event.currentTarget && event.animationName === 'clear-doorway') setArriving(false)
        }} />
      )}
      {!atEntrance && <img className="cafe-logo" src="/vinyl_wave_logo.png" alt="Vinyl Wave" width="1259" height="473" />}
      {!atEntrance && <CafeNav
        user={user}
        screen={screen}
        arriving={arriving}
        onBack={() => goTo('room', screen === 'library' ? 'shelf-entry' : screen === 'player' ? 'deck-entry' : 'room-heading')}
        onExit={exit}
        onOpenAdmin={() => goTo('admin', 'admin-heading')}
      />}
      <main className="cafe-main" hidden={atEntrance} data-screen={atEntrance ? undefined : screen} data-player-dock={playerDock}>
        {screen === 'room' && (
          <ListeningRoom
            arriving={arriving}
            turntableStyle={turntableStyle}
            track={displayedTrack}
            playback={playback}
            queue={queue}
            onSelect={selectTrack}
            onPlay={engine.play}
            onPause={engine.pause}
            onStop={stopPlayback}
            onSeek={engine.seek}
            onVolume={engine.volume}
            motionPaused={motionPaused}
            onToggleMotion={() => setMotionPaused(paused => !paused)}
            onOpenShelf={() => goTo('library', 'library-heading')}
            onOpenDeck={() => goTo('player', 'player-heading')}
          />
        )}
        {screen === 'library' && (
          <Library user={user} track={displayedTrack} queueCount={queue.length} onSelect={openFromLibrary} onEnqueue={enqueue} onImportPlaylist={importPlaylist}
            saveDraft={saveDraft} onSaveTrack={saveTrack} onCloseSave={() => setSaveDraft(null)} onPlayCollection={playCollection} />
        )}
        {screen === 'player' && (
          <Player
            playback={playback}
            turntableStyle={turntableStyle}
            onChangeTurntable={changeTurntable}
            displayedTrack={displayedTrack}
            queue={queue}
            onSelect={selectTrack}
            onMove={(index, direction) => setQueue(items => moveQueueItem(items, index, direction))}
            onRemove={item => setQueue(items => items.filter(entry => trackKey(entry) !== trackKey(item)))}
            onPlay={engine.play}
            onPause={engine.pause}
            onStop={stopPlayback}
            onSeek={engine.seek}
            onVolume={engine.volume}
            onOpenShelf={() => goTo('library', 'library-heading')}
            onSaveTrack={saveTrack}
          />
        )}
        {screen === 'admin' && user && <Admin permitted={user.role === 'admin'} />}
        {track && (
          <section id="official-playback" className="official-playback" aria-labelledby="official-title" tabIndex={-1}>
            <h2 id="official-title" className={screen === 'room' ? 'visually-hidden' : undefined}>{platformNames[track.platform]} 플레이어</h2>
            {screen !== 'player' && (
              <p className={screen === 'room' ? 'visually-hidden' : 'playback-status'} role="status">{playbackLabels[status]} {playback.notice}</p>
            )}
            {frame ? (
              !arriving && <OfficialPlayer frame={frame} onEvent={engine.receive} />
            ) : (
              <button type="button" className="button-primary" onClick={event => {
                event.currentTarget.closest('section').focus({ preventScroll: true })
                engine.play()
              }}>다시 재생</button>
            )}
            {screen !== 'room' && (status === 'error' || status === 'manual') && (
              <a className="media-link-discover" href={track.sourceUrl} target="_blank" rel="noopener">
                {platformNames[track.platform]}에서 링크 열기
              </a>
            )}
          </section>
        )}
      </main>
    </div>
  )
}
