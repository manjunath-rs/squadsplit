export interface PayerFilterOption {
  memberId: string
  displayName: string
  isMe: boolean
  paidCount: number
}

export function buildPayerFilterOptions(
  members: ReadonlyArray<{ id: string; displayName: string }>,
  expenses: ReadonlyArray<{ payers: ReadonlyArray<{ memberId: string }> }>,
  myMemberId?: string | null,
): PayerFilterOption[] {
  const paidCounts = new Map<string, number>()
  for (const exp of expenses) {
    const seenInExpense = new Set<string>()
    for (const payer of exp.payers) {
      if (!seenInExpense.has(payer.memberId)) {
        seenInExpense.add(payer.memberId)
        paidCounts.set(payer.memberId, (paidCounts.get(payer.memberId) || 0) + 1)
      }
    }
  }

  const memberMap = new Map<string, string>()
  for (const m of members) {
    memberMap.set(m.id, m.displayName)
  }
  for (const memberId of paidCounts.keys()) {
    if (!memberMap.has(memberId)) {
      memberMap.set(memberId, 'Unknown')
    }
  }

  return Array.from(memberMap.entries())
    .map(([memberId, displayName]) => ({
      memberId,
      displayName,
      isMe: Boolean(myMemberId && memberId === myMemberId),
      paidCount: paidCounts.get(memberId) || 0,
    }))
    .sort((a, b) =>
      a.displayName.localeCompare(b.displayName, undefined, {
        sensitivity: 'base',
      }),
    )
}

export function filterExpenses<
  T extends {
    category: string
    payers: ReadonlyArray<{ memberId: string }>
  },
>(
  expenses: readonly T[],
  filters: {
    category: string
    payerMemberId: string
  },
): T[] {
  return expenses.filter((exp) => {
    if (filters.category !== 'all' && exp.category !== filters.category) {
      return false
    }
    if (
      filters.payerMemberId !== 'all' &&
      !exp.payers.some((p) => p.memberId === filters.payerMemberId)
    ) {
      return false
    }
    return true
  })
}

export function calculatePayerTotalPaise(
  expenses: ReadonlyArray<{
    payers: ReadonlyArray<{ memberId: string; amountPaid: number }>
  }>,
  payerMemberId: string,
): number {
  if (payerMemberId === 'all') return 0
  return expenses.reduce((sum, exp) => {
    const paidByPerson = exp.payers
      .filter((p) => p.memberId === payerMemberId)
      .reduce((acc, p) => acc + p.amountPaid, 0)
    return sum + paidByPerson
  }, 0)
}
