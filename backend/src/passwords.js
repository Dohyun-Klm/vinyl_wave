import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const options = { N: 32_768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const dummyHash = `${'0'.repeat(32)}:${'0'.repeat(64)}`

export async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await derive(password, salt, 32, options)
  return `${salt.toString('hex')}:${key.toString('hex')}`
}

export async function matchesPassword(password, storedHash) {
  const [salt, key] = (storedHash ?? dummyHash).split(':')
  const actual = await derive(password, Buffer.from(salt, 'hex'), 32, options)
  return timingSafeEqual(actual, Buffer.from(key, 'hex')) && Boolean(storedHash)
}
