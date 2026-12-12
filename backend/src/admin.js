import { Router } from 'express'
import { transaction } from './database.js'
import { ApiError, fields, integer } from './inputs.js'

export function adminRoutes(db, authenticate) {
  const router = Router()
  router.use(authenticate, (_request, response, next) => {
    if (response.locals.user.role !== 'admin') throw new ApiError(403, 'FORBIDDEN')
    next()
  })

  function requireMember(id) {
    const target = db.prepare('SELECT role FROM users WHERE id = ?').get(id)
    if (!target) throw new ApiError(404, 'NOT_FOUND')
    if (target.role !== 'user') throw new ApiError(403, 'FORBIDDEN')
  }

  router.get('/stats', (_request, response) => {
    const stats = db.prepare(`
      SELECT (SELECT COUNT(*) FROM users WHERE role = 'user') AS users,
             (SELECT COUNT(*) FROM playlists) AS playlists,
             (SELECT COUNT(*) FROM tracks) AS tracks,
             (SELECT COUNT(*) FROM favorites) AS favorites
    `).get()
    response.json(stats)
  })

  router.get('/users', (request, response) => {
    const query = fields(request.query, ['limit', 'offset'])
    const limit = integer(query.limit ?? 25, 1, 100)
    const offset = integer(query.offset ?? 0, 0)
    const users = db.prepare(`
      SELECT id, username, nickname, status, created_at AS createdAt
      FROM users WHERE role = 'user' ORDER BY id LIMIT ? OFFSET ?
    `).all(limit, offset)
    response.json(users)
  })

  router.patch('/users/:id/status', (request, response) => {
    const id = integer(request.params.id)
    const { status } = fields(request.body, ['status'])
    if (status !== 'active' && status !== 'suspended') throw new ApiError(400, 'INVALID_INPUT')
    const user = transaction(db, () => {
      requireMember(id)
      const updated = db.prepare(`
        UPDATE users SET status = ? WHERE id = ?
        RETURNING id, username, nickname, status
      `).get(status, id)
      if (status === 'suspended') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
      return updated
    })
    response.json(user)
  })

  router.delete('/users/:id', (request, response) => {
    const id = integer(request.params.id)
    transaction(db, () => {
      requireMember(id)
      db.prepare('DELETE FROM users WHERE id = ?').run(id)
    })
    response.status(204).end()
  })

  return router
}
