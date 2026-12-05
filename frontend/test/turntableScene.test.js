import assert from 'node:assert/strict'
import { test } from 'node:test'
import { paintLabelArtwork } from '../src/services/turntableLabel.js'
import { turntablePose } from '../src/services/turntableScene.js'

test('the vinyl spins at 33⅓ RPM only during playback, while the arm stays on a paused record', () => {
  const idle = turntablePose({ record: 0, arm: 0 }, 'idle', 0, true)
  const playing = turntablePose(idle, 'playing', .45, false)
  assert.ok(Math.abs(playing.record - Math.PI / 2) < 1e-10)
  const paused = turntablePose(playing, 'paused', 1, false)
  assert.equal(paused.record, playing.record)
  assert.ok(paused.arm < idle.arm)
  const stopped = turntablePose(paused, 'stopped', 1, true)
  assert.equal(stopped.arm, idle.arm)
  assert.equal(stopped.moving, false)
  const reduced = turntablePose(stopped, 'playing', 1, true)
  assert.equal(reduced.record, stopped.record)
  assert.equal(reduced.moving, false)
})

test('the stylus advances inward and follows a seek without spinning a paused record', () => {
  const outer = turntablePose({ arm: 0, record: 1 }, 'paused', 0, true, 0)
  const middle = turntablePose(outer, 'paused', 0, true, .5)
  const inner = turntablePose(middle, 'paused', 0, true, 1)
  assert.ok(inner.arm < middle.arm && middle.arm < outer.arm)
  assert.equal(inner.record, outer.record)
})

test('LP artwork fills a circular label and crops the padding from YouTube HQ thumbnails', () => {
  const calls = []
  const context = Object.fromEntries(
    ['clearRect', 'save', 'beginPath', 'arc', 'clip', 'drawImage', 'restore'].map(
      name => [name, (...args) => calls.push([name, ...args])],
    ),
  )
  const thumbnail = { naturalWidth: 480, naturalHeight: 360, src: 'https://i.ytimg.com/vi/WoGyMyEQ4hI/hqdefault.jpg' }
  paintLabelArtwork(context, 256, thumbnail)
  assert.deepEqual(calls, [
    ['clearRect', 0, 0, 256, 256],
    ['save'],
    ['beginPath'],
    ['arc', 128, 128, 128, 0, Math.PI * 2],
    ['clip'],
    ['drawImage', thumbnail, 105, 45, 270, 270, 0, 0, 256, 256],
    ['restore'],
  ])
  const cover = { ...thumbnail, src: 'https://i1.sndcdn.com/cover.jpg' }
  paintLabelArtwork(context, 256, cover)
  assert.deepEqual(calls.at(-2), ['drawImage', cover, 60, 0, 360, 360, 0, 0, 256, 256])
})
