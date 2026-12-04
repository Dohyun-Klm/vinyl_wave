import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Header from './components/Header'
import Entrance from './components/Entrance'
import ListeningRoom from './components/ListeningRoom'
import Library from './components/Library'
import Player from './components/Player'
import OfficialPlayer from './components/OfficialPlayer'
import { createPlayback, initialPlayback } from './services/playback'
import { addToQueue, moveQueueItem, platformNames, playbackLabels, trackKey } from './services/playerState'
import './styles/vinyl-player.css'

export default function App() {
  const [screen, setScreen] = useState('entrance')
  const [arriving, setArriving] = useState(false)
  const [motionPaused, setMotionPaused] = useState(false)
  const [user, setUser] = useState(null)
  const [queue, setQueue] = useState([])
  const [playback, setPlayback] = useState(initialPlayback)
  const [engine] = useState(() => createPlayback(setPlayback))
  const focusTarget = useRef()
  const { track, frame, status, metadata } = playback
  const stopped = status === 'stopped'
  const frameId = frame?.id
  const displayedTrack = track && metadata ? {
    ...track,
    title: ((track.linkOnly || metadata.playlist) && metadata.title) || track.title,
    artist: (metadata.playlist && metadata.artist) || track.artist || metadata.artist,
    artworkUrl: (metadata.playlist && metadata.artworkUrl) || track.artworkUrl || metadata.artworkUrl,
  } : track

  useLayoutEffect(() => { engine.setQueue(queue) }, [engine, queue])
  useEffect(() => engine.dispose, [engine])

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
    if (id === 'player-open') {
      target?.focus()
    } else {
      window.scrollTo(0, 0)
      target?.focus({ preventScroll: true })
      if (id === 'official-playback') target?.scrollIntoView({ block: 'nearest' })
    }
    focusTarget.current = null
  }, [screen, stopped, frameId])

  function goTo(next, id) {
    focusTarget.current = id
    setArriving(screen === 'entrance' && next === 'room' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    setScreen(next)
  }

  function enter(account) {
    setUser(account)
    goTo('room', 'room-heading')
  }

  function exit() {
    setUser(null)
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
    goTo('room', 'official-playback')
  }

  function openPlayback() {
    if (status === 'playing') return
    if (!frame || status === 'error' || status === 'ended') {
      focusTarget.current = 'official-playback'
      engine.play()
      return
    }
    engine.play()
    const section = document.getElementById('official-playback')
    section?.scrollIntoView({ block: 'nearest' })
    if (status === 'manual' || status === 'blocked') section?.querySelector('iframe')?.focus()
  }

  function stopPlayback() {
    focusTarget.current = 'player-open'
    engine.stop()
  }

  if (screen === 'entrance') return <Entrance onEnter={enter} />

  return (
    <div className="cafe" data-arriving={arriving}>
      {arriving && (
        <div className="cafe-arrival" aria-hidden="true" onAnimationEnd={event => {
          if (event.target === event.currentTarget && event.animationName === 'clear-doorway') setArriving(false)
        }} />
      )}
      <Header
        user={user}
        screen={screen}
        arriving={arriving}
        onBack={() => goTo('room', screen === 'library' ? 'shelf-entry' : 'deck-entry')}
        onExit={exit}
      />
      <main className="cafe-main">
        {screen === 'room' && (
          <ListeningRoom
            arriving={arriving}
            track={displayedTrack}
            status={status}
            position={playback.position}
            duration={playback.duration}
            hasPlayer={Boolean(frame)}
            motionPaused={motionPaused}
            onToggleMotion={() => setMotionPaused(paused => !paused)}
            onOpenShelf={() => goTo('library', 'library-heading')}
            onOpenDeck={() => goTo('player', 'player-heading')}
          />
        )}
        {screen === 'library' && (
          <Library user={user} track={displayedTrack} queueCount={queue.length} onSelect={openFromLibrary} onEnqueue={enqueue} />
        )}
        {screen === 'player' && (
          <Player
            playback={playback}
            displayedTrack={displayedTrack}
            queue={queue}
            onSelect={selectTrack}
            onMove={(index, direction) => setQueue(items => moveQueueItem(items, index, direction))}
            onRemove={item => setQueue(items => items.filter(entry => trackKey(entry) !== trackKey(item)))}
            onPlay={openPlayback}
            onPause={engine.pause}
            onStop={stopPlayback}
            onSeek={engine.seek}
            onVolume={engine.volume}
            onOpenShelf={() => goTo('library', 'library-heading')}
          />
        )}
        {track && (
          <section id="official-playback" className="official-playback" aria-labelledby="official-title" tabIndex={-1}>
            <h2 id="official-title">{platformNames[track.platform]} 플레이어</h2>
            {screen !== 'player' && (
              <p className="playback-status" role="status">{playbackLabels[status]} {playback.notice}</p>
            )}
            {frame ? (
              <OfficialPlayer frame={frame} onEvent={engine.receive} />
            ) : (
              <button type="button" className="button-primary" onClick={openPlayback}>다시 재생</button>
            )}
            {(status === 'error' || status === 'manual') && (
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
