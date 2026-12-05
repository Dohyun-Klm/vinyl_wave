import { getMediaSource } from '../../../shared/mediaUrls.js'

async function metadata(url, signal) {
  try {
    const query = new URLSearchParams({ url, format: 'json' })
    const response = await fetch(`https://www.youtube.com/oembed?${query}`, { signal })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

function text(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}

export async function youtubePlaylistTracks(ids, playlistUrl, signal) {
  const uniqueIds = [...new Set(ids.filter(id => typeof id === 'string' && /^[\w-]{11}$/.test(id)))]
  const tracks = uniqueIds.map((id, index) => ({
    ...getMediaSource(`https://www.youtube.com/watch?v=${id}`),
    title: `YouTube 수록곡 ${index + 1}`,
    linkOnly: true,
  }))
  if (!tracks.length) return tracks

  // shortcut: slow or unavailable oEmbed titles fall back to track numbers, revisit if large lists commonly time out
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(6500)])
  const albumRequest = metadata(playlistUrl, deadline)
  let next = 0
  async function readTracks() {
    while (!deadline.aborted && next < tracks.length) {
      const track = tracks[next++]
      const info = await metadata(track.sourceUrl, deadline)
      const title = text(info?.title, 150)
      if (title) {
        track.title = title
        track.linkOnly = false
      }
      track.artist = text(info?.author_name, 120)
      const thumbnail = info?.thumbnail_url
      if (typeof thumbnail === 'string' && thumbnail.startsWith('https://i.ytimg.com/')) track.artworkUrl = thumbnail
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, tracks.length) }, readTracks))
  const album = text((await albumRequest)?.title, 120)
  return album ? tracks.map(track => ({ ...track, album })) : tracks
}
