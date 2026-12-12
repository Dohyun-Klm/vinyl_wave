import { mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const initialMigration = readFileSync(new URL('../migrations/001-initial.sql', import.meta.url), 'utf8')
const artworkMigration = readFileSync(new URL('../migrations/002-track-artwork.sql', import.meta.url), 'utf8')

export function transaction(db, operation) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = operation()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function openDatabase(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL')
    db.function('search_text', { deterministic: true }, text => text.normalize('NFKC').toLowerCase())
    transaction(db, () => {
      const { user_version: version } = db.prepare('PRAGMA user_version').get()
      if (version > 2) throw new Error('Unsupported database version')
      if (version === 0) db.exec(`${initialMigration}\nPRAGMA user_version = 1;`)
      if (version < 2) db.exec(`${artworkMigration}\nPRAGMA user_version = 2;`)
    })
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
