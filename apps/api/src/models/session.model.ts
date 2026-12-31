import { and, eq, gt } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import type { SessionUser } from '../utils/session.js'

export interface ActiveSessionRecord {
  sessionId: string
  user: SessionUser
}

export async function insertSession(values: {
  id: string
  userId: string
  tokenHash: string
  expiresAt: Date
}): Promise<void> {
  await db.insert(schema.userSessions).values(values)
}

export async function findActiveSessionWithUser(
  tokenHash: string,
  now = new Date(),
): Promise<ActiveSessionRecord | null> {
  const [row] = await db
    .select({
      sessionId: schema.userSessions.id,
      userId: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      phone: schema.users.phone,
      avatarUrl: schema.users.avatarUrl,
      authProvider: schema.users.authProvider,
    })
    .from(schema.userSessions)
    .innerJoin(schema.users, eq(schema.userSessions.userId, schema.users.id))
    .where(
      and(
        eq(schema.userSessions.tokenHash, tokenHash),
        gt(schema.userSessions.expiresAt, now),
      ),
    )
    .limit(1)

  if (!row) return null

  return {
    sessionId: row.sessionId,
    user: {
      id: row.userId,
      name: row.name,
      email: row.email,
      phone: row.phone,
      avatarUrl: row.avatarUrl,
      authProvider: row.authProvider,
    },
  }
}

export async function deleteSessionByTokenHash(tokenHash: string): Promise<void> {
  await db
    .delete(schema.userSessions)
    .where(eq(schema.userSessions.tokenHash, tokenHash))
}
