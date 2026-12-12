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
