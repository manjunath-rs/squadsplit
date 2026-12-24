import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db, schema } from '../db/index.js'
import type { CreateOutingInput } from '../schemas/outing.js'
import type { SessionUser } from '../utils/session.js'
import {
  matchKnownFriend,
  resolveKnownFriendUserMap,
  type InviteFriendInput,
} from '../utils/friendLinking.js'
import { shouldAutoMoveToSettling } from '../utils/outingExpiration.js'

export type OutingRecord = typeof schema.outings.$inferSelect
export type NewOutingRecord = typeof schema.outings.$inferInsert
export type OutingMemberRecord = typeof schema.outingMembers.$inferSelect

export interface OutingListItem extends OutingRecord {
  memberCount: number
  totalSpent: number
  myMembership: OutingMemberRecord | null
}

export interface CreatedOutingResult {
  outing: OutingRecord
  linkedMembers: Array<{
    id: string
    userId: string
    displayName: string
  }>
}

export async function findOutingById(outingId: string): Promise<OutingRecord | undefined> {
  const [outing] = await db
    .select()
    .from(schema.outings)
    .where(eq(schema.outings.id, outingId))
    .limit(1)
  return outing
}

export async function findOutingByInviteCode(
  inviteCode: string,
): Promise<OutingRecord | undefined> {
  const [outing] = await db
    .select()
    .from(schema.outings)
    .where(eq(schema.outings.inviteCode, inviteCode))
    .limit(1)
  return outing
}

export async function listOutingsForUser(userId: string): Promise<OutingListItem[]> {
  const memberships = await db
    .select()
    .from(schema.outingMembers)
    .where(
      and(
        eq(schema.outingMembers.userId, userId),
        ne(schema.outingMembers.joinStatus, 'rejected'),
      ),
    )

  if (!memberships.length) {
    return []
  }

  const outingIds = memberships.map((m) => m.outingId)

  const [outingsList, memberCounts, expenseTotals] = await Promise.all([
    db
      .select()
      .from(schema.outings)
      .where(inArray(schema.outings.id, outingIds))
      .orderBy(desc(schema.outings.createdAt)),
    db
      .select({
        outingId: schema.outingMembers.outingId,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.outingMembers)
      .where(
        and(
          inArray(schema.outingMembers.outingId, outingIds),
          ne(schema.outingMembers.joinStatus, 'rejected'),
          ne(schema.outingMembers.rsvpStatus, 'not_going'),
        ),
      )
      .groupBy(schema.outingMembers.outingId),
    db
      .select({
        outingId: schema.expenses.outingId,
        totalSpent: sql<number>`coalesce(sum(${schema.expenses.totalAmount}), 0)::int`,
        expenseCount: sql<number>`count(*)::int`,
      })
      .from(schema.expenses)
      .where(inArray(schema.expenses.outingId, outingIds))
      .groupBy(schema.expenses.outingId),
  ])

  const countMap = new Map(memberCounts.map((c) => [c.outingId, c.count]))
  const spentMap = new Map(expenseTotals.map((e) => [e.outingId, e.totalSpent]))
  const expenseCountMap = new Map(expenseTotals.map((e) => [e.outingId, e.expenseCount]))
  const memberMap = new Map(memberships.map((m) => [m.outingId, m]))

  // Auto-transition past-date active outings with logged expenses into 'settling'
  const settlingDueIds = outingsList
    .filter((o) =>
      shouldAutoMoveToSettling(o, {
        hasExpenses: (expenseCountMap.get(o.id) || 0) > 0,
      }),
    )
    .map((o) => o.id)

  if (settlingDueIds.length > 0) {
    await db
      .update(schema.outings)
      .set({ status: 'settling' })
      .where(
        and(
          inArray(schema.outings.id, settlingDueIds),
          eq(schema.outings.status, 'active'),
        ),
      )
  }
  const settlingDueSet = new Set(settlingDueIds)

  return outingsList.map((o) => ({
    ...o,
    status: settlingDueSet.has(o.id) ? ('settling' as const) : o.status,
    memberCount: countMap.get(o.id) || 1,
    totalSpent: spentMap.get(o.id) || 0,
    myMembership: memberMap.get(o.id) || null,
  }))
}

export async function createOutingWithDefaults(
  user: SessionUser,
  body: CreateOutingInput,
): Promise<CreatedOutingResult> {
  const outingId = `out_${nanoid(10)}`
  const inviteCode = nanoid(8)
  const organizerMemberId = `mem_${nanoid(10)}`
  const hasInitialTravelExpense = Boolean(
    body.initialTravelExpenseAmount && body.initialTravelExpenseAmount > 0,
  )

  const knownFriendMap = await resolveKnownFriendUserMap(user.id)

  // Merge initialMemberDetails and legacy initialMembers into a deduplicated invite list
  const inviteCandidatesMap = new Map<string, InviteFriendInput>()
  for (const detail of body.initialMemberDetails || []) {
    const trimmed = detail.displayName.trim()
    const key = trimmed.toLowerCase()
    if (trimmed.length >= 2 && key !== user.name.trim().toLowerCase()) {
      inviteCandidatesMap.set(key, {
        displayName: trimmed,
        userId: detail.userId || null,
        upiId: detail.upiId || null,
      })
    }
  }
  for (const name of body.initialMembers || []) {
    const trimmed = name.trim()
    const key = trimmed.toLowerCase()
    if (
      trimmed.length >= 2 &&
      key !== user.name.trim().toLowerCase() &&
      !inviteCandidatesMap.has(key)
    ) {
      inviteCandidatesMap.set(key, { displayName: trimmed })
    }
  }

  const linkedUserIdsSeen = new Set<string>([user.id])
  const invitedMembersToInsert: Array<{
    id: string
    outingId: string
    userId: string | null
    displayName: string
    upiId: string | null
    role: 'member'
    joinStatus: 'joined' | 'unclaimed'
    rsvpStatus: 'pending' | 'going'
  }> = []

  for (const candidate of inviteCandidatesMap.values()) {
    const matched = matchKnownFriend(candidate, knownFriendMap)
    if (matched && !linkedUserIdsSeen.has(matched.userId)) {
      linkedUserIdsSeen.add(matched.userId)
      invitedMembersToInsert.push({
        id: `mem_${nanoid(10)}`,
        outingId,
        userId: matched.userId,
        displayName: candidate.displayName || matched.displayName,
        upiId: candidate.upiId || matched.upiId || null,
        role: 'member',
        joinStatus: 'joined',
        rsvpStatus: 'pending',
      })
    } else if (!matched) {
      invitedMembersToInsert.push({
        id: `mem_${nanoid(10)}`,
        outingId,
        userId: null, // Unclaimed manual placeholder until friend claims it via link
        displayName: candidate.displayName,
        upiId: candidate.upiId || null,
        role: 'member',
        joinStatus: 'unclaimed',
        rsvpStatus: 'going',
      })
    }
  }

  const createdOuting = await db.transaction(async (tx) => {
    const [outing] = await tx
      .insert(schema.outings)
      .values({
        id: outingId,
        title: body.title,
        description: body.description || null,
        category: body.category,
        travelMode: body.category === 'trip' ? body.travelMode || null : null,
        location: body.location || null,
        eventDate: body.eventDate ? new Date(body.eventDate) : null,
        endDate: body.endDate ? new Date(body.endDate) : null,
        currency: body.currency || 'INR',
        estimatedBudget: body.estimatedBudget ?? null,
        organizerId: user.id,
        inviteCode,
        joinPolicy: body.joinPolicy,
        status: 'planning',
      })
      .returning()

    await tx.insert(schema.outingMembers).values({
      id: organizerMemberId,
      outingId,
      userId: user.id,
      displayName: user.name,
      role: 'organizer',
      joinStatus: 'joined',
      rsvpStatus: 'going',
    })

    if (invitedMembersToInsert.length > 0) {
      await tx.insert(schema.outingMembers).values(invitedMembersToInsert)
    }

    if (hasInitialTravelExpense && body.initialTravelExpenseAmount) {
      const expenseId = `exp_${nanoid(10)}`
      const totalPaise = body.initialTravelExpenseAmount
      const allMemberIds = [organizerMemberId, ...invitedMembersToInsert.map((m) => m.id)]
      const count = allMemberIds.length
      const baseShare = Math.floor(totalPaise / count)
      const remainder = totalPaise - baseShare * count

      const travelModeTitleMap: Record<string, string> = {
        car: 'Car Fuel & Toll',
        bus: 'Bus Tickets',
        train: 'Train Tickets',
        flight: 'Flight Tickets',
        bike: 'Bike Fuel & Travel',
      }
      const defaultTravelTitle =
        (body.travelMode && travelModeTitleMap[body.travelMode]) || 'Trip Travel Expense'
      const expenseTitle = body.initialTravelExpenseTitle?.trim() || defaultTravelTitle

      await tx.insert(schema.expenses).values({
        id: expenseId,
        outingId,
        createdByMemberId: organizerMemberId,
        title: expenseTitle,
        category: 'travel',
        totalAmount: totalPaise,
        splitType: 'equal',
        expenseDate: body.eventDate ? new Date(body.eventDate) : new Date(),
      })

      await tx.insert(schema.expensePayers).values({
        id: `pay_${nanoid(10)}`,
        expenseId,
        memberId: organizerMemberId,
        amountPaid: totalPaise,
      })

      await tx.insert(schema.expenseSplits).values(
        allMemberIds.map((memberId, index) => ({
          id: `spl_${nanoid(10)}`,
          expenseId,
          memberId,
          amountOwed: baseShare + (index < remainder ? 1 : 0),
        })),
      )
    }

    if (body.createRsvpPoll) {
      const pollId = `pol_${nanoid(10)}`
      await tx.insert(schema.polls).values({
        id: pollId,
        outingId,
        createdByMemberId: organizerMemberId,
        title: 'Who all are joining?',
        pollType: 'rsvp',
        allowMultiple: false,
      })

      const goingOptionId = `opt_${nanoid(10)}`
      await tx.insert(schema.pollOptions).values([
        { id: goingOptionId, pollId, label: 'Going' },
        { id: `opt_${nanoid(10)}`, pollId, label: 'Maybe' },
        { id: `opt_${nanoid(10)}`, pollId, label: 'Not Going' },
      ])

      await tx.insert(schema.pollVotes).values({
        id: `vot_${nanoid(10)}`,
        pollId,
        optionId: goingOptionId,
        memberId: organizerMemberId,
      })
    }

    return outing!
  })

  const linkedMembers = invitedMembersToInsert
    .filter((m): m is typeof m & { userId: string } => Boolean(m.userId))
    .map((m) => ({
      id: m.id,
      userId: m.userId,
      displayName: m.displayName,
    }))

  return { outing: createdOuting, linkedMembers }
}

export async function updateOutingById(
  outingId: string,
  patch: Partial<NewOutingRecord>,
): Promise<OutingRecord | undefined> {
  const [updated] = await db
    .update(schema.outings)
    .set(patch)
    .where(eq(schema.outings.id, outingId))
    .returning()
  return updated
}

export async function autoMoveOutingToSettlingIfDue(
  outing: OutingRecord,
  expenseCount: number,
): Promise<OutingRecord> {
  if (!shouldAutoMoveToSettling(outing, { hasExpenses: expenseCount > 0 })) {
    return outing
  }

  const [updated] = await db
    .update(schema.outings)
    .set({ status: 'settling' })
    .where(and(eq(schema.outings.id, outing.id), eq(schema.outings.status, 'active')))
    .returning()

  return updated || outing
}

export async function deleteOutingCascade(outingId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const expenseRows = await tx
      .select({ id: schema.expenses.id })
      .from(schema.expenses)
      .where(eq(schema.expenses.outingId, outingId))
    const expenseIds = expenseRows.map((e) => e.id)

    if (expenseIds.length > 0) {
      await tx
        .delete(schema.expenseSplits)
        .where(inArray(schema.expenseSplits.expenseId, expenseIds))
      await tx
        .delete(schema.expensePayers)
        .where(inArray(schema.expensePayers.expenseId, expenseIds))
    }

    const pollRows = await tx
      .select({ id: schema.polls.id })
      .from(schema.polls)
      .where(eq(schema.polls.outingId, outingId))
    const pollIds = pollRows.map((p) => p.id)

    if (pollIds.length > 0) {
      await tx.delete(schema.pollVotes).where(inArray(schema.pollVotes.pollId, pollIds))
      await tx.delete(schema.pollOptions).where(inArray(schema.pollOptions.pollId, pollIds))
    }

    await tx.delete(schema.settlements).where(eq(schema.settlements.outingId, outingId))
    await tx.delete(schema.expenses).where(eq(schema.expenses.outingId, outingId))
    await tx.delete(schema.polls).where(eq(schema.polls.outingId, outingId))
    await tx.delete(schema.outingMembers).where(eq(schema.outingMembers.outingId, outingId))
    await tx.delete(schema.outings).where(eq(schema.outings.id, outingId))
  })
}

export async function getOutingSpentSummary(
  outingId: string,
): Promise<{ totalSpent: number; expenseCount: number }> {
  const [spentRow] = await db
    .select({
      totalSpent: sql<number>`coalesce(sum(${schema.expenses.totalAmount}), 0)::int`,
      expenseCount: sql<number>`count(*)::int`,
    })
    .from(schema.expenses)
    .where(eq(schema.expenses.outingId, outingId))

  return {
    totalSpent: spentRow?.totalSpent || 0,
    expenseCount: spentRow?.expenseCount || 0,
  }
}
