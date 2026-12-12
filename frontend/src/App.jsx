import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getMediaSource } from '../../shared/mediaUrls.js'
import CafeNav from './components/CafeNav'
import Entrance from './components/Entrance'
import ListeningRoom from './components/ListeningRoom'
import Library from './components/Library'
import Player from './components/Player'
import OfficialPlayer from './components/OfficialPlayer'
import Admin from './components/Admin'
import Account from './components/Account'
import { advanceSession, apiErrorMessage, apiRequest, sessionExpiredEvent } from './services/api'
import { enrichLinkedTrack, soundCloudPlaylistTracks } from './services/mediaMetadata'
import { createPlayback, initialPlayback } from './services/playback'
import { addToQueue, moveQueueItem, platformNames, playbackLabels, queuePlaylist, trackKey } from './services/playerState'
import { readRoomPreferences, saveRoomPreferences, turntablePreset } from './services/roomPreferences'
import { youtubePlaylistTracks } from './services/youtubePlaylist'
import './styles/vinyl-player.css'
import './components/Collection.css'

const keyboardControl = 'button, input, select, textarea, a[href], summary, iframe, [contenteditable]'
const arrivalDuration = 1280

export default function App() {
  const [screen, setScreen] = useState(() => window.location.pathname === '/admin' ? 'admin' : 'entrance')
  const [arriving, setArriving] = useState(false)
  const [roomPreferences, setRoomPreferences] = useState(() => readRoomPreferences(null))
  const [turntablePreview, setTurntablePreview] = useState(() => turntablePreset(new URLSearchParams(window.location.search).get('turntable')))
  const [user, setUser] = useState(null)
  const [sessionReady, setSessionReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [saveDraft, setSaveDraft] = useState(null)
  const [playlistDraft, setPlaylistDraft] = useState(null)
  const [savePending, setSavePending] = useState(false)
  const [saveMessage, setSaveMessage] = useState(null)
  const [saveRevision, setSaveRevision] = useState(0)
  const [collectionFrame, setCollectionFrame] = useState(null)
  const [collectionMessage, setCollectionMessage] = useState(null)
  const [queue, setQueue] = useState([])
  const [playback, setPlayback] = useState(initialPlayback)
  const [engine] = useState(() => createPlayback(setPlayback))
  const focusTarget = useRef()
  const restoreSession = useRef()
  const saveRequest = useRef(null)
  const collectionRequest = useRef(null)
  const collectionId = useRef(0)
  const { track, frame, status, metadata } = playback
  const { motionPaused } = roomPreferences
  const turntableStyle = turntablePreview ?? roomPreferences.turntableStyle
  const atEntrance = screen === 'entrance' || (screen === 'admin' && !user)
  const shortcutsEnabled = !arriving && (screen === 'room' || screen === 'player')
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
    if (!arriving) return
    // A canceled CSS animation may never send animationend.
    const timeout = window.setTimeout(() => setArriving(false), arrivalDuration + 150)
    return () => window.clearTimeout(timeout)
  }, [arriving])

  const clearTurntablePreview = useCallback(() => {
    setTurntablePreview(null)
    const url = new URL(window.location.href)
    if (!url.searchParams.has('turntable')) return
    url.searchParams.delete('turntable')
    window.history.replaceState(window.history.state, '', url)
  }, [])

  const cancelSave = useCallback(() => {
    saveRequest.current?.abort()
    saveRequest.current = null
    setSavePending(false)
    setSaveMessage(null)
  }, [])

  const cancelCollection = useCallback(() => {
    collectionRequest.current?.controller.abort()
    collectionRequest.current = null
    setCollectionFrame(null)
    setCollectionMessage(null)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    restoreSession.current = controller
    apiRequest('/auth/me', { signal: controller.signal })
      .then(account => {
        if (controller.signal.aborted) return
        setUser(account)
        setRoomPreferences(readRoomPreferences(account.id))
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
      setRoomPreferences(readRoomPreferences(null))
      clearTurntablePreview()
      setSaveDraft(null)
      setPlaylistDraft(null)
      cancelSave()
      cancelCollection()
      setQueue([])
      engine.reset()
      setArriving(false)
      setNotice('로그인 세션이 만료됐어요. 다시 로그인해 주세요.')
      focusTarget.current = 'entrance-title'
      setScreen(window.location.pathname === '/admin' ? 'admin' : 'entrance')
    }
    window.addEventListener(sessionExpiredEvent, expireSession)
    return () => window.removeEventListener(sessionExpiredEvent, expireSession)
  }, [cancelCollection, cancelSave, clearTurntablePreview, engine])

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
    window.scrollTo(0, 0)
    target?.focus({ preventScroll: true })
    focusTarget.current = null
  }, [screen, user])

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
    cancelCollection()
    setSessionReady(true)
    setUser(account)
    setRoomPreferences(readRoomPreferences(account?.id))
    if (account) clearTurntablePreview()
    setNotice('')
    if (account && screen === 'admin') goTo('admin', 'admin-heading')
    else if (account && saveDraft) {
      setSaveDraft(null)
      goTo('library', 'library-heading')
      startSave(saveDraft)
    }
    else goTo('room', 'room-heading')
  }

  function exit(message = '') {
    advanceSession()
    setUser(null)
    setRoomPreferences(readRoomPreferences(null))
    clearTurntablePreview()
    setNotice(message)
    setSaveDraft(null)
    setPlaylistDraft(null)
    cancelSave()
    cancelCollection()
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
    const source = getMediaSource(item.sourceUrl)
    if (source?.kind === 'playlist') readCollection(source, true)
    else playCollection([item])
  }

  function enqueueFromLibrary(item) {
    const source = getMediaSource(item.sourceUrl)
    if (source?.kind === 'playlist') readCollection(source, false)
    else enqueue(item)
  }

  function readCollection(source, play) {
    if (collectionRequest.current) return
    const frame = { id: `play-collection-${++collectionId.current}`, platform: source.platform, url: source.sourceUrl }
    collectionRequest.current = { controller: new AbortController(), frame, play }
    setCollectionMessage(null)
    setCollectionFrame(frame)
  }

  function playCollection(tracks) {
    cancelCollection()
    const known = new Map(queue.filter(track => !track.linkOnly).map(track => [trackKey(track), track]))
    const next = queuePlaylist([], tracks.map(track => track.linkOnly ? known.get(trackKey(track)) ?? track : track))
    if (!next.length) return
    setQueue(next)
    engine.setQueue(next)
    engine.restart(next[0])
    goTo('room', 'room-heading')
  }

  function finishSave(controller, message) {
    if (saveRequest.current !== controller) return
    saveRequest.current = null
    setSavePending(false)
    setSaveMessage(message)
  }

  async function receiveCollection(id, type, payload) {
    const request = collectionRequest.current
    if (!request || request.frame.id !== id || request.reading) return
    if (type === 'connection' || type === 'error') {
      cancelCollection()
      setCollectionMessage({ error: true, text: payload?.message ?? '수록곡을 불러오지 못했어요. 링크를 확인해 주세요.' })
      return
    }
    if (type !== 'playlist') return
    request.reading = true
    const { frame, controller, play } = request
    try {
      const readTracks = frame.platform === 'youtube' ? youtubePlaylistTracks : soundCloudPlaylistTracks
      const tracks = await readTracks(payload, frame.url, controller.signal)
      if (controller.signal.aborted) return
      if (!tracks.length) {
        cancelCollection()
        setCollectionMessage({ error: true, text: '재생할 수 있는 수록곡 링크를 찾지 못했어요.' })
        return
      }
      if (play) playCollection(tracks)
      else {
        cancelCollection()
        setQueue(items => queuePlaylist(items, tracks))
        tracks.forEach(engine.upgrade)
        setCollectionMessage({ text: '대기열에서 수록곡을 확인할 수 있어요.' })
      }
    } catch (error) {
      if (collectionRequest.current !== request) return
      cancelCollection()
      setCollectionMessage({ error: true, text: apiErrorMessage(error) })
    }
  }

  async function startSave(item) {
    if (saveRequest.current) return
    const controller = new AbortController()
    saveRequest.current = controller
    setSaveMessage(null)
    const source = getMediaSource(item.sourceUrl)
    setSavePending(true)
    try {
      const { sourceUrl, title, artist, album, artworkUrl } = await enrichLinkedTrack(item, controller.signal)
      if (controller.signal.aborted) return
      await apiRequest('/library/saved', { method: 'POST', body: { tracks: [{ url: sourceUrl, title, artist, album, artworkUrl }] }, signal: controller.signal })
      if (saveRequest.current !== controller) return
      setSaveRevision(previous => previous + 1)
      const label = source?.kind === 'playlist' ? '앨범·재생목록을' : '곡을'
      finishSave(controller, { text: `${label} 내 저장곡과 공용 음반 선반에 저장했어요.` })
    } catch (error) {
      finishSave(controller, { error: true, text: apiErrorMessage(error) })
    }
  }

  function saveTrack(item) {
    if (user) void startSave(item)
    else {
      cancelCollection()
      setSaveDraft(item)
      setNotice('로그인하면 내 저장곡에 저장되고 정보와 링크가 공용 선반에 표시돼요.')
      goTo('entrance', 'entrance-title')
    }
  }

  function addToPlaylist(item) {
    setPlaylistDraft(item)
    goTo('library', 'track-save-title')
  }

  function updateRoomPreferences(changes) {
    const next = { ...roomPreferences, ...changes }
    setRoomPreferences(next)
    saveRoomPreferences(user?.id, next)
  }

  function changeTurntable(style) {
    clearTurntablePreview()
    updateRoomPreferences({ turntableStyle: style })
  }

  function focusPlaybackSurface(event) {
    if (event.target.closest(keyboardControl)) return
    event.currentTarget.focus({ preventScroll: true })
  }

  function handlePlaybackKey(event) {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
        event.nativeEvent.isComposing || event.target.closest(keyboardControl)) return
    if (engine.shortcut(event.key, event.repeat)) event.preventDefault()
  }

  if (screen === 'admin' && !sessionReady) {
    return <main className="cafe"><p className="account-status" role="status">로그인 상태를 확인하는 중…</p></main>
  }
  return (
    <div className={atEntrance ? undefined : 'cafe'} data-arriving={arriving}
      style={arriving ? { '--arrival-time': `${arrivalDuration}ms` } : undefined}>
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
        onOpenAccount={() => goTo('account', 'account-heading')}
      />}
      {collectionFrame && !atEntrance && (
        <section className="official-playback collection-import" aria-label="수록곡 불러오기">
          <div className="collection-heading">
            <p role="status">재생할 수록곡을 불러오는 중…</p>
            <button type="button" className="button-secondary" onClick={cancelCollection}>취소</button>
          </div>
          <OfficialPlayer frame={collectionFrame} onEvent={receiveCollection} readPlaylist />
        </section>
      )}
      <main className="cafe-main" hidden={atEntrance} data-screen={atEntrance ? undefined : screen} data-player-dock={playerDock}
        tabIndex={shortcutsEnabled ? -1 : undefined} onClick={shortcutsEnabled ? focusPlaybackSurface : undefined}
        onKeyDown={shortcutsEnabled ? handlePlaybackKey : undefined}
        aria-keyshortcuts={shortcutsEnabled ? 'Space ArrowUp ArrowDown ArrowLeft ArrowRight' : undefined}>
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
            onSeek={engine.seek}
            onVolume={engine.volume}
            motionPaused={motionPaused}
            onToggleMotion={() => updateRoomPreferences({ motionPaused: !motionPaused })}
            onOpenShelf={() => goTo('library', 'library-heading')}
            onOpenDeck={() => goTo('player', 'player-heading')}
          />
        )}
        {screen === 'library' && (
          <Library user={user} track={displayedTrack} queueCount={queue.length} onSelect={openFromLibrary} onEnqueue={enqueueFromLibrary}
            playlistDraft={playlistDraft} onSaveTrack={saveTrack} onAddToPlaylist={user ? addToPlaylist : undefined}
            onClosePlaylist={() => setPlaylistDraft(null)} onPlayCollection={playCollection}
            saveRevision={saveRevision} savePending={savePending} saveMessage={saveMessage}
            collectionPending={Boolean(collectionFrame)} collectionMessage={collectionMessage} />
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
            onClearQueue={() => setQueue([])}
            onPlay={engine.play}
            onPause={engine.pause}
            onSeek={engine.seek}
            onVolume={engine.volume}
            onOpenShelf={() => goTo('library', 'library-heading')}
            onSaveTrack={saveTrack}
            onAddToPlaylist={user ? addToPlaylist : undefined}
            savePending={savePending}
            saveMessage={saveMessage}
          />
        )}
        {screen === 'admin' && user && <Admin permitted={user.role === 'admin'} />}
        {screen === 'account' && user && <Account user={user} onExit={exit} />}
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
