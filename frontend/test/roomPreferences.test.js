import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readRoomPreferences, saveRoomPreferences, turntablePreset } from '../src/services/roomPreferences.js'

function browserWith(entries = []) {
  const storage = new Map(entries)
  return { localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  } }
}

test('room preferences follow the signed-in member and keep guest choices separate', () => {
  const browser = browserWith()
  const admin = { turntableStyle: 'c', motionPaused: true }
  const member = { turntableStyle: 'copper', motionPaused: false }
  const guest = { turntableStyle: 'silver', motionPaused: true }
  saveRoomPreferences(1, admin, browser)
  saveRoomPreferences(2, member, browser)
  saveRoomPreferences(null, guest, browser)
  assert.deepEqual(readRoomPreferences(2, browser), member)
  assert.deepEqual(readRoomPreferences(1, browser), admin)
  assert.deepEqual(readRoomPreferences(null, browser), guest)
  assert.deepEqual(readRoomPreferences(3, browser), { turntableStyle: 'silver', motionPaused: false })
})

test('legacy preferences are used only for guests until a guest makes a new choice', () => {
  const browser = browserWith([['vinyl-wave-turntable', 'copper']])
  assert.equal(readRoomPreferences(1, browser).turntableStyle, 'silver')
  assert.equal(readRoomPreferences(null, browser).turntableStyle, 'copper')
  saveRoomPreferences(null, { turntableStyle: 'c', motionPaused: true }, browser)
  assert.deepEqual(readRoomPreferences(null, browser), { turntableStyle: 'c', motionPaused: true })
})

test('invalid entries, blocked storage and unknown presets leave the defaults available', () => {
  const malformed = browserWith([['vinyl-wave-room:1', '{'], ['vinyl-wave-room:2', '{"turntableStyle":"bad","motionPaused":"true"}']])
  const blocked = { get localStorage() { throw new Error('Storage blocked') } }
  const defaults = { turntableStyle: 'silver', motionPaused: false }
  assert.deepEqual(readRoomPreferences(1, malformed), defaults)
  assert.deepEqual(readRoomPreferences(2, malformed), defaults)
  saveRoomPreferences(1, defaults, blocked)
  assert.deepEqual(readRoomPreferences(1, blocked), defaults)
  assert.equal(turntablePreset('copper'), 'copper')
  assert.equal(turntablePreset('unknown'), null)
})
