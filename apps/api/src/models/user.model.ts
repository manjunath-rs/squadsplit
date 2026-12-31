import { and, eq, inArray, ne, sql } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import type { RegisteredCandidate } from '../utils/inviteMatch.js'

export type UserRecord = typeof schema.users.$inferSelect
export type NewUserRecord = typeof schema.users.$inferInsert

export async function findUserById(userId: string): Promise<UserRecord | undefined> {
  const [user] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1)
  return user
}

export async function findUserByEmail(email: string): Promise<UserRecord | undefined> {
  const normalizedEmail = email.trim().toLowerCase()
  const [user] = await db
    .select()
    .from(schema.users)
    .where(sql`lower(${schema.users.email}) = ${normalizedEmail}`)
    .limit(1)
  return user
}

export async function findRegisteredUserMetaByEmail(email: string): Promise<{
  authProvider: 'guest' | 'google' | 'email'
  hasPassword: boolean
} | null> {
  const normalizedEmail = email.trim().toLowerCase()
  const [existing] = await db
    .select({
      authProvider: schema.users.authProvider,
      hasPassword: sql<boolean>`(${schema.users.passwordHash} IS NOT NULL)`,
    })
    .from(schema.users)
    .where(
      and(
        ne(schema.users.authProvider, 'guest'),
        sql`lower(${schema.users.email}) = ${normalizedEmail}`,
      ),
    )
    .limit(1)

  if (!existing) return null
  return {
    authProvider: existing.authProvider,
    hasPassword: Boolean(existing.hasPassword),
  }
}

export async function findUsersForConflictCheck(
  outingLinkedUserIds: string[],
  displayName: string,
): Promise<{
  outingLinkedUsers: RegisteredCandidate[]
  globalNameUsers: RegisteredCandidate[]
}> {
  const [outingLinkedUsers, globalNameUsers] = await Promise.all([
    outingLinkedUserIds.length > 0
      ? db
          .select({
            userId: schema.users.id,
            name: schema.users.name,
            email: schema.users.email,
            authProvider: schema.users.authProvider,
          })
          .from(schema.users)
          .where(inArray(schema.users.id, outingLinkedUserIds))
      : Promise.resolve([]),
    db
      .select({
        userId: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        authProvider: schema.users.authProvider,
      })
      .from(schema.users)
      .where(
        and(
          ne(schema.users.authProvider, 'guest'),
          sql`lower(${schema.users.name}) = ${displayName.trim().toLowerCase()}`,
        ),
      )
      .limit(5),
  ])

  return { outingLinkedUsers, globalNameUsers }
}

export async function getUserAccountStats(userId: string): Promise<{
  outingsCount: number
  organizedCount: number
}> {
  const [[membershipAgg], [organizedAgg]] = await Promise.all([
    db
      .select({
        outingsCount: sql<number>`count(*)::int`,
      })
      .from(schema.outingMembers)
      .where(
        and(
          eq(schema.outingMembers.userId, userId),
          ne(schema.outingMembers.joinStatus, 'rejected'),
        ),
      ),
    db
      .select({
        organizedCount: sql<number>`count(*)::int`,
      })
      .from(schema.outings)
      .where(eq(schema.outings.organizerId, userId)),
  ])

  return {
    outingsCount: membershipAgg?.outingsCount || 0,
    organizedCount: organizedAgg?.organizedCount || 0,
  }
}

export async function createUser(values: NewUserRecord): Promise<UserRecord> {
  const [created] = await db.insert(schema.users).values(values).returning()
  return created!
}

export async function updateUserById(
  userId: string,
  patch: Partial<NewUserRecord>,
): Promise<UserRecord | undefined> {
  const [updated] = await db
    .update(schema.users)
    .set(patch)
    .where(eq(schema.users.id, userId))
    .returning()
  return updated
}
