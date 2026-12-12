import { Router } from 'express'
import { transaction } from './database.js'
import { ApiError, integer } from './inputs.js'
import { pruneUnusedTracks, saveTrack, trackColumns } from './tracks.js'

const maxFavorites = 500

export function keepSavedTrack(db, userId, trackId) {
  const existing = db.prepare(`
    SELECT created_at AS createdAt FROM favorites WHERE user_id = ? AND track_id = ?
  `).get(userId, trackId)
  if (existing) return { status: 200, ...existing }
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM favorites WHERE user_id = ?').get(userId)
  if (count >= maxFavorites) throw new ApiError(409, 'FAVORITE_LIMIT')
  const createdAt = Date.now()
  db.prepare('INSERT INTO favorites (user_id, track_id, created_at) VALUES (?, ?, ?)').run(userId, trackId, createdAt)
  return { status: 201, createdAt }
}

export function favoriteRoutes(db, authenticate) {
  const router = Router()
  router.use(authenticate)

  router.get('/', (_request, response) => {
    const favorites = db.prepare(`
      SELECT ${trackColumns}, f.created_at AS createdAt FROM favorites f
      JOIN tracks t ON t.id = f.track_id WHERE f.user_id = ?
      ORDER BY f.created_at DESC, t.id DESC
    `).all(response.locals.user.id)
    response.json(favorites)
  })

  router.post('/', (request, response) => {
    const userId = response.locals.user.id
    const result = transaction(db, () => {
      const track = saveTrack(db, userId, request.body)
      const { status, createdAt } = keepSavedTrack(db, userId, track.trackId)
      return { status, data: { ...track, createdAt } }
    })
    response.status(result.status).json(result.data)
  })

  router.delete('/:trackId', (request, response) => {
    const trackId = integer(request.params.trackId)
    const userId = response.locals.user.id
    transaction(db, () => {
      const result = db.prepare('DELETE FROM favorites WHERE user_id = ? AND track_id = ?').run(userId, trackId)
      if (!result.changes) throw new ApiError(404, 'NOT_FOUND')
      pruneUnusedTracks(db, userId)
    })
    response.status(204).end()
  })

  return router
}
