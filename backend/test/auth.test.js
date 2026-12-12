import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { bootstrapAdmin } from '../src/auth.js'
import { hashPassword } from '../src/passwords.js'
import { fixture, member, origin, password, write } from './fixtures/api.js'

const credentials = { username: 'listener', password }
const registration = { ...credentials, nickname: 'Listener' }

test('registration rejects privilege fields and cross-origin writes', async context => {
  const { api } = fixture(context)
  await api.post('/api/v1/auth/register').send(registration).expect(403)
  await api.post('/api/v1/auth/register').set('Origin', 'https://other.example').send(registration).expect(403)
  await write(api, 'post', '/auth/register', { ...registration, role: 'admin' }).expect(400)
  await write(api, 'post', '/auth/register', { ...registration, status: 'suspended' }).expect(400)
  await write(api, 'post', '/auth/register', { ...registration, username: 'Admin' }).expect(409)
  const { body } = await write(api, 'post', '/auth/register', registration).expect(201)
  assert.deepEqual(Object.keys(body).sort(), ['id', 'nickname', 'role', 'username'])
  assert.equal(body.role, 'user')
  await write(api, 'post', '/auth/register', { ...registration, username: 'LISTENER' }).expect(409)
})

test('login rotates the token, logout revokes it, and expired sessions are refused', async context => {
  const { db, api } = fixture(context)
  await write(api, 'post', '/auth/register', registration).expect(201)
  await write(api, 'post', '/auth/login', { ...credentials, password: 'incorrect password' }).expect(401)

  const first = await write(api, 'post', '/auth/login', credentials).expect(200)
  assert.match(first.headers['set-cookie'][0], /HttpOnly; SameSite=Strict/)
  const firstCookie = first.headers['set-cookie'][0].split(';')[0]
  assert.doesNotMatch(first.headers['set-cookie'][0], /; Secure/)
  assert.notEqual(db.prepare('SELECT id FROM sessions').get().id, firstCookie.split('=')[1])
  await api.get('/api/v1/auth/me').set('Cookie', firstCookie).expect(200, first.body)
  const second = await api.post('/api/v1/auth/login').set('Origin', origin).set('Cookie', firstCookie)
    .send(credentials).expect(200)
  const secondCookie = second.headers['set-cookie'][0].split(';')[0]
  assert.notEqual(firstCookie, secondCookie)
  await api.get('/api/v1/auth/me').set('Cookie', firstCookie).expect(401)
  await api.post('/api/v1/auth/logout').set('Origin', origin).set('Cookie', secondCookie).expect(204)
  await api.get('/api/v1/auth/me').set('Cookie', secondCookie).expect(401)

  const third = await write(api, 'post', '/auth/login', credentials).expect(200)
  db.exec('UPDATE sessions SET expires_at = 0')
  await api.get('/api/v1/auth/me').set('Cookie', third.headers['set-cookie'][0].split(';')[0]).expect(401)
})

test('registration accepts 8–16 characters and existing longer passwords still work for login', async context => {
  const { db, api } = fixture(context)
  for (const [length, status] of [[7, 400], [8, 201], [16, 201], [17, 400]]) {
    const entry = { username: `listener-${length}`, password: 'x'.repeat(length) }
    await write(api, 'post', '/auth/register', { ...entry, nickname: 'Listener' }).expect(status)
    if (status === 201) await write(api, 'post', '/auth/login', entry).expect(200)
  }

  const legacy = { username: 'legacy', password: 'longer existing password' }
  db.prepare('INSERT INTO users (username, password_hash, nickname, created_at) VALUES (?, ?, ?, ?)')
    .run(legacy.username, await hashPassword(legacy.password), 'Legacy', Date.now())
  await write(api, 'post', '/auth/login', legacy).expect(200)
})

test('production requires an HTTPS origin and issues a Secure session cookie', async context => {
  const { db } = fixture(context)
  assert.throws(() => createApp(db, { secure: true }), /HTTPS APP_ORIGIN/)
  const httpsOrigin = 'https://vinyl.example'
  const api = request(createApp(db, { secure: true, origin: httpsOrigin }))
  await api.post('/api/v1/auth/register').set('Origin', httpsOrigin).send(registration).expect(201)
  const login = await api.post('/api/v1/auth/login').set('Origin', httpsOrigin).send(credentials).expect(200)
  assert.match(login.headers['set-cookie'][0], /HttpOnly; Secure; SameSite=Strict/)
})

test('credential endpoint rate limits repeated attempts and JSON size is bounded', async context => {
  const { api } = fixture(context)
  await write(api, 'post', '/auth/login', { username: 'x'.repeat(20_000) }).expect(413)
  for (let i = 0; i < 10; i += 1) await write(api, 'post', '/auth/login', {}).expect(400)
  const blocked = await write(api, 'post', '/auth/login', credentials).expect(429)
  assert.ok(Number(blocked.headers['retry-after']) > 0)
})

test('administrator bootstrap is idempotent and refuses promotion of an existing member', async context => {
  const { db, app } = fixture(context)
  await member(app, 'listener')
  await assert.rejects(bootstrapAdmin(db, 'listener', password), /conflicts/)
  await assert.rejects(bootstrapAdmin(db, 'admin', 'shortpass'))
  const adminPassword = 'local administrator password'
  await bootstrapAdmin(db, 'admin', adminPassword)
  await bootstrapAdmin(db, 'admin', 'different bootstrap password')
  const agent = request.agent(app)
  const login = await write(agent, 'post', '/auth/login', { username: 'admin', password: adminPassword }).expect(200)
  assert.equal(login.body.role, 'admin')
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM users WHERE username = 'admin'").get().count, 1)
})

test('administrators can suspend only members and suspension invalidates existing sessions', async context => {
  const { app, db, api } = fixture(context)
  await bootstrapAdmin(db, 'admin', password)
  const { agent: listener, id } = await member(app, 'listener')
  await api.get('/api/v1/admin/stats').expect(401)
  await listener.get('/api/v1/admin/stats').expect(403)
  const admin = request.agent(app)
  const { body } = await write(admin, 'post', '/auth/login', { username: 'admin', password }).expect(200)
  await admin.get('/api/v1/admin/stats').expect(200, { users: 1, playlists: 0, tracks: 0, favorites: 0 })
  const users = await admin.get('/api/v1/admin/users').expect(200)
  assert.deepEqual(users.body.map(user => user.username), ['listener'])
  await write(admin, 'patch', `/admin/users/${body.id}/status`, { status: 'suspended' }).expect(403)
  await write(admin, 'patch', `/admin/users/${id}/status`, { status: 'suspended' }).expect(200)
  await listener.get('/api/v1/auth/me').expect(401)
  await write(listener, 'post', '/auth/login', credentials).expect(401)
  await write(admin, 'patch', `/admin/users/${id}/status`, { status: 'active' }).expect(200)
  await listener.get('/api/v1/auth/me').expect(401)
  await write(listener, 'post', '/auth/login', credentials).expect(200)
})
