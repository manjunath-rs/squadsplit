import { and, desc, eq, inArray, isNotNull, ne } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

export interface KnownFriendRecord {
  userId: string
  displayName: string
  upiId: string | null
}

export interface KnownFriendUserMap {
  byUserId: Map<string, KnownFriendRecord>
  byNormalizedName: Map<string, KnownFriendRecord>
}

export interface InviteFriendInput {
  displayName: string
  userId?: string | null
  upiId?: string | null
}

/**
 * Pure matcher: links an invited friend to a registered user ONLY if they exist
 * in the creator's verified co-member graph (either by explicit userId or by an
 * unambiguous normalized displayName match).
 */
export function matchKnownFriend(
  entry: InviteFriendInput,
  knownMap: KnownFriendUserMap,
): KnownFriendRecord | null {
  const explicitUserId = entry.userId?.trim()
  if (explicitUserId) {
    const byId = knownMap.byUserId.get(explicitUserId)
    if (byId) return byId
  }

  const normalizedName = entry.displayName.trim().toLowerCase()
  if (!normalizedName) return null
  return knownMap.byNormalizedName.get(normalizedName) || null
}

/**
 * Builds the verified co-member graph for a creator by looking up all non-rejected
 * outing members who have previously shared an outing with `creatorUserId` and have
 * a linked `userId`.
 */
export async function resolveKnownFriendUserMap(
  creatorUserId: string,
): Promise<KnownFriendUserMap> {
  const byUserId = new Map<string, KnownFriendRecord>()
  const byNormalizedName = new Map<string, KnownFriendRecord>()

  const creatorMemberships = await db
    .select({ outingId: schema.outingMembers.outingId })
    .from(schema.outingMembers)
    .where(
      and(
        eq(schema.outingMembers.userId, creatorUserId),
        ne(schema.outingMembers.joinStatus, 'rejected'),
      ),
    )

  if (!creatorMemberships.length) {
    return { byUserId, byNormalizedName }
  }

  const outingIds = Array.from(new Set(creatorMemberships.map((m) => m.outingId)))

  const coMembers = await db
    .select({
      userId: schema.outingMembers.userId,
      displayName: schema.outingMembers.displayName,
      upiId: schema.outingMembers.upiId,
    })
    .from(schema.outingMembers)
    .where(
      and(
        inArray(schema.outingMembers.outingId, outingIds),
        isNotNull(schema.outingMembers.userId),
        ne(schema.outingMembers.userId, creatorUserId),
        ne(schema.outingMembers.joinStatus, 'rejected'),
      ),
    )
    .orderBy(desc(schema.outingMembers.joinedAt))

  const nameToUserIds = new Map<string, Set<string>>()

  for (const row of coMembers) {
    if (!row.userId) continue
    const trimmedName = row.displayName.trim()
    const normalizedName = trimmedName.toLowerCase()

    if (!byUserId.has(row.userId)) {
      byUserId.set(row.userId, {
        userId: row.userId,
        displayName: trimmedName,
        upiId: row.upiId || null,
      })
    } else if (!byUserId.get(row.userId)!.upiId && row.upiId) {
      byUserId.get(row.userId)!.upiId = row.upiId
    }

    if (normalizedName) {
      let set = nameToUserIds.get(normalizedName)
      if (!set) {
        set = new Set<string>()
        nameToUserIds.set(normalizedName, set)
      }
      set.add(row.userId)
    }
  }

  // Only allow name-based auto-linking when a normalized name maps unambiguously to 1 userId
  for (const [normalizedName, userIdSet] of nameToUserIds.entries()) {
    if (userIdSet.size === 1) {
      const onlyUserId = Array.from(userIdSet)[0]!
      const record = byUserId.get(onlyUserId)
      if (record) {
        byNormalizedName.set(normalizedName, record)
      }
    }
  }

  return { byUserId, byNormalizedName }
}
