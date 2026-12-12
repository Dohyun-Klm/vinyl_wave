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

test('account changes share a 1500-request limit independent of login', async context => {
  const { api } = fixture(context)
  await write(api, 'post', '/auth/register', registration).expect(201)
  const login = await write(api, 'post', '/auth/login', credentials).expect(200)
  const cookie = login.headers['set-cookie'][0].split(';')[0]
  await write(api, 'post', '/auth/login', { username: 'x'.repeat(20_000) }).expect(413)
  for (let i = 1; i < 1500; i += 1) await write(api, 'post', '/auth/register', {}).expect(400)
  const blocked = await write(api, 'post', '/auth/register', {}).expect(429)
  assert.ok(Number(blocked.headers['retry-after']) > 0)
  await write(api, 'patch', '/auth/password', {}).set('Cookie', cookie).expect(429)
  await write(api, 'delete', '/auth/me', {}).set('Cookie', cookie).expect(429)
  await api.get('/api/v1/auth/me').set('Cookie', cookie).expect(200)
  await write(api, 'post', '/auth/login', credentials).expect(200)
})

test('the OCI proxy path rate limits clients independently', async context => {
  const { api } = fixture(context, { trustProxy: '2' })
  await write(api, 'post', '/auth/register', registration).expect(201)
  const attempt = (address, body = {}) => api.post('/api/v1/auth/login').set('Origin', origin)
    .set('X-Forwarded-For', `${address}, 172.20.0.1`).send(body)

  for (let i = 1; i < 1500; i += 1) await attempt('192.0.2.1').expect(400)
  await attempt('192.0.2.1', credentials).expect(200)
  await attempt('192.0.2.1').expect(429)
  await attempt('192.0.2.2', credentials).expect(200)
})

test('direct requests ignore forwarded addresses when proxy trust is unset', async context => {
  const { api } = fixture(context)
  const attempt = address => api.post('/api/v1/auth/login').set('Origin', origin)
    .set('X-Forwarded-For', address).send({})

  for (let i = 1; i <= 1500; i += 1) await attempt(`2001:db8::${i.toString(16)}`).expect(400)
  await attempt('2001:db8::ffff').expect(429)
})

test('failed logins are limited per username across IPs and a successful login clears earlier failures', async context => {
  const { api } = fixture(context, { trustProxy: '2' })
  const other = { username: 'other-listener', password }
  await write(api, 'post', '/auth/register', registration).expect(201)
  await write(api, 'post', '/auth/register', { ...other, nickname: 'Other listener' }).expect(201)
  const attempt = (ip, body) => api.post('/api/v1/auth/login').set('Origin', origin)
    .set('X-Forwarded-For', `192.0.2.${ip}, 172.20.0.1`).send(body)
  const wrong = { ...credentials, password: 'incorrect password' }

  await attempt(1, wrong).expect(401)
  await attempt(1, credentials).expect(200)
  for (let ip = 1; ip <= 20; ip += 1) await attempt(ip, wrong).expect(401)
  await attempt(21, { ...credentials, username: 'LISTENER' }).expect(429)
  await attempt(21, other).expect(200)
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

test('a member can change their password after verification and all old sessions are revoked', async context => {
  const { api, app } = fixture(context)
  const { agent } = await member(app, credentials.username)
  const otherDevice = request.agent(app)
  await write(otherDevice, 'post', '/auth/login', credentials).expect(200)
  const change = { currentPassword: password, newPassword: 'new passphrase' }
  await write(api, 'patch', '/auth/password', change).expect(401)
  await agent.patch('/api/v1/auth/password').set('Origin', 'https://other.example').send(change).expect(403)
  await write(agent, 'patch', '/auth/password', { ...change, currentPassword: 'wrong password' })
    .expect(400, { error: { code: 'INCORRECT_PASSWORD' } })
  await write(agent, 'patch', '/auth/password', { ...change, newPassword: 'x'.repeat(17) }).expect(400)
  await write(agent, 'patch', '/auth/password', change).expect(204)
  await agent.get('/api/v1/auth/me').expect(401)
  await otherDevice.get('/api/v1/auth/me').expect(401)
  await write(agent, 'post', '/auth/login', credentials).expect(401)
  await write(agent, 'post', '/auth/login', { ...credentials, password: change.newPassword }).expect(200)
})

test('administrators can change their password and cannot withdraw their account', async context => {
  const { app, db } = fixture(context)
  await bootstrapAdmin(db, 'admin', password)
  const admin = request.agent(app)
  await write(admin, 'post', '/auth/login', { username: 'admin', password }).expect(200)
  await write(admin, 'delete', '/auth/me', { currentPassword: password }).expect(403)
  await write(admin, 'patch', '/auth/password', { currentPassword: password, newPassword: 'shortpass' }).expect(400)
  const newPassword = 'new administrator password'
  await write(admin, 'patch', '/auth/password', { currentPassword: password, newPassword }).expect(204)
  await admin.get('/api/v1/admin/stats').expect(401)
  await bootstrapAdmin(db, 'admin', password)
  await write(admin, 'post', '/auth/login', { username: 'admin', password }).expect(401)
  await write(admin, 'post', '/auth/login', { username: 'admin', password: newPassword }).expect(200)
  await admin.get('/api/v1/admin/stats').expect(200)
})

test('admin deletion rejects unprivileged requests and removes the member and their owned data', async context => {
  const { app, api, db } = fixture(context)
  await bootstrapAdmin(db, 'admin', password)
  await bootstrapAdmin(db, 'another-admin', password)
  const admin = request.agent(app)
  const { body: adminUser } = await write(admin, 'post', '/auth/login', { username: 'admin', password }).expect(200)
  const { agent, id } = await member(app, 'to-delete')
  const { agent: survivor } = await member(app, 'keep-member')
  const { body: playlist } = await write(agent, 'post', '/playlists', { name: 'Owned' }).expect(201)
  const { body: track } = await write(agent, 'post', `/playlists/${playlist.id}/tracks`, {
    url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE', title: 'Test record',
  }).expect(201)
  await write(agent, 'post', '/favorites', { trackId: track.trackId }).expect(201)
  await write(agent, 'post', '/library/shared', { trackId: track.trackId }).expect(201)
  const { body: keep } = await write(survivor, 'post', '/playlists', { name: 'Keep' }).expect(201)
  const userPath = `/admin/users/${id}`
  const otherAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get('another-admin')
  await write(api, 'delete', userPath).expect(401)
  await write(survivor, 'delete', userPath).expect(403)
  await admin.delete(`/api/v1${userPath}`).set('Origin', 'https://other.example').expect(403)
  await write(admin, 'delete', `/admin/users/${adminUser.id}`).expect(403)
  await write(admin, 'delete', `/admin/users/${otherAdmin.id}`).expect(403)
  await write(admin, 'delete', userPath).expect(204)
  await write(admin, 'delete', userPath).expect(404)
  await agent.get('/api/v1/auth/me').expect(401)
  await write(agent, 'post', '/auth/login', { username: 'to-delete', password }).expect(401)
  await admin.get('/api/v1/admin/stats').expect(200, { users: 1, playlists: 1, tracks: 0, favorites: 0 })
  await survivor.get('/api/v1/playlists').expect(200, [keep])
  await api.get('/api/v1/library/shared').expect(200, [])
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM playlist_tracks').get().count, 0)
})

test('withdrawal uses the signed-in member rather than a supplied account ID', async context => {
  const { app, api } = fixture(context)
  const { agent } = await member(app, 'leaving')
  const { agent: survivor, id } = await member(app, 'staying')
  await write(api, 'delete', '/auth/me', { currentPassword: password }).expect(401)
  await write(agent, 'delete', '/auth/me', { currentPassword: password, userId: id }).expect(400)
  await write(agent, 'delete', '/auth/me', { currentPassword: 'wrong password' })
    .expect(400, { error: { code: 'INCORRECT_PASSWORD' } })
  await agent.get('/api/v1/auth/me').expect(200)
  await write(agent, 'delete', '/auth/me', { currentPassword: password }).expect(204)
  await agent.get('/api/v1/auth/me').expect(401)
  await write(agent, 'post', '/auth/login', { username: 'leaving', password }).expect(401)
  await survivor.get('/api/v1/auth/me').expect(200)
})
