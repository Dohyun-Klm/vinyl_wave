import { test } from 'node:test'
import request from 'supertest'
import app from '../src/app.js'

test('GET /api/health returns the Express process status', async () => {
  await request(app)
    .get('/api/health')
    .expect('Content-Type', /json/)
    .expect('Cache-Control', 'no-store')
    .expect(200, { status: 'ok' })
})

test('unknown API routes return a JSON error', async () => {
  await request(app)
    .get('/api/unknown')
    .expect(404, { error: { code: 'NOT_FOUND' } })
})
