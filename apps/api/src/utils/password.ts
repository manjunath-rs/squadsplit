import { Hash } from '@adonisjs/hash'
import { Scrypt } from '@adonisjs/hash/drivers/scrypt'

const scryptDriver = new Scrypt({})
const hasher = new Hash(scryptDriver)

/**
 * Hashes a plain-text password using AdonisJS Scrypt — 100% compatible with
 * the `nuxt-auth-utils` hashes stored in the shared PostgreSQL `users` table.
 */
export async function hashPassword(password: string): Promise<string> {
  return hasher.make(password)
}

/**
 * Verifies a plain-text password against a stored Scrypt hash.
 */
export async function verifyPassword(
  hashedPassword: string,
  plainPassword: string,
): Promise<boolean> {
  return hasher.verify(hashedPassword, plainPassword)
}
