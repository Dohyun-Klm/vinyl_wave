import request from 'supertest'
import { createApp } from '../../src/app.js'
import { openDatabase } from '../../src/database.js'

export const origin = 'http://localhost:5173'
export const password = 'local test password 07'

export function fixture(context, options) {
  const db = openDatabase(':memory:')
  context.after(() => db.close())
  const app = createApp(db, options)
  return { db, app, api: request(app) }
}

export function write(agent, method, path, body) {
  return agent[method](`/api/v1${path}`).set('Origin', origin).send(body)
}

export async function member(app, username) {
  const agent = request.agent(app)
  const { body } = await write(agent, 'post', '/auth/register', { username, password, nickname: username }).expect(201)
  await write(agent, 'post', '/auth/login', { username, password }).expect(200)
  return { agent, id: body.id }
}
