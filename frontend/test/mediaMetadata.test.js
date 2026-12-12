import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enrichLinkedTrack, soundCloudPlaylistTracks } from '../src/services/mediaMetadata.js'

test('SoundCloud sets expand to unique shareable tracks in the original order', async context => {
  context.mock.method(globalThis, 'fetch', async input => {
    assert.equal(new URL(input).origin, 'https://soundcloud.com')
    return Response.json({ title: 'SoundCloud album' })
  })
  const first = { permalink_url: 'https://soundcloud.com/artist/first', title: 'First', user: { username: 'Artist' } }
  const second = { permalink_url: 'https://soundcloud.com/artist/second', title: 'Second' }
  const tracks = await soundCloudPlaylistTracks([
    first, null, { permalink_url: 'https://example.com/private' }, second, first,
  ], 'https://soundcloud.com/artist/sets/album', new AbortController().signal)
  assert.deepEqual(tracks.map(({ title, artist, album, sourceUrl }) => [title, artist, album, sourceUrl]), [
    ['First', 'Artist', 'SoundCloud album', first.permalink_url],
    ['Second', '', 'SoundCloud album', second.permalink_url],
  ])
})

test('a linked song uses provider metadata when available and retains its playable link', async context => {
  const artworkUrl = 'https://i.ytimg.com/vi/12s3TIigzeI/hqdefault.jpg'
  context.mock.method(globalThis, 'fetch', async () => Response.json({ title: 'Track name', author_name: 'Artist - Topic', thumbnail_url: artworkUrl }))
  const track = { platform: 'youtube', linkOnly: true, sourceUrl: 'https://www.youtube.com/watch?v=12s3TIigzeI', title: 'YouTube 영상' }
  assert.deepEqual(await enrichLinkedTrack(track, new AbortController().signal), { ...track, title: 'Track name', artist: 'Artist', artworkUrl })
})

test('a YouTube Music album uses its representative track to fill a missing artist', async context => {
  const sourceUrl = 'https://www.youtube.com/playlist?list=OLAK5uy_nhoT6fJhtkY9B0hIDbykwVB9diLB15S_0'
  const artworkUrl = 'https://i.ytimg.com/vi/BB_VsXyF02I/hqdefault.jpg'
  const requests = []
  context.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input).searchParams.get('url')
    requests.push(url)
    return Response.json(url === sourceUrl
      ? { title: 'Every letter I sent you.', thumbnail_url: artworkUrl }
      : { title: 'Intro', author_name: 'Yerin Baek - Topic' })
  })

  const track = { platform: 'youtube', linkOnly: true, sourceUrl, title: 'YouTube 앨범' }
  assert.deepEqual(await enrichLinkedTrack(track, new AbortController().signal), {
    ...track, title: 'Every letter I sent you.', artist: 'Yerin Baek', artworkUrl,
  })
  assert.deepEqual(requests, [sourceUrl, 'https://www.youtube.com/watch?v=BB_VsXyF02I'])
})

test('a linked SoundCloud collection keeps its original URL and removes the duplicate artist credit', async context => {
  const artworkUrl = 'https://i1.sndcdn.com/artworks-000091309394-ni27z1-t500x500.jpg'
  context.mock.method(globalThis, 'fetch', async input => {
    assert.equal(new URL(input).searchParams.get('url'), sourceUrl)
    return Response.json({ title: 'Praise Break by Daniel Caesar', author_name: 'Daniel Caesar', thumbnail_url: artworkUrl })
  })
  const sourceUrl = 'https://soundcloud.com/danielcaesar/sets/daniel-caesar-praise-break'
  const track = { platform: 'soundcloud', kind: 'playlist', linkOnly: true, sourceUrl, title: 'daniel caesar praise break' }
  const enriched = await enrichLinkedTrack(track, new AbortController().signal)
  assert.deepEqual(enriched, { ...track, title: 'Praise Break', artist: 'Daniel Caesar', artworkUrl })
})
