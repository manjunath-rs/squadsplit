import { eq } from 'drizzle-orm'
import { db, schema, ensureSchemaExtensions } from '../db/index.js'

/**
 * Safely merges a temporary guest account's outings, memberships, and starred friends
 * into an existing registered user account without creating duplicate memberships in the
 * same outing, and cleans up the empty guest user row once all references are moved.
 */
export async function mergeGuestIntoRegisteredUser(
  guestId: string,
  targetUserId: string,
): Promise<void> {
  if (!guestId || !targetUserId || guestId === targetUserId) {
    return
  }

  await ensureSchemaExtensions()

  await db.transaction(async (tx) => {
    // Verify the source account is actually a guest
    const [source] = await tx
      .select({ id: schema.users.id, authProvider: schema.users.authProvider })
      .from(schema.users)
      .where(eq(schema.users.id, guestId))
      .limit(1)

    if (!source || source.authProvider !== 'guest') {
      return
    }

    // 1. Reassign any outings organized by the guest
    await tx
      .update(schema.outings)
      .set({ organizerId: targetUserId })
      .where(eq(schema.outings.organizerId, guestId))

    // 2. Reassign memberships only for outings where targetUserId does not already have a slot
    const guestMemberships = await tx
      .select({
        id: schema.outingMembers.id,
        outingId: schema.outingMembers.outingId,
      })
      .from(schema.outingMembers)
      .where(eq(schema.outingMembers.userId, guestId))

    const targetMemberships = await tx
      .select({ outingId: schema.outingMembers.outingId })
      .from(schema.outingMembers)
      .where(eq(schema.outingMembers.userId, targetUserId))

    const targetOutingIds = new Set(targetMemberships.map((m) => m.outingId))
    let remainingGuestMemberships = 0

    for (const m of guestMemberships) {
      if (targetOutingIds.has(m.outingId)) {
        // Keep existing guest member row intact to preserve any attached expense splits/payers
        remainingGuestMemberships++
      } else {
        await tx
          .update(schema.outingMembers)
          .set({ userId: targetUserId })
          .where(eq(schema.outingMembers.id, m.id))
        targetOutingIds.add(m.outingId)
      }
    }

    // 3. Transfer starred friends safely
    const guestStars = await tx
      .select({ friendKey: schema.starredFriends.friendKey })
      .from(schema.starredFriends)
      .where(eq(schema.starredFriends.userId, guestId))

    if (guestStars.length > 0) {
      await tx
        .insert(schema.starredFriends)
        .values(
          guestStars.map((s) => ({
            userId: targetUserId,
            friendKey: s.friendKey,
          })),
        )
        .onConflictDoNothing()

      await tx.delete(schema.starredFriends).where(eq(schema.starredFriends.userId, guestId))
    }

    // 4. Delete the empty guest row so orphaned duplicate guest records don't accumulate
    if (remainingGuestMemberships === 0) {
      await tx.delete(schema.users).where(eq(schema.users.id, guestId))
    }
  })
}
