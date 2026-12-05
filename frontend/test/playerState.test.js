import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addToQueue, moveQueueItem, queuePlaylist } from '../src/services/playerState.js'

const first = Object.freeze({ platform: 'youtube', externalId: 'one' })
const second = Object.freeze({ platform: 'soundcloud', externalId: 'one' })

test('the queue deduplicates by platform and external ID together', () => {
  const queue = Object.freeze([first])
  assert.equal(addToQueue(queue, { ...first }), queue)
  assert.deepEqual(addToQueue(queue, second), [first, second])
})

test('a catalog track upgrades the earlier link entry in place', () => {
  const link = { ...first, linkOnly: true }
  const catalog = { ...first, title: 'Saved title' }
  const queue = addToQueue([link, second], catalog)
  assert.deepEqual(queue, [catalog, second])
  assert.equal(addToQueue(queue, link), queue)
})

test('moving a queue item preserves the other items and ignores missing positions', () => {
  const queue = Object.freeze([first, second])
  assert.deepEqual(moveQueueItem(queue, 1, -1), [second, first])
  assert.equal(moveQueueItem(queue, 0, -1), queue)
  assert.equal(moveQueueItem(queue, 1, 1), queue)
  assert.equal(moveQueueItem(queue, -1, 1), queue)
})

test('adding an album preserves the existing queue, opening it puts the album in playing order', () => {
  const saved = { ...first, title: 'Saved title', trackId: 1 }
  const albumTrack = { ...first, title: 'Album title' }
  const otherAlbumTrack = { ...first, externalId: 'two' }
  assert.deepEqual(queuePlaylist([saved, second], [albumTrack, otherAlbumTrack], false), [saved, second, otherAlbumTrack])
  assert.deepEqual(queuePlaylist([saved, second], [albumTrack, otherAlbumTrack], true), [second, saved, otherAlbumTrack])
})
