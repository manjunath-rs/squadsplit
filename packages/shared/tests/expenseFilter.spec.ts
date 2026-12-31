import { describe, expect, it } from 'vitest'
import {
  buildPayerFilterOptions,
  calculatePayerTotalPaise,
  filterExpenses,
} from '../src/utils/expenseFilter.js'

describe('expenseFilter utils', () => {
  const members = [
    { id: 'm2', displayName: 'Rohan' },
    { id: 'm1', displayName: 'Aarav' },
    { id: 'm3', displayName: 'priya' },
  ]

  const expenses = [
    {
      id: 'e1',
      category: 'food',
      payers: [
        { memberId: 'm1', amountPaid: 10000 },
        { memberId: 'm1', amountPaid: 5000 }, // duplicate payer entry in same expense
      ],
    },
    {
      id: 'e2',
      category: 'travel',
      payers: [
        { memberId: 'm1', amountPaid: 20000 },
        { memberId: 'm2', amountPaid: 30000 },
      ],
    },
    {
      id: 'e3',
      category: 'food',
      payers: [{ memberId: 'm_ghost', amountPaid: 7500 }],
    },
  ]

  it('builds case-insensitively sorted payer options with deduplicated counts and unknown fallback', () => {
    const options = buildPayerFilterOptions(members, expenses, 'm2')
    expect(options).toEqual([
      { memberId: 'm1', displayName: 'Aarav', isMe: false, paidCount: 2 },
      { memberId: 'm3', displayName: 'priya', isMe: false, paidCount: 0 },
      { memberId: 'm2', displayName: 'Rohan', isMe: true, paidCount: 1 },
      { memberId: 'm_ghost', displayName: 'Unknown', isMe: false, paidCount: 1 },
    ])
  })

  it('filters expenses by category and payer', () => {
    expect(
      filterExpenses(expenses, { category: 'all', payerMemberId: 'all' }).map((e) => e.id),
    ).toEqual(['e1', 'e2', 'e3'])

    expect(
      filterExpenses(expenses, { category: 'food', payerMemberId: 'all' }).map((e) => e.id),
    ).toEqual(['e1', 'e3'])

    expect(
      filterExpenses(expenses, { category: 'all', payerMemberId: 'm1' }).map((e) => e.id),
    ).toEqual(['e1', 'e2'])

    expect(
      filterExpenses(expenses, { category: 'food', payerMemberId: 'm1' }).map((e) => e.id),
    ).toEqual(['e1'])
  })

  it('calculates total paise paid by a specific payer and returns 0 for all', () => {
    expect(calculatePayerTotalPaise(expenses, 'all')).toBe(0)
    expect(calculatePayerTotalPaise(expenses, 'm1')).toBe(35000)
    expect(calculatePayerTotalPaise(expenses, 'm2')).toBe(30000)
    expect(calculatePayerTotalPaise(expenses, 'm3')).toBe(0)
  })
})
