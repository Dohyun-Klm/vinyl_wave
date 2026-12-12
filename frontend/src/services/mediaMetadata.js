import { getMediaSource } from '../../../shared/mediaUrls.js'
import { providerArtwork, readMediaMetadata, youtubeMetadataArtist, youtubeTrackArtwork } from '../../../shared/mediaMetadata.js'

export function metadataText(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}

export async function enrichLinkedTrack(track, signal) {
  if (!track.linkOnly) return track
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(4000)])
  const source = getMediaSource(track.sourceUrl) ?? track
  const info = await readMediaMetadata(track.platform, track.sourceUrl, deadline)
  const artist = track.platform === 'youtube'
    ? await youtubeMetadataArtist(source, info, deadline)
    : metadataText(info?.author_name, 120)
  const title = providerTitle(track.platform, info)
  const artworkUrl = providerArtwork(track.platform, info?.thumbnail_url) ?? track.artworkUrl ?? youtubeTrackArtwork(source)
  return {
    ...track,
    title: metadataText(title, 150) || track.title,
    artist: artist || track.artist,
    artworkUrl,
  }
}

function providerTitle(platform, info) {
  const title = typeof info?.title === 'string' ? info.title.trim() : ''
  const author = typeof info?.author_name === 'string' ? info.author_name.trim() : ''
  const credits = ` by ${author}`
  return platform === 'soundcloud' && author && title.endsWith(credits) ? title.slice(0, -credits.length) : title
}

export async function soundCloudPlaylistTracks(sounds, playlistUrl, signal) {
  if (!Array.isArray(sounds) || !sounds.length) return []
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(4000)])
  const info = await readMediaMetadata('soundcloud', playlistUrl, deadline)
  const album = metadataText(providerTitle('soundcloud', info), 120) || metadataText(playlistUrl.split('/').at(-1).replaceAll('-', ' '), 120)
  const tracks = new Map()
  for (const sound of sounds) {
    const source = getMediaSource(sound?.permalink_url)
    if (source?.platform !== 'soundcloud' || source.kind !== 'track' || tracks.has(source.externalId)) continue
    tracks.set(source.externalId, {
      ...source,
      title: metadataText(sound.title, 150) || `SoundCloud 수록곡 ${tracks.size + 1}`,
      artist: metadataText(sound.user?.username, 120),
      artworkUrl: providerArtwork('soundcloud', sound.artwork_url),
      album,
    })
  }
  return [...tracks.values()]
}
