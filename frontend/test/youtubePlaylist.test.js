import assert from 'node:assert/strict'
import { test } from 'node:test'
import { youtubePlaylistTracks } from '../src/services/youtubePlaylist.js'

test('builds individual tracks in playlist order and keeps playable links when metadata is missing', async context => {
  const playlistUrl = 'https://www.youtube.com/playlist?list=PL1234567890'
  context.mock.method(globalThis, 'fetch', async input => {
    const endpoint = new URL(input)
    assert.equal(endpoint.origin, 'https://www.youtube.com')
    const url = endpoint.searchParams.get('url')
    if (url === playlistUrl) return Response.json({ title: 'Prankstar' })
    if (url.endsWith('WoGyMyEQ4hI')) return Response.json({ title: 'Pls', author_name: 'CODE KUNST - Topic' })
    return new Response(null, { status: 404 })
  })
  const ids = ['WoGyMyEQ4hI', null, 'WoGyMyEQ4hI', '12s3TIigzeI']
  const tracks = await youtubePlaylistTracks(ids, playlistUrl, new AbortController().signal)
  assert.deepEqual(tracks.map(track => [track.kind, track.title, track.album, track.linkOnly]), [
    ['track', 'Pls', 'Prankstar', false],
    ['track', 'YouTube 수록곡 2', 'Prankstar', true],
  ])
  assert.equal(tracks[1].sourceUrl, 'https://www.youtube.com/watch?v=12s3TIigzeI')
})
