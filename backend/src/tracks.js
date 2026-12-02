import { getMediaSource } from '../../shared/mediaUrls.js'
import { ApiError, fields, integer, requiredText } from './inputs.js'

export const trackColumns = `
  t.id AS trackId, t.platform, t.external_id AS externalId, t.source_url AS sourceUrl,
  t.title, t.artist, t.album
`

export const savedByOwner = `
  EXISTS (SELECT 1 FROM favorites f WHERE f.user_id = t.user_id AND f.track_id = t.id)
  OR EXISTS (SELECT 1 FROM playlist_tracks pt WHERE pt.user_id = t.user_id AND pt.track_id = t.id)
`

function optionalText(value) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > 120) throw new ApiError(400, 'INVALID_INPUT')
  return value.trim()
}

export function saveTrack(db, userId, input) {
  if (input?.trackId !== undefined) {
    const id = integer(fields(input, ['trackId']).trackId)
    const track = db.prepare(`SELECT ${trackColumns} FROM tracks t WHERE t.id = ? AND t.user_id = ?`).get(id, userId)
    if (!track) throw new ApiError(404, 'NOT_FOUND')
    return track
  }

  const body = fields(input, ['url', 'title', 'artist', 'album'])
  const source = getMediaSource(requiredText(body.url, 2048))
  if (!source) throw new ApiError(400, 'INVALID_MEDIA_URL')
  const title = requiredText(body.title, 150)
  const artist = optionalText(body.artist)
  const album = optionalText(body.album)
  db.prepare(`
    INSERT INTO tracks (user_id, platform, external_id, source_url, title, artist, album)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, platform, external_id) DO NOTHING
  `).run(userId, source.platform, source.externalId, source.sourceUrl, title, artist, album)
  return db.prepare(`
    SELECT ${trackColumns} FROM tracks t WHERE t.user_id = ? AND t.platform = ? AND t.external_id = ?
  `).get(userId, source.platform, source.externalId)
}

export function pruneUnusedTracks(db, userId) {
  db.prepare(`
    DELETE FROM tracks AS t WHERE t.user_id = ?
      AND NOT (${savedByOwner})
      AND NOT EXISTS (SELECT 1 FROM shared_tracks s WHERE s.track_id = t.id)
  `).run(userId)
}
