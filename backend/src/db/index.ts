import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import { env } from '../config/env.js'
import * as schema from './schema.js'

const isLocalDatabase =
  env.databaseUrl.includes('localhost') || env.databaseUrl.includes('127.0.0.1')

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ...(isLocalDatabase
    ? {}
    : {
        ssl: {
          rejectUnauthorized: false,
        },
      }),
})

export const db = drizzle(pool, { schema })
export { schema }

let schemaReadyPromise: Promise<void> | null = null

/**
 * Idempotently ensures additive columns, indexes, and tables (`starred_friends`,
 * `notifications`, `user_sessions`, case-insensitive unique email index) exist
 * without breaking existing Nuxt tables.
 */
export function ensureSchemaExtensions(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        await pool.query(`
          ALTER TABLE IF EXISTS outings
            ADD COLUMN IF NOT EXISTS end_date timestamp with time zone,
            ADD COLUMN IF NOT EXISTS travel_mode text,
            ADD COLUMN IF NOT EXISTS delete_approvals text;
          ALTER TABLE IF EXISTS settlements
            ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'confirmed';
        `)
      } catch {
        // Ignore if base tables have not been pushed yet
      }

      try {
        await pool.query(`
          CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique_idx
            ON users (lower(email)) WHERE email IS NOT NULL;
        `)
      } catch {
        // Ignore if users table has not been pushed yet
      }

      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS starred_friends (
            user_id text NOT NULL,
            friend_key text NOT NULL,
            created_at timestamp with time zone NOT NULL DEFAULT now(),
            UNIQUE (user_id, friend_key)
          );
        `)
      } catch {
        // Ignore if DB is unreachable during build/unit tests
      }

      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS notifications (
            id text PRIMARY KEY,
            user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            actor_user_id text REFERENCES users(id) ON DELETE SET NULL,
            outing_id text REFERENCES outings(id) ON DELETE CASCADE,
            type text NOT NULL,
            title text NOT NULL,
            body text NOT NULL,
            action_url text NOT NULL,
            is_read boolean NOT NULL DEFAULT false,
            created_at timestamp with time zone NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS notifications_user_read_created_idx
            ON notifications (user_id, is_read, created_at DESC);
        `)
      } catch {
        // Ignore if base tables have not been pushed yet
      }

      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS user_sessions (
            id text PRIMARY KEY,
            user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash text NOT NULL UNIQUE,
            expires_at timestamp with time zone NOT NULL,
            created_at timestamp with time zone NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
          CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);
        `)
      } catch {
        // Ignore if base users table has not been pushed yet
      }
    })()
  }
  return schemaReadyPromise
}
