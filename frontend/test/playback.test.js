import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPlayback, initialPlayback } from '../src/services/playback.js'
import { queueNeighbors } from '../src/services/playerState.js'

const first = { platform: 'youtube', externalId: 'first', title: 'First' }
const second = { platform: 'soundcloud', externalId: 'second', title: 'Second' }
const third = { platform: 'youtube', externalId: 'third', title: 'Third' }

function fixture(context) {
  let state = initialPlayback
  const calls = []
  const controls = {
    play: () => calls.push(['play']),
    pause: () => calls.push(['pause']),
    seek: value => calls.push(['seek', value]),
    setVolume: value => calls.push(['volume', value]),
  }

  const engine = createPlayback(next => { state = next })
  engine.setQueue([first, second, third])
  context.after(engine.dispose)
  return {
    engine,
    calls,
    queue: engine.setQueue,
    get state() { return state },
    event(type, data, id = state.frame.id) { engine.receive(id, type, data) },
    ready() { engine.receive(state.frame.id, 'ready', controls) },
  }
}

test('starts only after the current frame is visible and reacts to real playback events', context => {
  const f = fixture(context)
  f.engine.select(first)
  f.ready()
  f.ready()
  assert.equal(f.state.status, 'waiting')
  f.event('visible', true)
  f.event('visible', true)
  assert.deepEqual(f.calls, [['play']])
  assert.equal(f.state.status, 'waiting')
  f.event('buffering')
  assert.equal(f.state.status, 'buffering')
  f.event('playing')
  f.event('sample', { position: 10, duration: 30, volume: 90 })
  f.engine.seek(100)
  f.engine.volume(35)
  f.engine.pause()
  assert.equal(f.state.status, 'playing')
  f.event('paused')
  assert.equal(f.state.status, 'paused')
  assert.equal(f.state.position, 30)
  assert.deepEqual(f.calls, [['play'], ['seek', 30], ['volume', 35], ['pause']])
})

test('space pauses and resumes the same track without toggling on key repeat', context => {
  const f = fixture(context)
  assert.equal(f.engine.shortcut(' '), false)
  f.engine.select(first)
  f.ready()
  f.event('visible', true)
  f.event('playing')
  f.event('sample', { position: 14, duration: 60 })
  const frame = f.state.frame

  assert.equal(f.engine.shortcut(' '), true)
  f.event('paused')
  assert.equal(f.engine.shortcut(' ', true), true)
  assert.deepEqual(f.calls, [['play'], ['pause']])

  assert.equal(f.engine.shortcut(' '), true)
  f.event('playing')
  assert.deepEqual(f.calls, [['play'], ['pause'], ['play']])
  assert.equal(f.state.frame, frame)
  assert.equal(f.state.position, 14)
})

test('arrow shortcuts adjust live volume and position in steps of five within their bounds', context => {
  const f = fixture(context)
  f.engine.select(first)
  assert.equal(f.engine.shortcut('ArrowDown'), false)
  assert.equal(f.engine.shortcut('ArrowRight'), false)
  f.ready()
  f.event('visible', true)
  f.event('playing')
  f.event('sample', { position: 2, duration: 8, volume: 98 })

  f.engine.shortcut('ArrowLeft')
  f.engine.shortcut('ArrowRight')
  f.engine.shortcut('ArrowRight', true)
  f.engine.shortcut('ArrowUp')
  f.engine.shortcut('ArrowDown')
  f.engine.volume(3)
  f.engine.shortcut('ArrowDown')
  assert.deepEqual(f.calls, [['play'], ['seek', 0], ['seek', 5], ['seek', 8], ['volume', 100], ['volume', 95], ['volume', 3], ['volume', 0]])
  assert.equal(f.engine.shortcut('x'), false)
  f.engine.stop()
  assert.equal(f.engine.shortcut('ArrowUp'), false)
  assert.equal(f.engine.shortcut('ArrowLeft'), false)
})

test('suspending for sign-in pauses the same player and preserves its position and volume', context => {
  const f = fixture(context)
  f.engine.select(first)
  f.ready()
  f.event('visible', true)
  f.event('playing')
  f.event('sample', { position: 14, duration: 60, volume: 35 })
  const frame = f.state.frame
  f.engine.setSuspended(true)
  f.event('visible', false)
  f.event('paused')
  f.engine.setSuspended(false)
  assert.deepEqual(f.calls, [['play'], ['pause']])
  f.event('visible', true)
  f.event('playing')
  assert.deepEqual(f.calls, [['play'], ['pause'], ['play']])
  assert.equal(f.state.frame, frame)
  assert.equal(f.state.position, 14)
  assert.equal(f.state.volume, 35)
  f.engine.pause()
  f.event('paused')
  f.engine.setSuspended(true)
  f.engine.setSuspended(false)
  assert.deepEqual(f.calls.at(-1), ['pause'])
})

test('late callbacks cannot change the current generation after a fast platform switch or stop', context => {
  const f = fixture(context)
  f.engine.select(first)
  f.ready()
  const firstId = f.state.frame.id
  f.engine.select(second)
  const secondId = f.state.frame.id
  f.engine.select(third)
  f.event('playing', undefined, firstId)
  f.event('error', { skip: true, message: 'stale' }, secondId)
  assert.equal(f.state.track, third)
  assert.equal(f.state.status, 'loading')
  assert.deepEqual(f.calls, [['pause']])
  const thirdId = f.state.frame.id
  f.engine.stop()
  f.event('ready', {}, thirdId)
  assert.equal(f.state.status, 'stopped')
  assert.equal(f.state.frame, null)
})

test('removing a playing track keeps its position for manual and automatic navigation', context => {
  const f = fixture(context)
  f.engine.select(second)
  f.event('playing')
  const remaining = [first, third]
  f.queue(remaining)
  const { previous, next } = queueNeighbors(remaining, f.state.track, f.state.removedIndex)
  assert.equal(remaining[previous], first)
  assert.equal(remaining[next], third)
  f.event('ended')
  assert.equal(f.state.track, third)
  f.event('playing')
  f.queue([first])
  f.event('ended')
  assert.equal(f.state.status, 'ended')
})

test('restarting the same track uses a new frame and keeps the chosen volume', context => {
  const f = fixture(context)
  f.engine.select(first)
  f.ready()
  f.event('playing')
  f.event('sample', { position: 12, duration: 30, volume: 35 })
  const previousId = f.state.frame.id
  f.queue([first])
  f.engine.restart(first)
  f.event('ended', undefined, previousId)
  assert.equal(f.state.track, first)
  assert.notEqual(f.state.frame.id, previousId)
  assert.equal(f.state.status, 'loading')
  assert.equal(f.state.position, 0)
  assert.equal(f.state.volume, 35)
})

test('ended uses the latest queue and consecutive errors never revisit played tracks', context => {
  const f = fixture(context)
  f.engine.select(first)
  f.event('playing')
  const firstId = f.state.frame.id
  f.queue([first, third, second])
  f.event('ended')
  f.event('ended', undefined, firstId)
  assert.equal(f.state.track, third)
  assert.equal(f.state.notice, '')
  f.event('error', { skip: true, message: 'removed' })
  assert.equal(f.state.track, second)
  assert.match(f.state.notice, /Third/)
  f.queue([second, first, third])
  f.event('error', { skip: true, message: 'private' })
  assert.equal(f.state.track, second)
  assert.equal(f.state.status, 'error')
  f.engine.play()
  f.event('playing')
  f.queue([second])
  f.event('ended')
  f.event('ended')
  assert.equal(f.state.status, 'ended')
  assert.equal(f.state.track, second)
})

test('autoplay denial keeps the selected song and a new click can retry', context => {
  const f = fixture(context)
  f.engine.select(first)
  f.ready()
  f.event('visible', true)
  f.event('blocked')
  assert.equal(f.state.status, 'blocked')
  assert.equal(f.state.track, first)
  f.event('visible', true)
  assert.deepEqual(f.calls, [['play']])
  f.engine.play()
  f.event('playing')
  assert.equal(f.state.status, 'playing')
  assert.deepEqual(f.calls, [['play'], ['play']])
})

test('YouTube pauses in a hidden tab and resumes the same frame when both tab and player are visible', context => {
  const f = fixture(context)
  f.engine.select(first)
  f.ready()
  f.event('visible', true)
  f.event('playing')
  f.event('sample', { position: 10, duration: 30 })
  const frame = f.state.frame

  f.event('hidden', true)
  f.event('paused')
  f.event('visible', false)
  f.event('hidden', false)
  assert.deepEqual(f.calls, [['play'], ['pause']])

  f.event('visible', true)
  f.event('playing')
  assert.deepEqual(f.calls, [['play'], ['pause'], ['play']])
  assert.equal(f.state.frame, frame)
  assert.equal(f.state.position, 10)
})

test('tab return does not undo an explicit pause or pause an active SoundCloud widget', context => {
  const f = fixture(context)
  f.engine.select(first)
  f.ready()
  f.event('visible', true)
  f.event('playing')
  f.engine.pause()
  f.event('hidden', true)
  f.event('paused')
  f.event('hidden', false)
  assert.equal(f.state.status, 'paused')
  assert.equal(f.calls.filter(([action]) => action === 'play').length, 1)

  f.engine.select(second)
  f.ready()
  f.event('visible', true)
  f.event('playing')
  const callsBeforeHide = f.calls.length
  f.event('hidden', true)
  f.event('hidden', false)
  assert.equal(f.calls.length, callsBeforeHide)
  assert.equal(f.state.status, 'playing')
})
