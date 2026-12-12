import { playbackControls, queueNeighbors, trackKey } from './playerState.js'

export const initialPlayback = {
  track: null, frame: null, status: 'idle', ready: false, seekable: false,
  position: 0, duration: 0, volume: null, metadata: null, notice: '', removedIndex: null,
}

function bounded(value, max) {
  return Math.min(max, Math.max(0, value))
}

export function createPlayback(onChange) {
  let state = initialPlayback
  let queue = []
  let current
  let generation = 0
  let suspended = false

  function update(changes) {
    if (Object.entries(changes).every(([key, value]) => Object.is(state[key], value))) return
    state = { ...state, ...changes }
    onChange(state)
  }

  function release() {
    const previous = current
    current = undefined
    clearTimeout(previous?.timer)
    previous?.adapter?.pause()
  }

  function open(track, visited = new Set(), notice = '') {
    release()
    const frame = { id: ++generation, platform: track.platform, url: track.sourceUrl }
    const key = trackKey(track)
    const removedIndex = state.track && trackKey(state.track) === key ? state.removedIndex : null
    current = { id: frame.id, key, visited, wantsPlay: true }
    update({ ...initialPlayback, volume: state.volume, track, frame, status: 'loading', notice, removedIndex })
  }

  function advance(session, error) {
    if (session.finished) return
    session.finished = true
    clearTimeout(session.timer)
    session.visited.add(session.key)
    const { next: start } = queueNeighbors(queue, state.track, state.removedIndex)
    const next = queue.slice(start).find(track => !session.visited.has(trackKey(track)))
    if (next) {
      open(next, session.visited, error ? `${state.track.title}을(를) 건너뛰었어요. ${error}` : '')
    } else if (error) {
      update({ status: 'error', notice: error })
    } else {
      update({ status: 'ended', position: state.duration || state.position, notice: '' })
    }
  }

  function start(session) {
    if (session.finished || !session.wantsPlay || !session.adapter) return
    if (suspended || !session.visible || session.hidden) {
      update({ status: 'waiting' })
      return
    }
    session.wantsPlay = false
    clearTimeout(session.timer)
    session.timer = setTimeout(() => {
      if (session === current) update({ status: 'blocked' })
    }, 7000)
    session.adapter.play()
  }

  function volume(value) {
    if (!current?.adapter || !Number.isFinite(value)) return
    current.volumeChangedAt = Date.now()
    const next = bounded(value, 100)
    current.adapter.setVolume(next)
    update({ volume: next })
  }

  function sample(session, data) {
    const readings = {}
    if (Number.isFinite(data.duration)) readings.duration = Math.max(0, data.duration)
    const duration = readings.duration ?? state.duration
    if (Number.isFinite(data.position)) readings.position = bounded(data.position, duration || Infinity)
    if (Number.isFinite(data.volume) && Date.now() - (session.volumeChangedAt || 0) >= 1000) {
      readings.volume = bounded(data.volume, 100)
    }
    update(readings)
  }

  function receive(id, type, data) {
    const session = current
    if (session?.id !== id) return
    switch (type) {
      case 'visible':
        session.visible = data
        start(session)
        break
      case 'hidden':
        session.hidden = data
        if (data && state.frame.platform === 'youtube') {
          if (!session.finished && !session.pausedByUser && session.hasPlayed && ['playing', 'buffering'].includes(state.status)) {
            session.wantsPlay = true
          }
          clearTimeout(session.timer)
          session.adapter?.pause()
        } else start(session)
        break
      case 'ready':
        if (session.adapter || session.finished) break
        session.adapter = data
        if (state.volume !== null) volume(state.volume)
        update({ ready: true, status: session.hasPlayed ? state.status : 'ready' })
        start(session)
        break
      case 'sample':
        if (!session.finished) sample(session, data)
        break
      case 'metadata':
        if (!session.finished) update({ metadata: data })
        break
      case 'playing':
        if (suspended || (session.hidden && state.frame.platform === 'youtube')) {
          if (!session.finished && !session.pausedByUser) session.wantsPlay = true
          session.adapter?.pause()
          break
        }
        if (session.finished && state.status !== 'ended') break
        if (session.finished) session.visited = new Set()
        session.finished = false
        session.wantsPlay = false
        session.hasPlayed = true
        session.pausedByUser = false
        clearTimeout(session.timer)
        update({ status: 'playing', seekable: true })
        break
      case 'paused':
      case 'buffering':
        if (session.finished) break
        if (type === 'paused') clearTimeout(session.timer)
        update({ status: type })
        break
      case 'ended':
        if (session.hasPlayed) advance(session)
        break
      case 'blocked':
        if (session.finished || state.status === 'playing') break
        clearTimeout(session.timer)
        update({ status: 'blocked' })
        break
      case 'playlist-unknown':
        if (!session.finished) {
          update({ status: 'paused', notice: '플레이리스트의 마지막 곡을 확인할 수 없어요. 다음 곡을 직접 선택해 주세요.' })
        }
        break
      case 'connection':
        if (!session.adapter && !session.finished) update({ status: 'manual' })
        break
      case 'error':
        if (data.skip) advance(session, data.message)
        else if (!session.finished) {
          session.finished = true
          clearTimeout(session.timer)
          update({ status: 'error', notice: data.message })
        }
        break
    }
  }

  function play() {
    if (!state.track) return
    if (!current || current.finished) {
      open(state.track)
      return
    }
    if (state.status === 'playing') return
    current.pausedByUser = false
    current.wantsPlay = true
    start(current)
  }

  function pause() {
    if (!current || current.finished) return
    current.pausedByUser = true
    current.wantsPlay = false
    clearTimeout(current.timer)
    current.adapter?.pause()
  }

  function seek(seconds) {
    if (!current?.adapter || !current.hasPlayed || current.finished || !state.duration || !Number.isFinite(seconds)) return
    const position = bounded(seconds, state.duration)
    current.adapter.seek(position)
    update({ position })
  }

  function shortcut(key, repeat) {
    const controls = playbackControls(state)
    switch (key) {
      case ' ':
        if (!controls.canToggle) return false
        if (!repeat) {
          if (controls.pause) pause()
          else play()
        }
        return true
      case 'ArrowUp':
      case 'ArrowDown':
        if (!controls.canSetVolume) return false
        volume((state.volume ?? 100) + (key === 'ArrowUp' ? 5 : -5))
        return true
      case 'ArrowLeft':
      case 'ArrowRight':
        if (!controls.canSeek) return false
        seek(state.position + (key === 'ArrowRight' ? 5 : -5))
        return true
      default:
        return false
    }
  }

  return {
    receive,
    setQueue(items) {
      const key = state.track && trackKey(state.track)
      if (key && !items.some(item => trackKey(item) === key)) {
        const index = queue.findIndex(item => trackKey(item) === key)
        const next = index >= 0 ? index + 1 : state.removedIndex
        if (index >= 0 || state.removedIndex !== null) {
          const positions = new Map(items.map((item, i) => [trackKey(item), i]))
          const successor = queue.slice(next).find(item => positions.has(trackKey(item)))
          const removedIndex = successor ? positions.get(trackKey(successor))
            : queue.slice(0, index >= 0 ? index : next).filter(item => positions.has(trackKey(item))).length
          update({ removedIndex })
        }
      } else update({ removedIndex: null })
      queue = items
    },
    setSuspended(value) {
      if (suspended === value) return
      suspended = value
      if (!current || current.finished) return
      if (!value) {
        start(current)
      } else if (!current.pausedByUser && ['playing', 'buffering', 'waiting', 'ready', 'loading'].includes(state.status)) {
        current.wantsPlay = true
        clearTimeout(current.timer)
        current.adapter?.pause()
        update({ status: 'waiting' })
      }
    },
    select(track) {
      if (current?.key === trackKey(track)) play()
      else open(track)
    },
    restart(track) {
      open(track)
    },
    upgrade(track) {
      if (state.track?.linkOnly && !track.linkOnly && trackKey(state.track) === trackKey(track)) update({ track })
    },
    play,
    pause,
    stop() {
      release()
      update({ ...initialPlayback, track: state.track, volume: state.volume, removedIndex: state.removedIndex, status: 'stopped' })
    },
    reset() {
      release()
      update(initialPlayback)
    },
    dispose: release,
    seek,
    volume,
    shortcut,
  }
}
