import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceSession, apiRequest, sessionExpiredEvent } from '../src/services/api.js'

test('a delayed rejection from a previous login does not expire the current session', async context => {
  const target = new EventTarget()
  let expirations = 0
  target.addEventListener(sessionExpiredEvent, () => { expirations += 1 })
  globalThis.window = target
  context.after(() => { delete globalThis.window })

  let rejectOldRequest
  const denied = () => Response.json({ error: { code: 'UNAUTHENTICATED' } }, { status: 401 })
  const response = new Promise(resolve => { rejectOldRequest = () => resolve(denied()) })
  const fetch = context.mock.method(globalThis, 'fetch', () => response)
  const old = apiRequest('/favorites')
  advanceSession()
  rejectOldRequest()
  await assert.rejects(old, { status: 401, message: 'UNAUTHENTICATED' })
  assert.equal(expirations, 0)

  fetch.mock.mockImplementation(async () => denied())
  await assert.rejects(apiRequest('/playlists'), { status: 401 })
  assert.equal(expirations, 1)
})
