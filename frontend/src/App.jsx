import { useEffect, useRef, useState } from 'react'
import Header from './components/Header'
import Entrance from './components/Entrance'
import Turntable from './components/Turntable'
import Library from './components/Library'
import Player from './components/Player'
import { getYouTubeEmbedUrl } from './services/youtubeUrl'
import { getSoundCloudEmbedUrl } from './services/soundCloudUrl'
import { addToQueue, moveQueueItem, platformNames, trackKey } from './services/playerState'
import './styles/vinyl-player.css'

export default function App() {
  const [screen, setScreen] = useState('entrance')
  const [arriving, setArriving] = useState(false)
  const [user, setUser] = useState(null)
  const [queue, setQueue] = useState([])
  const [track, setTrack] = useState(null)
  const [stopped, setStopped] = useState(false)
  const focusTarget = useRef()
  const status = track ? (stopped ? 'stopped' : 'ready') : 'idle'
  const embed = track && !stopped && (
    track.platform === 'youtube' ? getYouTubeEmbedUrl(track.sourceUrl) : getSoundCloudEmbedUrl(track.sourceUrl)
  )

  useEffect(() => {
    const controller = new AbortController()
    if (screen === 'entrance') {
      fetch('/api/v1/auth/me', { signal: controller.signal })
        .then(response => response.ok ? response.json() : null)
        .then(account => {
          if (!account || controller.signal.aborted) return
          setUser(account)
          setScreen('room')
        })
        .catch(() => {})
    }
    return () => controller.abort()
  }, [screen])

  useEffect(() => {
    const id = focusTarget.current
    if (!id) return
    const target = document.getElementById(id)
    if (id === 'official-player' || id === 'player-open') {
      target?.focus()
    } else {
      window.scrollTo(0, 0)
      target?.focus({ preventScroll: true })
      if (id === 'official-playback') target?.scrollIntoView({ block: 'nearest' })
    }
    focusTarget.current = null
  }, [screen, stopped])

  function goTo(next, id) {
    focusTarget.current = id
    setArriving(screen === 'entrance' && next === 'room')
    setScreen(next)
  }

  function enter(account) {
    setUser(account)
    goTo('room', 'room-heading')
  }

  function exit() {
    setUser(null)
    setTrack(null)
    setQueue([])
    setStopped(false)
    goTo('entrance', 'entrance-title')
  }

  function enqueue(item) {
    setQueue(items => addToQueue(items, item))
    if (!item.linkOnly) {
      setTrack(current => current?.linkOnly && trackKey(current) === trackKey(item) ? item : current)
    }
  }

  function selectTrack(item) {
    const known = queue.find(entry => trackKey(entry) === trackKey(item))
    enqueue(item)
    setTrack(known && !known.linkOnly ? known : item)
    setStopped(false)
  }

  function openFromLibrary(item) {
    selectTrack(item)
    goTo('room', 'official-playback')
  }

  function openPlayback() {
    if (stopped) {
      focusTarget.current = 'official-player'
      setStopped(false)
    } else {
      document.getElementById('official-player')?.focus()
    }
  }

  function stopPlayback() {
    focusTarget.current = 'player-open'
    setStopped(true)
  }

  if (screen === 'entrance') return <Entrance onEnter={enter} />

  return (
    <div className="cafe">
      <Header
        user={user}
        screen={screen}
        onBack={() => goTo('room', screen === 'library' ? 'shelf-entry' : 'deck-entry')}
        onExit={exit}
      />
      <main className="cafe-main">
        {screen === 'room' && (
          <section className="listening-room" data-arriving={arriving} aria-labelledby="room-heading">
            <h1 className="visually-hidden" id="room-heading" tabIndex={-1}>감상석</h1>
            <button className="room-shelf" type="button" id="shelf-entry" onClick={() => goTo('library', 'library-heading')}>
              <span className="room-label">음반 선반 <span aria-hidden="true">›</span></span>
            </button>
            <button className="room-deck" type="button" id="deck-entry" onClick={() => goTo('player', 'player-heading')}>
              <Turntable track={track} status={status} />
              <span className="room-label">턴테이블 <span aria-hidden="true">›</span></span>
            </button>
            {track && (
              <a className="room-label room-player-link" href="#official-playback">
                {embed ? '공식 플레이어' : '현재 곡'}
              </a>
            )}
          </section>
        )}
        {screen === 'library' && (
          <Library user={user} track={track} queueCount={queue.length} onSelect={openFromLibrary} onEnqueue={enqueue} />
        )}
        {screen === 'player' && (
          <Player
            track={track}
            status={status}
            queue={queue}
            onSelect={selectTrack}
            onMove={(index, direction) => setQueue(items => moveQueueItem(items, index, direction))}
            onRemove={item => setQueue(items => items.filter(entry => trackKey(entry) !== trackKey(item)))}
            onPlay={openPlayback}
            onStop={stopPlayback}
            onOpenShelf={() => goTo('library', 'library-heading')}
          />
        )}
        {track && (
          <section id="official-playback" className="official-playback" aria-labelledby="official-title" tabIndex={-1}>
            <h2 id="official-title">{platformNames[track.platform]} 플레이어</h2>
            {embed ? (
              <iframe
                key={trackKey(track)}
                id="official-player"
                src={embed.src}
                title={`${platformNames[track.platform]} 플레이어`}
                height={embed.height}
                allow="autoplay"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            ) : (
              <button type="button" className="button-primary" onClick={openPlayback}>플레이어 다시 열기</button>
            )}
          </section>
        )}
      </main>
    </div>
  )
}
