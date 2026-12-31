import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  simplifyGroupDebts,
  type MemberNetStanding,
  type SuggestedSettlementTransfer,
} from '../utils/splitEngine.js'
import type { MemberRecord } from './member.model.js'

export type SettlementRecord = typeof schema.settlements.$inferSelect
export type NewSettlementRecord = typeof schema.settlements.$inferInsert

export interface OutingBalancesResult {
  memberBalances: MemberNetStanding[]
  suggestedSettlements: SuggestedSettlementTransfer[]
  settlementHistory: SettlementRecord[]
}

export async function listSettlementsByOuting(outingId: string): Promise<SettlementRecord[]> {
  return db
    .select()
    .from(schema.settlements)
    .where(eq(schema.settlements.outingId, outingId))
    .orderBy(desc(schema.settlements.settledAt))
}

export async function findSettlementById(
  outingId: string,
  settlementId: string,
): Promise<SettlementRecord | undefined> {
  const [settlement] = await db
    .select()
    .from(schema.settlements)
    .where(
      and(
        eq(schema.settlements.id, settlementId),
        eq(schema.settlements.outingId, outingId),
      ),
    )
    .limit(1)
  return settlement
}

export async function createSettlementRecord(
  values: NewSettlementRecord,
): Promise<SettlementRecord> {
  const [created] = await db.insert(schema.settlements).values(values).returning()
  return created!
}

export async function updateSettlementStatusById(
  settlementId: string,
  status: 'confirmed' | 'rejected',
): Promise<SettlementRecord | undefined> {
  const [updated] = await db
    .update(schema.settlements)
    .set({ status })
    .where(eq(schema.settlements.id, settlementId))
    .returning()
  return updated
}

export async function computeOutingBalances(outingId: string): Promise<OutingBalancesResult> {
  const [members, expensesList, settlementHistory] = await Promise.all([
    db
      .select()
      .from(schema.outingMembers)
      .where(eq(schema.outingMembers.outingId, outingId))
      .orderBy(asc(schema.outingMembers.joinedAt)),
    db
      .select()
      .from(schema.expenses)
      .where(eq(schema.expenses.outingId, outingId)),
    listSettlementsByOuting(outingId),
  ])

  const activeMembers = members.filter((m) => m.joinStatus !== 'rejected')
  const expenseIds = expensesList.map((e) => e.id)

  const [payersList, splitsList] = expenseIds.length
    ? await Promise.all([
        db
          .select()
          .from(schema.expensePayers)
          .where(inArray(schema.expensePayers.expenseId, expenseIds)),
        db
          .select()
          .from(schema.expenseSplits)
          .where(inArray(schema.expenseSplits.expenseId, expenseIds)),
      ])
    : [[], []]

  const memberBalances: MemberNetStanding[] = activeMembers.map((m) => {
    const totalPaid = payersList
      .filter((p) => p.memberId === m.id)
      .reduce((sum, p) => sum + p.amountPaid, 0)

    const totalShare = splitsList
      .filter((s) => s.memberId === m.id)
      .reduce((sum, s) => sum + s.amountOwed, 0)

    const settledPaid = settlementHistory
      .filter((st) => st.fromMemberId === m.id && (st.status || 'confirmed') === 'confirmed')
      .reduce((sum, st) => sum + st.amount, 0)

    const settledReceived = settlementHistory
      .filter((st) => st.toMemberId === m.id && (st.status || 'confirmed') === 'confirmed')
      .reduce((sum, st) => sum + st.amount, 0)

    const netBalance = totalPaid + settledPaid - (totalShare + settledReceived)

    return {
      memberId: m.id,
      displayName: m.displayName,
      upiId: m.upiId,
      totalPaid,
      totalShare,
      settledPaid,
      settledReceived,
      netBalance,
    }
  })

  const suggestedSettlements = simplifyGroupDebts(memberBalances)

  return {
    memberBalances,
    suggestedSettlements,
    settlementHistory,
  }
}

export async function recalculateAndUpdateOutingStatus(
  outingId: string,
  members: MemberRecord[],
): Promise<'planning' | 'active' | 'settling' | 'completed' | undefined> {
  const activeMembers = members.filter((m) => m.joinStatus !== 'rejected')
  const expensesList = await db
    .select()
    .from(schema.expenses)
    .where(eq(schema.expenses.outingId, outingId))

  if (expensesList.length === 0) {
    return undefined
  }

  const expenseIds = expensesList.map((e) => e.id)
  const [payersList, splitsList, settlementHistory] = await Promise.all([
    db
      .select()
      .from(schema.expensePayers)
      .where(inArray(schema.expensePayers.expenseId, expenseIds)),
    db
      .select()
      .from(schema.expenseSplits)
      .where(inArray(schema.expenseSplits.expenseId, expenseIds)),
    db
      .select()
      .from(schema.settlements)
      .where(eq(schema.settlements.outingId, outingId)),
  ])

  const confirmedSettlements = settlementHistory.filter(
    (st) => (st.status || 'confirmed') === 'confirmed',
  )

  const memberBalances: MemberNetStanding[] = activeMembers.map((m) => {
    const totalPaid = payersList
      .filter((p) => p.memberId === m.id)
      .reduce((sum, p) => sum + p.amountPaid, 0)
    const totalShare = splitsList
      .filter((s) => s.memberId === m.id)
      .reduce((sum, s) => sum + s.amountOwed, 0)
    const settledPaid = confirmedSettlements
      .filter((st) => st.fromMemberId === m.id)
      .reduce((sum, st) => sum + st.amount, 0)
    const settledReceived = confirmedSettlements
      .filter((st) => st.toMemberId === m.id)
      .reduce((sum, st) => sum + st.amount, 0)

    return {
      memberId: m.id,
      displayName: m.displayName,
      upiId: m.upiId,
      totalPaid,
      totalShare,
      settledPaid,
      settledReceived,
      netBalance: totalPaid + settledPaid - (totalShare + settledReceived),
    }
  })

  const remainingSettlements = simplifyGroupDebts(memberBalances)
  const nextStatus = remainingSettlements.length === 0 ? 'completed' : 'settling'

  await db
    .update(schema.outings)
    .set({ status: nextStatus })
    .where(eq(schema.outings.id, outingId))

  return nextStatus
}
