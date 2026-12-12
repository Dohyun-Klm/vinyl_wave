import { providerArtwork, readMediaMetadata, youtubeTrackArtwork } from '../../shared/mediaMetadata.js'
import { getMediaSource } from '../../shared/mediaUrls.js'

export function createArtworkHydrator(db) {
  const lookups = new Map()
  const update = db.prepare(`
    UPDATE tracks SET artwork_url = COALESCE(artwork_url, ?)
    WHERE id = ? RETURNING artwork_url AS artworkUrl
  `)

  function lookup(source, signal) {
    const { sourceUrl, platform } = source
    const cached = lookups.get(sourceUrl)
    if (cached?.expiresAt > Date.now()) return cached.result

    const result = readMediaMetadata(platform, sourceUrl, signal)
      .then(info => providerArtwork(platform, info?.thumbnail_url))
    lookups.delete(sourceUrl)
    if (lookups.size >= 256) lookups.delete(lookups.keys().next().value)
    lookups.set(sourceUrl, { result, expiresAt: Date.now() + 60_000 })
    return result
  }

  return async function fillArtwork(tracks) {
    const missing = tracks.filter(track => !track.artworkUrl)
    const deadline = AbortSignal.timeout(2500)
    let index = 0

    async function fillMissing() {
      while (index < missing.length && !deadline.aborted) {
        const track = missing[index++]
        const source = getMediaSource(track.sourceUrl)
        if (!source) continue
        const artwork = youtubeTrackArtwork(source) ?? await lookup(source, deadline)
        if (artwork) track.artworkUrl = update.get(artwork, track.trackId)?.artworkUrl ?? artwork
      }
    }

    await Promise.all(Array.from({ length: Math.min(8, missing.length) }, fillMissing))
  }
}
