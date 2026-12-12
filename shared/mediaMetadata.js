export async function readMediaMetadata(platform, url, signal) {
  try {
    const endpoint = platform === 'soundcloud' ? 'https://soundcloud.com/oembed' : 'https://www.youtube.com/oembed'
    const query = new URLSearchParams({ url, format: 'json' })
    const response = await fetch(`${endpoint}?${query}`, { signal, redirect: 'error' })
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

export function providerArtwork(platform, value) {
  if (typeof value !== 'string' || value.length > 2048) return null
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const allowed = platform === 'soundcloud'
    ? /^i\d+\.sndcdn\.com$/.test(url.hostname)
    : platform === 'youtube' && url.hostname === 'i.ytimg.com'
  return allowed ? url.href : null
}

export function youtubeTrackArtwork(source) {
  return source.platform === 'youtube' && source.kind === 'track'
    ? `https://i.ytimg.com/vi/${source.externalId}/hqdefault.jpg`
    : null
}

export function youtubeArtist(value) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+[-–—]\s+Topic$/i, '') : ''
  return /^YouTube(?: Music)?$/i.test(name) ? '' : name.slice(0, 120).trim()
}

export function isYouTubeAlbum(source) {
  return source.platform === 'youtube' && source.kind === 'playlist' && source.externalId.startsWith('OLAK5uy_')
}

export async function youtubeMetadataArtist(source, info, signal) {
  const artist = youtubeArtist(info?.author_name)
  if (artist || !isYouTubeAlbum(source)) return artist

  // YouTube Music albums can omit the artist while using a track thumbnail as cover art.
  const artwork = providerArtwork('youtube', info?.thumbnail_url)
  const representative = artwork && /^\/vi(?:_webp)?\/([\w-]{11})\//.exec(new URL(artwork).pathname)?.[1]
  if (!representative) return ''
  const track = await readMediaMetadata('youtube', `https://www.youtube.com/watch?v=${representative}`, signal)
  return youtubeArtist(track?.author_name)
}
