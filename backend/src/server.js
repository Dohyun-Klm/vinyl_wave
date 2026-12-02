import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { bootstrapAdmin } from './auth.js'
import { openDatabase } from './database.js'

const host = process.env.HOST || '127.0.0.1'
const port = 3000
const dbPath = process.env.DATABASE_PATH || fileURLToPath(new URL('../data/vinyl-wave.sqlite', import.meta.url))
const db = openDatabase(dbPath)
const adminUsername = process.env.ADMIN_USERNAME?.trim().toLowerCase()
const app = createApp(db, {
  origin: process.env.APP_ORIGIN,
  secure: process.env.NODE_ENV === 'production',
  adminUsername,
  trustProxy: process.env.TRUST_PROXY,
})

await bootstrapAdmin(db, adminUsername, process.env.ADMIN_PASSWORD)

const server = app.listen(port, host, (error) => {
  if (error) throw error
  console.log(`Vinyl Wave API listening on http://${host}:${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => db.close()))
}
