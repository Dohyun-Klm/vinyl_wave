import { getMediaSource } from '../../../shared/mediaUrls.js'
import { providerArtwork, readMediaMetadata, youtubeArtist, youtubeTrackArtwork } from '../../../shared/mediaMetadata.js'
import { metadataText } from './mediaMetadata.js'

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
  const albumRequest = readMediaMetadata('youtube', playlistUrl, deadline)
  let next = 0
  async function readTracks() {
    while (!deadline.aborted && next < tracks.length) {
      const track = tracks[next++]
      const info = await readMediaMetadata('youtube', track.sourceUrl, deadline)
      const title = metadataText(info?.title, 150)
      if (title) {
        track.title = title
        track.linkOnly = false
      }
      track.artist = youtubeArtist(info?.author_name)
      track.artworkUrl = providerArtwork('youtube', info?.thumbnail_url) ?? youtubeTrackArtwork(track)
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, tracks.length) }, readTracks))
  const album = metadataText((await albumRequest)?.title, 120)
  return album ? tracks.map(track => ({ ...track, album })) : tracks
}
