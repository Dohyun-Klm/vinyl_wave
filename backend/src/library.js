import { Router } from 'express'
import { getMediaSource } from '../../shared/mediaUrls.js'
import { transaction } from './database.js'
import { keepSavedTrack } from './favorites.js'
import { ApiError, fields, integer } from './inputs.js'
import { pruneUnusedTracks, savedByOwner, saveTrack, trackColumns } from './tracks.js'

const maxShared = 500

function publishTrack(db, userId, track) {
  const existing = db.prepare('SELECT id FROM shared_tracks WHERE track_id = ?').get(track.trackId)
  if (existing) return { status: 200, sharedId: existing.id }
  const { count } = db.prepare(`
    SELECT COUNT(*) AS count FROM shared_tracks s JOIN tracks t ON t.id = s.track_id WHERE t.user_id = ?
  `).get(userId)
  if (count >= maxShared) throw new ApiError(409, 'SHARED_LIMIT')
  const created = db.prepare(`
    INSERT INTO shared_tracks (track_id, title, artist, album, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id
  `).get(track.trackId, track.title, track.artist, track.album, Date.now())
  return { status: 201, sharedId: created.id }
}

function searchParameters(request) {
  const query = fields(request.query, ['q', 'limit', 'offset'])
  const q = query.q ?? ''
  if (typeof q !== 'string' || q.length > 120) throw new ApiError(400, 'INVALID_INPUT')
  return [
    q.trim(),
    integer(query.limit ?? 20, 1, 20),
    integer(query.offset ?? 0, 0, 10_000),
  ]
}

// shortcut: substring scans suit the initial catalog; add a search index when profiling shows a bottleneck.
function matchingTracks(alias) {
  return `instr(search_text(${alias}.title || char(10) || ${alias}.artist || char(10) || ${alias}.album), search_text(?)) > 0`
}

const publicColumns = `
  platform, externalId, sourceUrl, title, artist, album
`

export function libraryRoutes(db, authenticate) {
  const router = Router()

  router.get('/mine', authenticate, (request, response) => {
    const tracks = db.prepare(`
      SELECT ${trackColumns}, s.id AS sharedId, f.track_id IS NOT NULL AS saved FROM tracks t
      LEFT JOIN shared_tracks s ON s.track_id = t.id
      LEFT JOIN favorites f ON f.track_id = t.id AND f.user_id = t.user_id
      WHERE t.user_id = ? AND (${savedByOwner}) AND ${matchingTracks('t')}
      ORDER BY t.id DESC LIMIT ? OFFSET ?
    `).all(response.locals.user.id, ...searchParameters(request))
    response.json(tracks)
  })

  router.post('/saved', authenticate, (request, response) => {
    const { tracks } = fields(request.body, ['tracks'])
    if (!Array.isArray(tracks) || tracks.length === 0) throw new ApiError(400, 'INVALID_INPUT')
    if (tracks.length > maxShared) throw new ApiError(409, 'SHARED_LIMIT')
    const userId = response.locals.user.id
    const count = transaction(db, () => {
      const savedIds = new Set()
      for (const input of tracks) {
        const track = saveTrack(db, userId, input)
        if (getMediaSource(track.sourceUrl)?.kind !== 'track') throw new ApiError(400, 'INVALID_MEDIA_URL')
        if (savedIds.has(track.trackId)) continue
        keepSavedTrack(db, userId, track.trackId)
        publishTrack(db, userId, track)
        savedIds.add(track.trackId)
      }
      return savedIds.size
    })
    response.json({ count })
  })

  router.delete('/saved/:trackId', authenticate, (request, response) => {
    const trackId = integer(request.params.trackId)
    const userId = response.locals.user.id
    transaction(db, () => {
      const result = db.prepare('DELETE FROM favorites WHERE user_id = ? AND track_id = ?').run(userId, trackId)
      if (!result.changes) throw new ApiError(404, 'NOT_FOUND')
      db.prepare('DELETE FROM shared_tracks WHERE track_id = ?').run(trackId)
      pruneUnusedTracks(db, userId)
    })
    response.status(204).end()
  })

  router.get('/shared', (request, response) => {
    const tracks = db.prepare(`
      WITH matched AS (
        SELECT s.id, t.platform, t.external_id AS externalId, t.source_url AS sourceUrl,
               s.title, s.artist, s.album,
               ROW_NUMBER() OVER (PARTITION BY t.platform, t.external_id ORDER BY s.id DESC) AS rank
        FROM shared_tracks s JOIN tracks t ON t.id = s.track_id WHERE ${matchingTracks('s')}
      )
      SELECT ${publicColumns} FROM matched WHERE rank = 1 ORDER BY id DESC LIMIT ? OFFSET ?
    `).all(...searchParameters(request))
    response.json(tracks)
  })

  router.get('/shared/mine', authenticate, (request, response) => {
    const tracks = db.prepare(`
      SELECT s.id AS sharedId, t.id AS trackId, t.platform, t.external_id AS externalId,
             t.source_url AS sourceUrl, s.title, s.artist, s.album
      FROM shared_tracks s JOIN tracks t ON t.id = s.track_id
      WHERE t.user_id = ? AND ${matchingTracks('s')}
      ORDER BY s.id DESC LIMIT ? OFFSET ?
    `).all(response.locals.user.id, ...searchParameters(request))
    response.json(tracks)
  })

  router.post('/shared', authenticate, (request, response) => {
    const trackId = integer(fields(request.body, ['trackId']).trackId)
    const userId = response.locals.user.id
    const record = transaction(db, () => {
      const track = db.prepare(`
        SELECT t.id AS trackId, t.title, t.artist, t.album FROM tracks t WHERE t.id = ? AND t.user_id = ?
          AND (${savedByOwner})
      `).get(trackId, userId)
      if (!track) throw new ApiError(404, 'NOT_FOUND')
      return publishTrack(db, userId, track)
    })
    response.status(record.status).json({ sharedId: record.sharedId, trackId })
  })

  router.delete('/shared/:id', authenticate, (request, response) => {
    const sharedId = integer(request.params.id)
    const userId = response.locals.user.id
    transaction(db, () => {
      const result = db.prepare(`
        DELETE FROM shared_tracks WHERE id = ? AND track_id IN (SELECT id FROM tracks WHERE user_id = ?)
      `).run(sharedId, userId)
      if (!result.changes) throw new ApiError(404, 'NOT_FOUND')
      pruneUnusedTracks(db, userId)
    })
    response.status(204).end()
  })

  return router
}
