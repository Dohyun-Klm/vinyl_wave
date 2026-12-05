import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connectSoundCloud, connectYouTube } from '../src/services/playerAdapters.js'

const events = Object.fromEntries(['READY', 'PLAY', 'PAUSE', 'PLAY_PROGRESS', 'SEEK', 'FINISH', 'ERROR'].map(name => [name, name]))

test('YouTube playlist videos advance the app only at the confirmed last video', () => {
  let onStateChange
  const signals = []
  const disconnect = connectYouTube({
    Player: class {
      constructor(_iframe, { events }) { onStateChange = events.onStateChange }
      destroy() {}
    },
  }, null, true, signal => signals.push(signal))
  const endAt = index => onStateChange({ data: 0, target: {
    getPlaylist: () => ['first', 'second'],
    getPlaylistIndex: () => index,
  } })

  endAt(0)
  endAt(-1)
  endAt(1)
  disconnect()
  endAt(1)
  assert.deepEqual(signals, ['buffering', 'playlist-unknown', 'ended'])
})

test('imports YouTube playlist IDs once without starting playback', () => {
  let handlers
  const signals = []
  const target = { getPlaylist: () => [] }
  const disconnect = connectYouTube({
    Player: class {
      constructor(_iframe, { events }) { handlers = events }
      destroy() {}
    },
  }, null, true, (...signal) => signals.push(signal), true)

  handlers.onReady({ target })
  target.getPlaylist = () => ['first', 'second']
  handlers.onError({ target, data: 101 })
  handlers.onStateChange({ target })
  disconnect()
  assert.deepEqual(signals, [['playlist', ['first', 'second']]])
})

test('SoundCloud playlists advance the app only after their confirmed last sound', () => {
  const listeners = new Map()
  const signals = []
  let index = 0
  const widget = {
    bind: (name, callback) => listeners.set(name, callback),
    unbind: name => listeners.delete(name),
    getCurrentSoundIndex: callback => callback(index),
    getCurrentSound: callback => callback({ title: `Track ${index + 1}` }),
    getSounds: callback => callback([{}, {}]),
    getDuration: callback => callback(10000),
    getVolume: callback => callback(80),
  }
  const disconnect = connectSoundCloud(widget, events, true, (...signal) => signals.push(signal))
  listeners.get('READY')()
  listeners.get('PLAY')()
  listeners.get('FINISH')()
  assert.equal(signals.at(-1)[0], 'buffering')
  assert.ok(!signals.some(([event]) => event === 'ended'))

  index = 1
  listeners.get('PLAY')()
  listeners.get('FINISH')()
  assert.equal(signals.at(-1)[0], 'ended')
  disconnect()
  assert.equal(listeners.size, 0)
})
