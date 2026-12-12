import { Router } from 'express'
import { transaction } from './database.js'
import { ApiError, fields, integer, requiredText } from './inputs.js'
import { pruneUnusedTracks, saveTrack, trackColumns } from './tracks.js'

const maxLists = 50
const maxTracks = 100
const listColumns = 'id, name, created_at AS createdAt, updated_at AS updatedAt'

function appendTracks(db, playlistId, userId, inputs) {
  return transaction(db, () => {
    const now = Date.now()
    const { count, nextPosition } = db.prepare(`
      SELECT COUNT(*) AS count, COALESCE(MAX(position) + 1, 0) AS nextPosition
      FROM playlist_tracks WHERE playlist_id = ?
    `).get(playlistId)
    const find = db.prepare(`
      SELECT id AS itemId, position, added_at AS addedAt FROM playlist_tracks
      WHERE playlist_id = ? AND track_id = ?
    `)
    const insert = db.prepare(`
      INSERT INTO playlist_tracks (playlist_id, user_id, track_id, position, added_at)
      VALUES (?, ?, ?, ?, ?) RETURNING id AS itemId, position, added_at AS addedAt
    `)
    let added = 0
    const items = inputs.map(input => {
      const track = saveTrack(db, userId, input)
      const existing = find.get(playlistId, track.trackId)
      if (existing) return { ...existing, ...track }
      if (count + added >= maxTracks) throw new ApiError(409, 'TRACK_LIMIT')
      const item = insert.get(playlistId, userId, track.trackId, nextPosition + added, now)
      added += 1
      return { ...item, ...track }
    })
    if (added) db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(now, playlistId)
    return { items, added }
  })
}

export function playlistRoutes(db, authenticate, fillMetadata) {
  const router = Router()
  router.use(authenticate)

  router.get('/', (_request, response) => {
    const lists = db.prepare(`
      SELECT ${listColumns} FROM playlists WHERE user_id = ? ORDER BY updated_at DESC, id DESC
    `).all(response.locals.user.id)
    response.json(lists)
  })

  router.post('/', (request, response) => {
    const userId = response.locals.user.id
    const name = requiredText(fields(request.body, ['name']).name, 80)
    const now = Date.now()
    const playlist = transaction(db, () => {
      const { count } = db.prepare('SELECT COUNT(*) AS count FROM playlists WHERE user_id = ?').get(userId)
      if (count >= maxLists) throw new ApiError(409, 'PLAYLIST_LIMIT')
      return db.prepare(`
        INSERT INTO playlists (user_id, name, created_at, updated_at)
        VALUES (?, ?, ?, ?) RETURNING ${listColumns}
      `).get(userId, name, now, now)
    })
    response.status(201).json(playlist)
  })

  router.param('id', (_request, response, next, value) => {
    const id = integer(value)
    const playlist = db.prepare(`
      SELECT ${listColumns} FROM playlists WHERE id = ? AND user_id = ?
    `).get(id, response.locals.user.id)
    if (!playlist) throw new ApiError(404, 'NOT_FOUND')
    response.locals.playlist = playlist
    next()
  })

  router.get('/:id', async (_request, response) => {
    const playlist = response.locals.playlist
    const tracks = db.prepare(`
      SELECT p.id AS itemId, p.position, p.added_at AS addedAt, ${trackColumns}
      FROM playlist_tracks p JOIN tracks t ON t.id = p.track_id
      WHERE p.playlist_id = ? ORDER BY p.position
    `).all(playlist.id)
    await fillMetadata(tracks)
    response.json({ ...playlist, tracks })
  })

  router.patch('/:id', (request, response) => {
    const name = requiredText(fields(request.body, ['name']).name, 80)
    const updated = db.prepare(`
      UPDATE playlists SET name = ?, updated_at = ? WHERE id = ? RETURNING ${listColumns}
    `).get(name, Date.now(), response.locals.playlist.id)
    response.json(updated)
  })

  router.delete('/:id', (_request, response) => {
    transaction(db, () => {
      db.prepare('DELETE FROM playlists WHERE id = ?').run(response.locals.playlist.id)
      pruneUnusedTracks(db, response.locals.user.id)
    })
    response.status(204).end()
  })

  router.post('/:id/tracks', (request, response) => {
    const { playlist, user } = response.locals
    const { items, added } = appendTracks(db, playlist.id, user.id, [request.body])
    response.status(added ? 201 : 200).json(items[0])
  })

  router.post('/:id/tracks/batch', (request, response) => {
    const { playlist, user } = response.locals
    const { tracks } = fields(request.body, ['tracks'])
    if (!Array.isArray(tracks) || tracks.length === 0) throw new ApiError(400, 'INVALID_INPUT')
    if (tracks.length > maxTracks) throw new ApiError(409, 'TRACK_LIMIT')
    const { added } = appendTracks(db, playlist.id, user.id, tracks)
    response.status(added ? 201 : 200).json({ added })
  })

  router.delete('/:id/tracks/:itemId', (request, response) => {
    const id = integer(request.params.itemId)
    const { playlist, user } = response.locals
    transaction(db, () => {
      const result = db.prepare('DELETE FROM playlist_tracks WHERE playlist_id = ? AND id = ?').run(playlist.id, id)
      if (!result.changes) throw new ApiError(404, 'NOT_FOUND')
      db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(Date.now(), playlist.id)
      pruneUnusedTracks(db, user.id)
    })
    response.status(204).end()
  })

  router.patch('/:id/order', (request, response) => {
    const { itemIds } = fields(request.body, ['itemIds'])
    if (!Array.isArray(itemIds) || itemIds.length > maxTracks) throw new ApiError(400, 'INVALID_ORDER')
    const ids = new Set(itemIds.map(id => integer(id)))
    const { id } = response.locals.playlist
    transaction(db, () => {
      const items = db.prepare('SELECT id, position FROM playlist_tracks WHERE playlist_id = ?').all(id)
      if (ids.size !== itemIds.length || items.length !== ids.size || items.some(item => !ids.has(item.id))) {
        throw new ApiError(400, 'INVALID_ORDER')
      }
      if (items.length === 0) return
      // Move old positions out of the way before assigning the new order.
      const offset = Math.max(...items.map(item => item.position)) + 1
      db.prepare('UPDATE playlist_tracks SET position = position + ? WHERE playlist_id = ?').run(offset, id)
      const assign = db.prepare('UPDATE playlist_tracks SET position = ? WHERE playlist_id = ? AND id = ?')
      Array.from(ids).forEach((itemId, position) => assign.run(position, id, itemId))
      db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(Date.now(), id)
    })
    response.status(204).end()
  })

  return router
}
