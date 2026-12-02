import { test } from 'node:test'
import { fixture } from './fixtures/api.js'

test('GET /api/health returns the Express process status', async context => {
  await fixture(context).api
    .get('/api/health')
    .expect('Content-Type', /json/)
    .expect('Cache-Control', 'no-store')
    .expect(200, { status: 'ok' })
})

test('unknown API routes return a JSON error', async context => {
  await fixture(context).api
    .get('/api/unknown')
    .expect(404, { error: { code: 'NOT_FOUND' } })
})
