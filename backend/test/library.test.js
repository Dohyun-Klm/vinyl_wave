import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { bootstrapAdmin } from '../src/auth.js'
import { fixture, member, password, write } from './fixtures/api.js'

const kindOfBlue = {
  url: 'https://youtu.be/M7lc1UVf-VE',
  title: 'Blue in Green',
  artist: 'Miles Davis',
  album: 'Kind of Blue',
}
const playlist = {
  url: 'https://soundcloud.com/forss/sets/soulhack?utm_source=sample',
  title: 'Soulhack',
  artist: 'Forss',
  album: 'Soulhack',
  artworkUrl: 'https://i1.sndcdn.com/artworks-soulhack-t500x500.jpg',
}

test('personal search returns the current member’s saved music only', async context => {
  const { app, db, api } = fixture(context)
  const { agent: alice } = await member(app, 'alice')
  const { agent: bob } = await member(app, 'bob')
  const track = (await write(alice, 'post', '/favorites', kindOfBlue).expect(201)).body
  const { body: list } = await write(alice, 'post', '/playlists', { name: 'Jazz' }).expect(201)
  await write(alice, 'post', `/playlists/${list.id}/tracks`, { trackId: track.trackId }).expect(201)
  await write(bob, 'post', '/favorites', { ...playlist, artist: 'Björk' }).expect(201)

  await api.get('/api/v1/library/mine').expect(401)
  for (const q of ['blue in green', 'MILES', 'kind OF BLUE']) {
    const { body } = await alice.get('/api/v1/library/mine').query({ q }).expect(200)
    assert.deepEqual(body.map(item => item.trackId), [track.trackId])
    assert.equal(body[0].sharedId, null)
  }
  const unicode = await bob.get('/api/v1/library/mine').query({ q: 'BJÖRK' }).expect(200)
  assert.equal(unicode.body[0].artist, 'Björk')
  await bob.get('/api/v1/library/mine').query({ q: 'kind of blue' }).expect(200, [])
  await alice.get('/api/v1/library/mine').query({ userId: 2 }).expect(400)
  await alice.get('/api/v1/library/mine').query({ q: '%' }).expect(200, [])
  await api.get('/api/v1/library/shared').expect(200, [])

  await bootstrapAdmin(db, 'admin', password)
  const admin = request.agent(app)
  await write(admin, 'post', '/auth/login', { username: 'admin', password }).expect(200)
  await admin.get('/api/v1/library/mine').expect(200, [])
  await admin.get(`/api/v1/playlists/${list.id}`).expect(404)
})

test('existing public registrations stay visible and cannot be withdrawn separately', async context => {
  const { app, api } = fixture(context)
  const { agent: alice } = await member(app, 'alice')
  const { agent: bob } = await member(app, 'bob')
  const { body: track } = await write(alice, 'post', '/favorites', playlist).expect(201)
  await api.get('/api/v1/library/shared').query({ q: 'soul' }).expect(200, [])
  await write(api, 'post', '/library/shared', { trackId: track.trackId }).expect(401)
  await write(bob, 'post', '/library/shared', { trackId: track.trackId }).expect(404)
  const published = await write(alice, 'post', '/library/shared', { trackId: track.trackId }).expect(201)
  await write(alice, 'post', '/library/shared', { trackId: track.trackId }).expect(200, published.body)
  const publicRow = {
    platform: 'soundcloud', externalId: '/forss/sets/soulhack',
    sourceUrl: 'https://soundcloud.com/forss/sets/soulhack',
    title: 'Soulhack', artist: 'Forss', album: 'Soulhack',
    artworkUrl: playlist.artworkUrl,
  }
  await api.get('/api/v1/library/shared').query({ q: 'soul' }).expect(200, [publicRow])
  await api.get('/api/v1/library/shared').query({ limit: 21 }).expect(400)
  await api.get('/api/v1/library/shared?q=one&q=two').expect(400)
  await alice.get('/api/v1/library/shared/mine').expect(404)
  await write(alice, 'delete', `/library/shared/${published.body.sharedId}`).expect(404)
  await alice.get('/api/v1/library/mine').expect(200)
  await api.get('/api/v1/library/shared').expect(200, [publicRow])
  await write(alice, 'delete', `/library/saved/${track.trackId}`).expect(204)
  await alice.get('/api/v1/library/mine').expect(200, [])
  await api.get('/api/v1/library/shared').expect(200, [])
})

test('two public registrations of the same video return one result', async context => {
  const { app, api } = fixture(context)
  const { agent: alice } = await member(app, 'alice')
  const { agent: bob } = await member(app, 'bob')
  const first = await write(alice, 'post', '/favorites', kindOfBlue).expect(201)
  const second = await write(bob, 'post', '/favorites', { ...kindOfBlue, title: 'Private label' }).expect(201)
  await write(alice, 'post', '/library/shared', { trackId: first.body.trackId }).expect(201)
  await api.get('/api/v1/library/shared').query({ q: 'Private label' }).expect(200, [])
  await write(bob, 'post', '/library/shared', { trackId: second.body.trackId }).expect(201)
  const { body } = await api.get('/api/v1/library/shared').expect(200)
  assert.equal(body.length, 1)
  assert.equal(body[0].title, 'Private label')
  await write(bob, 'delete', `/library/saved/${second.body.trackId}`).expect(204)
  const remaining = await api.get('/api/v1/library/shared').expect(200)
  assert.equal(remaining.body[0].title, kindOfBlue.title)
  await write(alice, 'delete', `/library/saved/${first.body.trackId}`).expect(204)
  await api.get('/api/v1/library/shared').expect(200, [])
})

test('a YouTube playlist keeps its share URL when saved and searched', async context => {
  const { app, api } = fixture(context)
  const { agent } = await member(app, 'alice')
  const { body: track } = await write(agent, 'post', '/favorites', {
    url: 'https://music.youtube.com/playlist?list=PLC77007E23FF423C6&si=tracking',
    title: 'YouTube playlist',
    artworkUrl: 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg',
  }).expect(201)

  assert.equal(track.sourceUrl, 'https://www.youtube.com/playlist?list=PLC77007E23FF423C6')
  assert.equal(track.externalId, 'PLC77007E23FF423C6')
  const { body: personal } = await agent.get('/api/v1/library/mine').query({ q: 'youtube playlist' }).expect(200)
  assert.equal(personal[0].trackId, track.trackId)
  await write(agent, 'post', '/library/shared', { trackId: track.trackId }).expect(201)
  const { body: shared } = await api.get('/api/v1/library/shared').query({ q: 'youtube playlist' }).expect(200)
  assert.equal(shared[0].sourceUrl, track.sourceUrl)
})

test('publishing at the cap allows a retry of an existing publication', async context => {
  const { app, db } = fixture(context)
  const { agent, id } = await member(app, 'alice')
  const favorite = await write(agent, 'post', '/favorites', playlist).expect(201)
  db.prepare(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 500)
    INSERT INTO tracks (user_id, platform, external_id, source_url, title)
    SELECT ?, 'youtube', 'test' || i, 'https://example.com', 'Track' FROM n
  `).run(id)
  db.prepare(`
    INSERT INTO shared_tracks (track_id, title, artist, album, created_at)
    SELECT id, title, artist, album, 0 FROM tracks WHERE platform = 'youtube'
  `).run()
  await write(agent, 'post', '/library/shared', { trackId: favorite.body.trackId }).expect(409)
  const published = db.prepare('SELECT track_id FROM shared_tracks LIMIT 1').get().track_id
  await write(agent, 'post', '/favorites', { trackId: published }).expect(201)
  await write(agent, 'post', '/library/shared', { trackId: published }).expect(200)
})

test('saving songs together adds them to the member library and the public shelf without duplicates', async context => {
  const { app, api } = fixture(context)
  const { agent: alice } = await member(app, 'alice')
  const { agent: bob } = await member(app, 'bob')
  const song = { ...kindOfBlue, url: 'https://youtu.be/12s3TIigzeI', title: 'Another track' }
  const batch = { tracks: [kindOfBlue, song, kindOfBlue] }
  await write(api, 'post', '/library/saved', batch).expect(401)
  await write(alice, 'post', '/library/saved', batch).expect(200, { count: 2 })
  await write(alice, 'post', '/library/saved', batch).expect(200, { count: 2 })
  const personal = await alice.get('/api/v1/library/mine').query({ q: 'Kind of Blue' }).expect(200)
  assert.equal(personal.body.length, 2)
  assert.ok(personal.body.every(track => track.saved && track.sharedId))
  await bob.get('/api/v1/library/mine').expect(200, [])
  const shelf = await api.get('/api/v1/library/shared').query({ q: 'Kind of Blue' }).expect(200)
  assert.deepEqual(shelf.body.map(track => track.title).sort(), ['Another track', 'Blue in Green'])
  assert.ok(shelf.body.every(track => !('trackId' in track) && !('username' in track)))

  const first = personal.body.find(track => track.title === kindOfBlue.title)
  await write(bob, 'delete', `/library/saved/${first.trackId}`).expect(404)
  await write(bob, 'post', '/library/saved', { tracks: [kindOfBlue] }).expect(200, { count: 1 })
  const list = (await write(alice, 'post', '/playlists', { name: 'Jazz' }).expect(201)).body
  await write(alice, 'post', `/playlists/${list.id}/tracks`, { trackId: first.trackId }).expect(201)
  await write(alice, 'delete', `/library/saved/${first.trackId}`).expect(204)
  await alice.get(`/api/v1/playlists/${list.id}`).expect(200)
  const remaining = await api.get('/api/v1/library/shared').query({ q: kindOfBlue.title }).expect(200)
  assert.equal(remaining.body.length, 1)
})

test('a failed or over-capacity shelf save makes no partial changes to an album', async context => {
  const { app, db, api } = fixture(context)
  const { agent, id } = await member(app, 'alice')
  await write(agent, 'post', '/library/saved', { tracks: [kindOfBlue, { ...playlist, url: 'https://example.com/album' }] }).expect(400)
  await agent.get('/api/v1/library/mine').expect(200, [])
  await api.get('/api/v1/library/shared').expect(200, [])
  db.prepare(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 499)
    INSERT INTO tracks (user_id, platform, external_id, source_url, title)
    SELECT ?, 'youtube', 'test' || i, 'https://example.com', 'Track' FROM n
  `).run(id)
  db.exec(`
    INSERT INTO shared_tracks (track_id, title, artist, album, created_at)
    SELECT id, title, artist, album, 0 FROM tracks
  `)
  const song = { ...kindOfBlue, url: 'https://youtu.be/12s3TIigzeI', title: 'Another track' }
  await write(agent, 'post', '/library/saved', { tracks: [kindOfBlue, song] }).expect(409, { error: { code: 'SHARED_LIMIT' } })
  await agent.get('/api/v1/library/mine').expect(200, [])
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM tracks').get().count, 499)
})

test('saving an album or set keeps one entry with the full collection link in each shelf', async context => {
  const { app, api, db } = fixture(context)
  const { agent } = await member(app, 'alice')
  const youtube = {
    url: 'https://www.youtube.com/playlist?list=OLAK5uy_nr2N3I05eU3p4CnNW-VbD5t2l9Pyo5Uak',
    title: 'PRANKSTAR', artist: 'CODE KUNST',
    artworkUrl: 'https://i.ytimg.com/vi/WoGyMyEQ4hI/hqdefault.jpg',
  }
  const soundcloud = {
    url: 'https://soundcloud.com/danielcaesar/sets/daniel-caesar-praise-break',
    title: 'Praise Break', artist: 'Daniel Caesar',
    artworkUrl: 'https://i1.sndcdn.com/artworks-000091309394-ni27z1-t500x500.jpg',
  }
  await write(agent, 'post', '/library/saved', { tracks: [youtube] }).expect(200, { count: 1 })
  await write(agent, 'post', '/library/saved', { tracks: [soundcloud] }).expect(200, { count: 1 })
  await write(agent, 'post', '/library/saved', { tracks: [youtube] }).expect(200, { count: 1 })
  const urls = [soundcloud.url, youtube.url]
  const personal = await agent.get('/api/v1/library/mine').expect(200)
  const shared = await api.get('/api/v1/library/shared').expect(200)
  assert.deepEqual(personal.body.map(item => item.sourceUrl), urls)
  assert.deepEqual(shared.body.map(item => item.sourceUrl), urls)
  const artwork = [soundcloud.artworkUrl, youtube.artworkUrl]
  assert.deepEqual(personal.body.map(item => item.artworkUrl), artwork)
  assert.deepEqual(shared.body.map(item => item.artworkUrl), artwork)
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM tracks').get().count, 2)
  const match = await api.get('/api/v1/library/shared').query({ q: 'Praise Break' }).expect(200)
  assert.deepEqual(match.body.map(item => item.sourceUrl), [soundcloud.url])
})

test('legacy covers are filled from the provider and kept with the saved metadata', async context => {
  const { app, api, db } = fixture(context)
  const { agent } = await member(app, 'legacy_listener')
  const { artworkUrl, ...album } = playlist
  await write(agent, 'post', '/library/saved', { tracks: [{ ...album, artworkUrl: 'https://example.com/cover.jpg' }] }).expect(200)
  assert.equal(db.prepare('SELECT artwork_url FROM tracks').get().artwork_url, null)
  const lookup = context.mock.method(globalThis, 'fetch', async input => {
    const endpoint = new URL(input)
    assert.equal(endpoint.origin, 'https://soundcloud.com')
    assert.equal(endpoint.searchParams.get('url'), 'https://soundcloud.com/forss/sets/soulhack')
    return Response.json({ thumbnail_url: artworkUrl })
  })

  const { body: shared } = await api.get('/api/v1/library/shared').expect(200)
  assert.equal(shared[0].artworkUrl, artworkUrl)
  assert.equal('trackId' in shared[0], false)
  assert.equal(db.prepare('SELECT artwork_url FROM tracks').get().artwork_url, artworkUrl)
  const { body: personal } = await agent.get('/api/v1/library/mine').expect(200)
  assert.equal(personal[0].artworkUrl, artworkUrl)
  assert.equal(lookup.mock.callCount(), 1)
})

test('YouTube album artists are restored in both shelves and become searchable', async context => {
  const { app, api, db } = fixture(context)
  const { agent } = await member(app, 'album_listener')
  const url = 'https://www.youtube.com/playlist?list=OLAK5uy_n-XFYK4tS3_1JWETImr_Y5nmu0IGkQaxI'
  const artworkUrl = 'https://i.ytimg.com/vi/rPzd-VRCHBY/hqdefault.jpg'
  const title = '김현철 Vol.1 (오랜만에/동네)'
  const song = { ...kindOfBlue, title: '가로수 그늘아래 서면', artist: 'Lee Moon Sae' }
  await write(agent, 'post', '/library/saved', { tracks: [{ url, title, artworkUrl }, song] }).expect(200)
  db.exec("UPDATE tracks SET artist = 'Lee Moon Sae - Topic' WHERE title = '가로수 그늘아래 서면'")
  db.exec("UPDATE shared_tracks SET artist = 'Lee Moon Sae - Topic' WHERE title = '가로수 그늘아래 서면'")

  const urls = []
  context.mock.method(globalThis, 'fetch', async input => {
    const lookup = new URL(input).searchParams.get('url')
    urls.push(lookup)
    return Response.json(lookup === url ? { thumbnail_url: artworkUrl } : { author_name: 'Kim Hyun Chul - Topic' })
  })

  const { body: shelf } = await api.get('/api/v1/library/shared').expect(200)
  assert.deepEqual(shelf.map(item => item.artist), ['Lee Moon Sae', 'Kim Hyun Chul'])
  await api.get('/api/v1/library/shared').query({ q: 'Kim Hyun Chul' }).expect(200, [shelf[1]])
  const { body: personal } = await agent.get('/api/v1/library/mine').query({ q: 'Kim Hyun Chul' }).expect(200)
  assert.equal(personal[0].artist, 'Kim Hyun Chul')
  assert.deepEqual(urls, [url, 'https://www.youtube.com/watch?v=rPzd-VRCHBY'])
})
