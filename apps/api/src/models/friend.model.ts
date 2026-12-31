import { and, desc, eq, inArray } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

export interface FrequentFriendDto {
  key: string
  displayName: string
  upiId: string | null
  userId: string | null
  outingsCount: number
  lastMetAt: string
  isStarred: boolean
  recentOutings: Array<{
    id: string
    title: string
    category: string
  }>
}

export async function toggleStarredFriend(
  userId: string,
  friendKey: string,
): Promise<void> {
  const existingStar = await db
    .select()
    .from(schema.starredFriends)
    .where(
      and(
        eq(schema.starredFriends.userId, userId),
        eq(schema.starredFriends.friendKey, friendKey),
      ),
    )
    .limit(1)

  if (existingStar.length > 0) {
    await db
      .delete(schema.starredFriends)
      .where(
        and(
          eq(schema.starredFriends.userId, userId),
          eq(schema.starredFriends.friendKey, friendKey),
        ),
      )
  } else {
    await db.insert(schema.starredFriends).values({
      userId,
      friendKey,
    })
  }
}

export async function listFrequentFriendsForUser(
  userId: string,
  userName: string,
): Promise<FrequentFriendDto[]> {
  const [starredRows, myMemberships] = await Promise.all([
    db
      .select()
      .from(schema.starredFriends)
      .where(eq(schema.starredFriends.userId, userId)),
    db
      .select()
      .from(schema.outingMembers)
      .where(eq(schema.outingMembers.userId, userId)),
  ])

  if (!myMemberships.length) {
    return []
  }

  const starredSet = new Set(starredRows.map((r) => r.friendKey.trim().toLowerCase()))
  const outingIds = Array.from(new Set(myMemberships.map((m) => m.outingId)))
  const myMemberIds = new Set(myMemberships.map((m) => m.id))

  const [outingsList, allMembers] = await Promise.all([
    db
      .select()
      .from(schema.outings)
      .where(inArray(schema.outings.id, outingIds))
      .orderBy(desc(schema.outings.createdAt)),
    db
      .select()
      .from(schema.outingMembers)
      .where(inArray(schema.outingMembers.outingId, outingIds))
      .orderBy(desc(schema.outingMembers.joinedAt)),
  ])

  const outingMap = new Map(outingsList.map((o) => [o.id, o]))
  const myNormalizedName = userName.trim().toLowerCase()

  const friendMap = new Map<
    string,
    {
      key: string
      displayName: string
      upiId: string | null
      userId: string | null
      outingIds: Set<string>
      lastMetAt: Date
      recentOutings: Array<{ id: string; title: string; category: string }>
    }
  >()

  for (const member of allMembers) {
    if (member.joinStatus === 'rejected') continue
    if (myMemberIds.has(member.id)) continue
    if (member.userId && member.userId === userId) continue

    const normalizedName = member.displayName.trim().toLowerCase()
    if (!member.userId && normalizedName === myNormalizedName) continue

    const key = normalizedName
    const outing = outingMap.get(member.outingId)
    if (!outing) continue

    const existing = friendMap.get(key)
    if (!existing) {
      friendMap.set(key, {
        key,
        displayName: member.displayName.trim(),
        upiId: member.upiId || null,
        userId: member.userId || null,
        outingIds: new Set([member.outingId]),
        lastMetAt: outing.createdAt,
        recentOutings: [
          {
            id: outing.id,
            title: outing.title,
            category: outing.category,
          },
        ],
      })
    } else {
      if (!existing.upiId && member.upiId) {
        existing.upiId = member.upiId
      }
      if (!existing.userId && member.userId) {
        existing.userId = member.userId
      }
      if (outing.createdAt > existing.lastMetAt) {
        existing.lastMetAt = outing.createdAt
      }
      if (!existing.outingIds.has(member.outingId)) {
        existing.outingIds.add(member.outingId)
        if (existing.recentOutings.length < 3) {
          existing.recentOutings.push({
            id: outing.id,
            title: outing.title,
            category: outing.category,
          })
        }
      }
    }
  }

  return Array.from(friendMap.values())
    .map((f) => ({
      key: f.key,
      displayName: f.displayName,
      upiId: f.upiId,
      userId: f.userId,
      outingsCount: f.outingIds.size,
      lastMetAt: f.lastMetAt.toISOString(),
      isStarred: starredSet.has(f.key),
      recentOutings: f.recentOutings,
    }))
    .sort((a, b) => {
      if (a.isStarred !== b.isStarred) {
        return a.isStarred ? -1 : 1
      }
      if (b.outingsCount !== a.outingsCount) {
        return b.outingsCount - a.outingsCount
      }
      return new Date(b.lastMetAt).getTime() - new Date(a.lastMetAt).getTime()
    })
}
