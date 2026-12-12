import { createWriteStream, closeSync, existsSync, mkdtempSync, openSync, linkSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { DatabaseSync, backup } from 'node:sqlite'

const tables = ['users', 'tracks', 'favorites', 'shared_tracks', 'playlists', 'playlist_tracks']

function verifySnapshot(file) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const integrity = db.prepare('PRAGMA integrity_check').all()
    if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') throw new Error('SQLite integrity check failed')
    if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('SQLite foreign key check failed')
    const version = db.prepare('PRAGMA user_version').get().user_version
    const counts = Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count]))
    console.log(JSON.stringify({ schemaVersion: version, ...counts }))
  } finally {
    db.close()
  }
}

const [action, snapshot] = process.argv.slice(2)
const database = process.env.DATABASE_PATH
if (!database) throw new Error('DATABASE_PATH is required')

if (action === 'backup' && snapshot) {
  const db = new DatabaseSync(database, { readOnly: true })
  try {
    closeSync(openSync(snapshot, 'wx', 0o600))
    await backup(db, snapshot)
  } finally {
    db.close()
  }
  verifySnapshot(snapshot)
} else if (action === 'restore' && !snapshot) {
  if (['', '-wal', '-shm', '-journal'].some(suffix => existsSync(database + suffix))) {
    throw new Error('The target already contains SQLite files')
  }
  const staging = mkdtempSync(join(dirname(database), '.restore-'))
  try {
    const staged = join(staging, 'snapshot.sqlite')
    await pipeline(process.stdin, createWriteStream(staged, { flags: 'wx', mode: 0o600 }))
    verifySnapshot(staged)
    // Publish the validated file atomically and fail if the target DB already exists.
    linkSync(staged, database)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
} else {
  throw new Error('Use backup <snapshot-path> or restore with the SQLite file on stdin')
}
