import { createHash, randomBytes } from 'node:crypto'
import { Router } from 'express'
import { administratorPasswordLength, registrationPasswordLength } from '../../shared/registration.js'
import { transaction } from './database.js'
import { ApiError, fields, requiredText } from './inputs.js'
import { hashPassword, matchesPassword } from './passwords.js'

const cookieName = 'vw_session'
const sessionLifetime = 7 * 24 * 60 * 60 * 1000
const usernamePattern = /^[a-z0-9_-]{3,32}$/

function validatePassword(password, { min = registrationPasswordLength.min, max = administratorPasswordLength.max } = {}) {
  if (typeof password !== 'string' || password.length < min || password.length > max || !password.trim()) {
    throw new ApiError(400, 'INVALID_INPUT')
  }
  return password
}

function credentials(body, limits) {
  const username = requiredText(body.username, 32).toLowerCase()
  if (!usernamePattern.test(username)) throw new ApiError(400, 'INVALID_INPUT')
  return { username, password: validatePassword(body.password, limits) }
}

export async function bootstrapAdmin(db, username, password) {
  if (!username && !password) return
  if (!username || !password) throw new Error('Set both ADMIN_USERNAME and ADMIN_PASSWORD')
  const identity = credentials({ username, password }, administratorPasswordLength)
  const lookup = db.prepare('SELECT role FROM users WHERE username = ?')
  const existing = lookup.get(identity.username)
  if (!existing) {
    const hash = await hashPassword(identity.password)
    db.prepare(`
      INSERT INTO users (username, password_hash, nickname, role, created_at)
      VALUES (?, ?, ?, 'admin', ?)
      ON CONFLICT (username) DO NOTHING
    `).run(identity.username, hash, identity.username, Date.now())
  }
  if (lookup.get(identity.username).role !== 'admin') {
    throw new Error('Administrator bootstrap username conflicts with an existing member')
  }
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex')
}

function sessionId(request) {
  const token = /(?:^|;\s*)vw_session=([\w-]{43})(?:;|$)/.exec(request.get('Cookie') ?? '')?.[1]
  return token ? tokenHash(token) : null
}

function limitCredentials() {
  const windowMs = 15 * 60 * 1000
  const maxTrackedKeys = 4096
  const loginIps = new Map()
  const accountIps = new Map()
  const loginUsers = new Map()
  let resetAt = 0
  let inProgress = 0

  function reject(response, retryMs) {
    response.set('Retry-After', String(Math.ceil(retryMs / 1000)))
    throw new ApiError(429, 'RATE_LIMITED')
  }

  return (handler, { login = false } = {}) => async (request, response) => {
    const now = Date.now()
    if (now >= resetAt) {
      loginIps.clear()
      accountIps.clear()
      loginUsers.clear()
      resetAt = now + windowMs
    }

    if (inProgress >= 8) reject(response, 2000)

    const counts = login ? loginIps : accountIps
    const ipLimit = login ? 100 : 10
    const attempts = counts.get(request.ip) ?? 0
    if (attempts >= ipLimit || (!counts.has(request.ip) && counts.size >= maxTrackedKeys)) {
      reject(response, resetAt - now)
    }
    counts.set(request.ip, attempts + 1)
    inProgress += 1
    try {
      if (!login) {
        await handler(request, response)
        return
      }

      const identity = credentials(fields(request.body, ['username', 'password']))
      const { username } = identity
      const accountAttempts = loginUsers.get(username)
      if (accountAttempts?.count >= 20 || (!accountAttempts && loginUsers.size >= maxTrackedKeys)) {
        reject(response, resetAt - now)
      }

      // Reserve the attempt before the async password check so concurrent requests count.
      const entry = accountAttempts ?? { count: 0 }
      entry.count += 1
      loginUsers.set(username, entry)
      await handler(request, response, identity)
      if (loginUsers.get(username) === entry) loginUsers.delete(username)
    } finally {
      inProgress -= 1
    }
  }
}

export function authentication(db, { secure, adminUsername }) {
  const cookieOptions = { httpOnly: true, secure, sameSite: 'strict', path: '/api' }
  const router = Router()
  const limit = limitCredentials()

  function authenticate(request, response, next) {
    const id = sessionId(request)
    const user = id && db.prepare(`
      SELECT u.id, u.username, u.nickname, u.role
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > ? AND u.status = 'active'
    `).get(id, Date.now())
    if (!user) throw new ApiError(401, 'UNAUTHENTICATED')
    response.locals.user = user
    next()
  }

  async function verifyPassword(userId, password) {
    const saved = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId)
    if (!await matchesPassword(validatePassword(password), saved?.password_hash)) {
      throw new ApiError(400, 'INCORRECT_PASSWORD')
    }
    return saved.password_hash
  }

  function changeVerifiedAccount(request, userId, passwordHash, operation) {
    transaction(db, () => {
      const active = db.prepare(`
        SELECT 1 FROM users u JOIN sessions s ON s.user_id = u.id
        WHERE u.id = ? AND u.password_hash = ? AND u.status = 'active' AND s.id = ? AND s.expires_at > ?
      `).get(userId, passwordHash, sessionId(request), Date.now())
      if (!active) throw new ApiError(401, 'UNAUTHENTICATED')
      operation()
    })
  }

  router.post('/register', limit(async (request, response) => {
    const body = fields(request.body, ['username', 'password', 'nickname'])
    const { username, password } = credentials(body, registrationPasswordLength)
    const nickname = requiredText(body.nickname, 40)
    if (username === 'admin' || username === adminUsername) throw new ApiError(409, 'USERNAME_UNAVAILABLE')
    const hash = await hashPassword(password)
    const user = db.prepare(`
      INSERT INTO users (username, password_hash, nickname, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (username) DO NOTHING
      RETURNING id, username, nickname, role
    `).get(username, hash, nickname, Date.now())
    if (!user) throw new ApiError(409, 'USERNAME_UNAVAILABLE')
    response.status(201).json(user)
  }))

  router.post('/login', limit(async (request, response, { username, password }) => {
    const saved = db.prepare('SELECT id, password_hash FROM users WHERE username = ?').get(username)
    if (!await matchesPassword(password, saved?.password_hash)) throw new ApiError(401, 'INVALID_CREDENTIALS')
    const now = Date.now()
    const token = randomBytes(32).toString('base64url')
    const user = transaction(db, () => {
      const active = db.prepare(`
        SELECT id, username, nickname, role FROM users WHERE id = ? AND password_hash = ? AND status = 'active'
      `).get(saved.id, saved.password_hash)
      if (!active) throw new ApiError(401, 'INVALID_CREDENTIALS')
      db.prepare('DELETE FROM sessions WHERE id = ? OR expires_at <= ?').run(sessionId(request), now)
      db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(tokenHash(token), active.id, now, now + sessionLifetime)
      return active
    })
    response.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionLifetime }).json(user)
  }, { login: true }))

  router.post('/logout', (request, response) => {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId(request))
    response.clearCookie(cookieName, cookieOptions).status(204).end()
  })

  router.get('/me', authenticate, (_request, response) => {
    response.json(response.locals.user)
  })

  router.patch('/password', authenticate, limit(async (request, response) => {
    const { id, role } = response.locals.user
    const { currentPassword, newPassword } = fields(request.body, ['currentPassword', 'newPassword'])
    const next = validatePassword(newPassword, role === 'admin' ? administratorPasswordLength : registrationPasswordLength)
    const previousHash = await verifyPassword(id, currentPassword)
    const nextHash = await hashPassword(next)
    changeVerifiedAccount(request, id, previousHash, () => {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, id)
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
    })
    response.clearCookie(cookieName, cookieOptions).status(204).end()
  }))

  router.delete('/me', authenticate, limit(async (request, response) => {
    const { id, role } = response.locals.user
    if (role !== 'user') throw new ApiError(403, 'FORBIDDEN')
    const { currentPassword } = fields(request.body, ['currentPassword'])
    const passwordHash = await verifyPassword(id, currentPassword)
    changeVerifiedAccount(request, id, passwordHash, () => {
      db.prepare("DELETE FROM users WHERE id = ? AND role = 'user'").run(id)
    })
    response.clearCookie(cookieName, cookieOptions).status(204).end()
  }))

  return { router, authenticate }
}
