import { isYouTubeAlbum, providerArtwork, readMediaMetadata, youtubeArtist, youtubeMetadataArtist, youtubeTrackArtwork } from '../../shared/mediaMetadata.js'
import { getMediaSource } from '../../shared/mediaUrls.js'
import { transaction } from './database.js'

export function createTrackMetadataHydrator(db) {
  const lookups = new Map()
  const updateTrack = db.prepare(`
    UPDATE tracks SET artwork_url = COALESCE(artwork_url, ?),
      artist = CASE WHEN artist = ? THEN ? ELSE artist END
    WHERE id = ? RETURNING artwork_url AS artworkUrl
  `)
  const updateSharedArtist = db.prepare('UPDATE shared_tracks SET artist = ? WHERE track_id = ? AND artist = ?')

  function lookup(source, signal) {
    const { sourceUrl, platform } = source
    const cached = lookups.get(sourceUrl)
    if (cached?.expiresAt > Date.now()) return cached.result

    const result = readMediaMetadata(platform, sourceUrl, signal).then(async info => ({
      artworkUrl: providerArtwork(platform, info?.thumbnail_url),
      artist: platform === 'youtube' ? await youtubeMetadataArtist(source, info, signal) : '',
    }))
    lookups.delete(sourceUrl)
    if (lookups.size >= 256) lookups.delete(lookups.keys().next().value)
    lookups.set(sourceUrl, { result, expiresAt: Date.now() + 60_000 })
    return result
  }

  return async function fillMetadata(tracks) {
    const missing = tracks.filter(track => !track.artworkUrl ||
      (track.platform === 'youtube' && (!track.artist || youtubeArtist(track.artist) !== track.artist)))
    const deadline = AbortSignal.timeout(2500)
    let index = 0

    async function fillMissing() {
      while (index < missing.length && !deadline.aborted) {
        const track = missing[index++]
        const source = getMediaSource(track.sourceUrl)
        if (!source) continue
        const previousArtist = track.artist
        let artist = source.platform === 'youtube' ? youtubeArtist(previousArtist) : previousArtist
        let artworkUrl = track.artworkUrl ?? youtubeTrackArtwork(source)
        if (!artworkUrl || (source.platform === 'youtube' && !artist && (source.kind === 'track' || isYouTubeAlbum(source)))) {
          const metadata = await lookup(source, deadline)
          artworkUrl ??= metadata.artworkUrl
          artist ||= metadata.artist
        }
        if (artworkUrl === track.artworkUrl && artist === previousArtist) continue

        track.artworkUrl = transaction(db, () => {
          const updated = updateTrack.get(artworkUrl, previousArtist, artist, track.trackId)
          if (artist !== previousArtist) updateSharedArtist.run(artist, track.trackId, previousArtist)
          return updated?.artworkUrl ?? artworkUrl
        })
        track.artist = artist
      }
    }

    await Promise.all(Array.from({ length: Math.min(8, missing.length) }, fillMissing))
  }
}
