import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { openDatabase } from '../src/database.js'
import { fixture, member, password, write } from './fixtures/api.js'

const youtube = { url: 'https://youtu.be/M7lc1UVf-VE?si=test', title: 'Blue in Green', artist: 'Miles Davis', album: 'Kind of Blue' }
const soundcloud = { url: 'https://soundcloud.com/forss/flickermood', title: 'Flickermood', artworkUrl: 'https://i1.sndcdn.com/artworks-flickermood-t500x500.jpg' }

test('a private playlist supports CRUD, duplicate-safe additions, and member isolation', async context => {
  const { app, api } = fixture(context)
  const { agent: alice } = await member(app, 'alice')
  const { agent: bob } = await member(app, 'bob')
  await api.get('/api/v1/playlists').expect(401)
  await write(alice, 'post', '/playlists', { name: '', userId: 2 }).expect(400)
  const { body: list } = await write(alice, 'post', '/playlists', { name: 'Jazz' }).expect(201)
  const path = `/playlists/${list.id}`
  await alice.get('/api/v1/playlists').expect(200, [list])
  await bob.get('/api/v1/playlists').expect(200, [])
  await bob.get(`/api/v1${path}`).expect(404)
  await write(bob, 'patch', path, { name: 'Stolen' }).expect(404)
  await write(bob, 'delete', path).expect(404)
  await write(bob, 'post', `${path}/tracks`, youtube).expect(404)
  await write(bob, 'patch', `${path}/order`, { itemIds: [] }).expect(404)

  const renamed = await write(alice, 'patch', path, { name: 'Evening jazz' }).expect(200)
  assert.equal(renamed.body.name, 'Evening jazz')
  await write(alice, 'post', `${path}/tracks`, { ...youtube, url: 'https://example.com/track' }).expect(400)
  const { body: track } = await write(alice, 'post', `${path}/tracks`, youtube).expect(201)
  assert.equal(track.sourceUrl, 'https://www.youtube.com/watch?v=M7lc1UVf-VE')
  await write(alice, 'post', `${path}/tracks`, { ...youtube, url: track.sourceUrl }).expect(200, track)
  await write(bob, 'post', '/favorites', { trackId: track.trackId }).expect(404)
  await write(bob, 'delete', `${path}/tracks/${track.itemId}`).expect(404)
  const snapshot = await alice.get(`/api/v1${path}`).expect(200)
  assert.deepEqual(snapshot.body.tracks, [track])
  await write(alice, 'delete', path).expect(204)
  await alice.get(`/api/v1${path}`).expect(404)
})

test('playlist reordering is all-or-nothing, including a mid-update database failure', async context => {
  const { app, db } = fixture(context)
  const { agent } = await member(app, 'alice')
  const { body: list } = await write(agent, 'post', '/playlists', { name: 'Jazz' }).expect(201)
  const path = `/playlists/${list.id}`
  const first = (await write(agent, 'post', `${path}/tracks`, youtube).expect(201)).body.itemId
  const second = (await write(agent, 'post', `${path}/tracks`, soundcloud).expect(201)).body.itemId
  const order = async () => (await agent.get(`/api/v1${path}`).expect(200)).body.tracks.map(item => item.itemId)
  await write(agent, 'patch', `${path}/order`, { itemIds: [second, second] }).expect(400)
  assert.deepEqual(await order(), [first, second])
  db.exec(`
    CREATE TRIGGER block_reorder BEFORE UPDATE OF position ON playlist_tracks
    WHEN NEW.position = 1 BEGIN SELECT RAISE(ABORT, 'test rollback'); END;
  `)
  await write(agent, 'patch', `${path}/order`, { itemIds: [second, first] }).expect(500)
  assert.deepEqual(await order(), [first, second])
  db.exec('DROP TRIGGER block_reorder')
  await write(agent, 'patch', `${path}/order`, { itemIds: [second, first] }).expect(204)
  assert.deepEqual(await order(), [second, first])
  await write(agent, 'delete', `${path}/tracks/${second}`).expect(204)
  assert.deepEqual(await order(), [first])
})

test('album saves append in order, can be retried, and roll back entirely at capacity', async context => {
  const { app, db } = fixture(context)
  const { agent } = await member(app, 'album_owner')
  const { body: list } = await write(agent, 'post', '/playlists', { name: 'Albums' }).expect(201)
  const path = `/playlists/${list.id}`
  const batch = `${path}/tracks/batch`
  const makeTrack = index => ({
    url: `https://youtu.be/${String(index).padStart(11, '0')}`,
    title: '가'.repeat(150),
    artist: '나'.repeat(120),
    album: '다'.repeat(120),
  })
  const tracks = Array.from({ length: 99 }, (_, index) => makeTrack(index))

  await write(agent, 'post', batch, { tracks: [tracks[0], { ...tracks[1], title: '' }] }).expect(400)
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM tracks').get().count, 0)
  await write(agent, 'post', batch, { tracks }).expect(201, { added: 99 })
  await write(agent, 'post', batch, { tracks }).expect(200, { added: 0 })
  await write(agent, 'post', batch, { tracks: [makeTrack(99), makeTrack(100)] })
    .expect(409, { error: { code: 'TRACK_LIMIT' } })
  const result = await agent.get(`/api/v1${path}`).expect(200)
  assert.deepEqual(result.body.tracks.map(track => track.externalId), tracks.map(track => track.url.split('/').at(-1)))
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM tracks').get().count, 99)
})

test('playlist and track limits are enforced without leaving stray track records', async context => {
  const { app, db } = fixture(context)
  const { agent, id } = await member(app, 'alice')
  const { body: list } = await write(agent, 'post', '/playlists', { name: 'Jazz' }).expect(201)
  db.prepare(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 49)
    INSERT INTO playlists (user_id, name, created_at, updated_at)
    SELECT ?, 'list' || i, 0, 0 FROM n
  `).run(id)
  await write(agent, 'post', '/playlists', { name: 'Too many' }).expect(409, { error: { code: 'PLAYLIST_LIMIT' } })
  db.prepare(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100)
    INSERT INTO tracks (user_id, platform, external_id, source_url, title)
    SELECT ?, 'youtube', 'test' || i, 'https://example.com', 'Track' FROM n
  `).run(id)
  db.prepare(`
    INSERT INTO playlist_tracks (playlist_id, user_id, track_id, position, added_at)
    SELECT ?, ?, id, id - 1, 0 FROM tracks
  `).run(list.id, id)
  await write(agent, 'post', `/playlists/${list.id}/tracks`, youtube).expect(409, { error: { code: 'TRACK_LIMIT' } })
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM tracks').get().count, 100)
})

test('saved tracks, favorites, and sessions survive reopening the database', async context => {
  const directory = mkdtempSync(join(tmpdir(), 'vinyl-wave-test-'))
  const file = join(directory, 'test.sqlite')
  let db = openDatabase(file)
  context.after(() => {
    db.close()
    rmSync(file, { force: true })
    rmdirSync(directory)
  })
  const app = createApp(db)
  const { agent } = await member(app, 'alice')
  const { body: list } = await write(agent, 'post', '/playlists', { name: 'Evening' }).expect(201)
  const { body: track } = await write(agent, 'post', `/playlists/${list.id}/tracks`, soundcloud).expect(201)
  const favorite = await write(agent, 'post', '/favorites', { trackId: track.trackId }).expect(201)
  await write(agent, 'post', '/favorites', soundcloud).expect(200, favorite.body)
  await write(agent, 'post', '/library/shared', { trackId: track.trackId }).expect(201)

  const { headers } = await write(agent, 'post', '/auth/login', { username: 'alice', password }).expect(200)
  const cookie = headers['set-cookie'][0].split(';')[0]
  db.close()
  db = openDatabase(file)
  const reopened = request(createApp(db))
  const shared = await reopened.get('/api/v1/library/shared').expect(200)
  assert.equal(shared.body[0].sourceUrl, soundcloud.url)
  await reopened.get('/api/v1/auth/me').set('Cookie', cookie).expect(200)
  await reopened.get('/api/v1/favorites').set('Cookie', cookie).expect(200, [favorite.body])
  const playlist = await reopened.get(`/api/v1/playlists/${list.id}`).set('Cookie', cookie).expect(200)
  assert.deepEqual(playlist.body.tracks, [track])
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 2)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  await write(reopened, 'delete', `/favorites/${track.trackId}`).set('Cookie', cookie).expect(204)
  await reopened.get('/api/v1/favorites').set('Cookie', cookie).expect(200, [])
  await reopened.get(`/api/v1/playlists/${list.id}`).set('Cookie', cookie).expect(200, playlist.body)
})

test('adding the artwork column preserves rows from the original database schema', context => {
  const directory = mkdtempSync(join(tmpdir(), 'vinyl-wave-artwork-'))
  context.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'legacy.sqlite')
  const legacy = new DatabaseSync(file)
  legacy.exec(readFileSync(new URL('../migrations/001-initial.sql', import.meta.url), 'utf8'))
  legacy.exec(`
    PRAGMA user_version = 1;
    INSERT INTO users (id, username, password_hash, nickname, created_at) VALUES (1, 'legacy', 'unused', 'Legacy', 0);
    INSERT INTO tracks (id, user_id, platform, external_id, source_url, title)
    VALUES (1, 1, 'youtube', 'M7lc1UVf-VE', 'https://www.youtube.com/watch?v=M7lc1UVf-VE', 'Saved before artwork');
    INSERT INTO favorites (user_id, track_id, created_at) VALUES (1, 1, 0);
  `)
  legacy.close()

  const migrated = openDatabase(file)
  try {
    const row = migrated.prepare(`
      SELECT t.title, t.artwork_url FROM tracks t JOIN favorites f ON f.track_id = t.id WHERE f.user_id = 1
    `).get()
    assert.equal(row.title, 'Saved before artwork')
    assert.equal(row.artwork_url, null)
    assert.equal(migrated.prepare('PRAGMA user_version').get().user_version, 2)
  } finally {
    migrated.close()
  }
})

test('favorites enforce capacity without rejecting a repeat of an existing favorite', async context => {
  const { app, db } = fixture(context)
  const { agent, id } = await member(app, 'alice')
  const first = await write(agent, 'post', '/favorites', youtube).expect(201)
  db.prepare(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 499)
    INSERT INTO tracks (user_id, platform, external_id, source_url, title)
    SELECT ?, 'youtube', 'test' || i, 'https://example.com', 'Track' FROM n
  `).run(id)
  db.prepare(`
    INSERT INTO favorites (user_id, track_id, created_at)
    SELECT user_id, id, 0 FROM tracks WHERE id <> ?
  `).run(first.body.trackId)
  await write(agent, 'post', '/favorites', youtube).expect(200, first.body)
  await write(agent, 'post', '/favorites', soundcloud).expect(409, { error: { code: 'FAVORITE_LIMIT' } })
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM tracks').get().count, 500)
})
