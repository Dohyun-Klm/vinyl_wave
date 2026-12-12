import express from 'express'
import { adminRoutes } from './admin.js'
import { authentication } from './auth.js'
import { favoriteRoutes } from './favorites.js'
import { ApiError } from './inputs.js'
import { libraryRoutes } from './library.js'
import { playlistRoutes } from './playlists.js'
import { createTrackMetadataHydrator } from './trackMetadata.js'

const devOrigins = ['http://127.0.0.1:5173', 'http://localhost:5173']

export function createApp(db, { origin, secure = false, adminUsername, trustProxy } = {}) {
  const url = origin ? new URL(origin) : null
  if (url && (url.pathname !== '/' || url.search || url.hash || url.username || url.password ||
      !['https:', 'http:'].includes(url.protocol))) throw new Error('APP_ORIGIN must be a bare HTTP or HTTPS origin')
  if (secure && url?.protocol !== 'https:') throw new Error('Production requires an HTTPS APP_ORIGIN')
  const allowedOrigins = url ? [url.origin] : devOrigins

  const app = express()
  app.disable('x-powered-by')
  if (trustProxy) app.set('trust proxy', trustProxy === '2' ? 2 : trustProxy)

  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store').json({ status: 'ok' })
  })

  app.use('/api/v1', (request, response, next) => {
    response.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !allowedOrigins.includes(request.get('Origin'))) {
      throw new ApiError(403, 'ORIGIN_FORBIDDEN')
    }
    next()
  })
  app.post('/api/v1/playlists/:id/tracks/batch', express.json({ limit: '256kb' }))
  app.post('/api/v1/library/saved', express.json({ limit: '1mb' }))
  app.use('/api/v1', express.json({ limit: '16kb' }))

  const { router, authenticate } = authentication(db, { secure, adminUsername })
  const fillMetadata = createTrackMetadataHydrator(db)
  app.use('/api/v1/auth', router)
  app.use('/api/v1/admin', adminRoutes(db, authenticate))
  app.use('/api/v1/playlists', playlistRoutes(db, authenticate, fillMetadata))
  app.use('/api/v1/favorites', favoriteRoutes(db, authenticate))
  app.use('/api/v1/library', libraryRoutes(db, authenticate, fillMetadata))

  app.use((_request, _response, _next) => {
    throw new ApiError(404, 'NOT_FOUND')
  })

  app.use((error, _request, response, _next) => {
    if (error instanceof ApiError) return response.status(error.status).json({ error: { code: error.code } })
    if (error.type === 'entity.parse.failed') return response.status(400).json({ error: { code: 'INVALID_JSON' } })
    if (error.type === 'entity.too.large') return response.status(413).json({ error: { code: 'BODY_TOO_LARGE' } })
    console.error('Unhandled API error')
    response.status(500).json({ error: { code: 'INTERNAL_ERROR' } })
  })

  return app
}
