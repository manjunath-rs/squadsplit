import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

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
  const [user] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email.toLowerCase()))
    .limit(1)
  return user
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

/**
 * Reassigns any outing memberships and organized outings from a temporary guest
 * user ID to a permanent registered account.
 */
export async function reassignGuestOwnership(
  guestUserId: string,
  targetUserId: string,
): Promise<void> {
  await db
    .update(schema.outingMembers)
    .set({ userId: targetUserId })
    .where(eq(schema.outingMembers.userId, guestUserId))

  await db
    .update(schema.outings)
    .set({ organizerId: targetUserId })
    .where(eq(schema.outings.organizerId, guestUserId))
}
