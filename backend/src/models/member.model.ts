import { and, asc, eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

export type MemberRecord = typeof schema.outingMembers.$inferSelect
export type NewMemberRecord = typeof schema.outingMembers.$inferInsert

export async function listMembersByOuting(outingId: string): Promise<MemberRecord[]> {
  return db
    .select()
    .from(schema.outingMembers)
    .where(eq(schema.outingMembers.outingId, outingId))
    .orderBy(asc(schema.outingMembers.joinedAt))
}

export async function findMemberById(
  outingId: string,
  memberId: string,
): Promise<MemberRecord | undefined> {
  const [member] = await db
    .select()
    .from(schema.outingMembers)
    .where(
      and(
        eq(schema.outingMembers.id, memberId),
        eq(schema.outingMembers.outingId, outingId),
      ),
    )
    .limit(1)
  return member
}

export async function findMemberByUserId(
  outingId: string,
  userId: string,
): Promise<MemberRecord | undefined> {
  const [member] = await db
    .select()
    .from(schema.outingMembers)
    .where(
      and(
        eq(schema.outingMembers.outingId, outingId),
        eq(schema.outingMembers.userId, userId),
      ),
    )
    .limit(1)
  return member
}

export async function createMember(values: NewMemberRecord): Promise<MemberRecord> {
  const [created] = await db.insert(schema.outingMembers).values(values).returning()
  return created!
}

export async function updateMemberById(
  memberId: string,
  patch: Partial<NewMemberRecord>,
): Promise<MemberRecord | undefined> {
  const [updated] = await db
    .update(schema.outingMembers)
    .set(patch)
    .where(eq(schema.outingMembers.id, memberId))
    .returning()
  return updated
}

/**
 * Transitions an outing from `'planning'` to `'active'` once there are no unclaimed
 * placeholders, no pending approval requests, no pending RSVPs from joined friends,
 * and at least one joined non-organizer friend who hasn't declined.
 */
export async function maybeAutoActivateOuting(
  outingId: string,
  currentStatus: 'planning' | 'active' | 'settling' | 'completed',
): Promise<'planning' | 'active' | 'settling' | 'completed'> {
  if (currentStatus !== 'planning') {
    return currentStatus
  }

  const latestMembers = await listMembersByOuting(outingId)
  const activePool = latestMembers.filter((m) => m.joinStatus !== 'rejected')
  const pendingCount = activePool.filter((m) => m.joinStatus === 'pending_approval').length
  const unclaimedCount = activePool.filter((m) => m.joinStatus === 'unclaimed').length
  const pendingRsvpCount = activePool.filter(
    (m) => m.role !== 'organizer' && m.joinStatus === 'joined' && m.rsvpStatus === 'pending',
  ).length
  const approvedFriendsCount = activePool.filter(
    (m) => m.role !== 'organizer' && m.joinStatus === 'joined' && m.rsvpStatus !== 'not_going',
  ).length

  if (
    pendingCount === 0 &&
    unclaimedCount === 0 &&
    pendingRsvpCount === 0 &&
    approvedFriendsCount >= 1
  ) {
    const [updatedOuting] = await db
      .update(schema.outings)
      .set({ status: 'active' })
      .where(eq(schema.outings.id, outingId))
      .returning()

    return updatedOuting?.status ?? 'active'
  }

  return currentStatus
}
