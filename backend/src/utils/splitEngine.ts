import type { ExpenseSplitItemInput } from '../schemas/expense.js'

export interface SplitParticipantInput {
  memberId: string
  /** Used for 'exact' (in paise/cents), 'percentage' (0-100), or 'shares' (e.g. 1, 2) */
  value?: number
}

/**
 * Deterministically distributes an integer `totalAmount` (in paise/cents)
 * across participants according to `splitType`, ensuring the sum of `amountOwed`
 * always equals `totalAmount` with zero rounding drift.
 */
export function calculateExpenseSplits(
  totalAmount: number,
  splitType: 'equal' | 'exact' | 'percentage' | 'shares',
  participants: SplitParticipantInput[],
): ExpenseSplitItemInput[] {
  if (totalAmount <= 0 || participants.length === 0) {
    return []
  }

  // 1. Equal Split (with deterministic 1-paisa remainder distribution)
  if (splitType === 'equal') {
    const count = participants.length
    const baseShare = Math.floor(totalAmount / count)
    const remainder = totalAmount - baseShare * count

    return participants.map((p, index) => ({
      memberId: p.memberId,
      amountOwed: baseShare + (index < remainder ? 1 : 0),
      splitValue: 1,
    }))
  }

  // 2. Exact / Itemized Split
  if (splitType === 'exact') {
    return participants.map((p) => ({
      memberId: p.memberId,
      amountOwed: Math.round(p.value || 0),
      splitValue: p.value || 0,
    }))
  }

  // 3. Percentage Split (values should sum to ~100) or Share Split (weights > 0)
  const weights = participants.map((p) => Math.max(0, Number(p.value || 0)))
  const totalWeight = weights.reduce((sum, w) => sum + w, 0)

  if (totalWeight <= 0) {
    return participants.map((p) => ({
      memberId: p.memberId,
      amountOwed: 0,
      splitValue: 0,
    }))
  }

  const rawAllocations = weights.map((w) => (totalAmount * w) / totalWeight)
  const flooredAllocations = rawAllocations.map((val) => Math.floor(val))
  const remainder =
    totalAmount - flooredAllocations.reduce((sum, val) => sum + val, 0)

  // Distribute remaining paise/cents to participants with the largest fractional parts
  const indicesByFraction = rawAllocations
    .map((val, idx) => ({ idx, frac: val - Math.floor(val) }))
    .sort((a, b) => b.frac - a.frac)

  for (let i = 0; i < remainder; i++) {
    const target = indicesByFraction[i % indicesByFraction.length]
    if (target) {
      flooredAllocations[target.idx] = (flooredAllocations[target.idx] || 0) + 1
    }
  }

  return participants.map((p, idx) => ({
    memberId: p.memberId,
    amountOwed: flooredAllocations[idx] || 0,
    splitValue: weights[idx] || 0,
  }))
}

export interface MemberNetStanding {
  memberId: string
  displayName: string
  upiId?: string | null
  totalPaid: number
  totalShare: number
  settledPaid: number
  settledReceived: number
  netBalance: number
}

export interface SuggestedSettlementTransfer {
  fromMemberId: string
  fromMemberName: string
  toMemberId: string
  toMemberName: string
  toMemberUpiId?: string | null
  amount: number
}

/**
 * Min-Cash-Flow Greedy Debt Simplification Engine.
 * Takes member net balances (sum == 0) and produces the minimum set of transfers
 * to settle everyone up.
 */
export function simplifyGroupDebts(
  balances: MemberNetStanding[],
): SuggestedSettlementTransfer[] {
  const creditors = balances
    .filter((b) => b.netBalance > 0)
    .map((b) => ({ ...b, remaining: b.netBalance }))
    .sort((a, b) => b.remaining - a.remaining)

  const debtors = balances
    .filter((b) => b.netBalance < 0)
    .map((b) => ({ ...b, remaining: Math.abs(b.netBalance) }))
    .sort((a, b) => b.remaining - a.remaining)

  const transfers: SuggestedSettlementTransfer[] = []
  let cIdx = 0
  let dIdx = 0

  while (cIdx < creditors.length && dIdx < debtors.length) {
    const creditor = creditors[cIdx]!
    const debtor = debtors[dIdx]!

    const transferAmount = Math.min(creditor.remaining, debtor.remaining)

    if (transferAmount > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        fromMemberName: debtor.displayName,
        toMemberId: creditor.memberId,
        toMemberName: creditor.displayName,
        toMemberUpiId: creditor.upiId,
        amount: transferAmount,
      })
    }

    creditor.remaining -= transferAmount
    debtor.remaining -= transferAmount

    if (creditor.remaining === 0) cIdx++
    if (debtor.remaining === 0) dIdx++
  }

  return transfers
}
