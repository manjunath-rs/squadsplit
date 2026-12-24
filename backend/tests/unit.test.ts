import { describe, it, expect } from 'vitest'
import {
  calculateExpenseSplits,
  simplifyGroupDebts,
} from '../src/utils/splitEngine.js'
import { hashPassword, verifyPassword } from '../src/utils/password.js'
import { hashSessionToken } from '../src/utils/session.js'
import { isOutingPlanExpired } from '../src/utils/outingExpiration.js'
import { AuthView, ErrorView } from '../src/views/index.js'

describe('splitEngine', () => {
  it('distributes equal split remainder deterministically with zero drift', () => {
    const splits = calculateExpenseSplits(10000, 'equal', [
      { memberId: 'm1' },
      { memberId: 'm2' },
      { memberId: 'm3' },
    ])
    expect(splits.map((s) => s.amountOwed)).toEqual([3334, 3333, 3333])
    expect(splits.reduce((acc, s) => acc + s.amountOwed, 0)).toBe(10000)
  })

  it('calculates percentage and share splits accurately', () => {
    const splits = calculateExpenseSplits(1000, 'shares', [
      { memberId: 'm1', value: 2 },
      { memberId: 'm2', value: 1 },
    ])
    expect(splits.map((s) => s.amountOwed)).toEqual([667, 333])
    expect(splits.reduce((acc, s) => acc + s.amountOwed, 0)).toBe(1000)
  })

  it('simplifies circular debts to minimum transfers', () => {
    const transfers = simplifyGroupDebts([
      {
        memberId: 'm1',
        displayName: 'Alice',
        totalPaid: 150000,
        totalShare: 50000,
        settledPaid: 0,
        settledReceived: 0,
        netBalance: 100000,
      },
      {
        memberId: 'm2',
        displayName: 'Bob',
        totalPaid: 0,
        totalShare: 50000,
        settledPaid: 0,
        settledReceived: 0,
        netBalance: -50000,
      },
      {
        memberId: 'm3',
        displayName: 'Charlie',
        totalPaid: 0,
        totalShare: 50000,
        settledPaid: 0,
        settledReceived: 0,
        netBalance: -50000,
      },
    ])

    expect(transfers).toHaveLength(2)
    expect(transfers.reduce((sum, t) => sum + t.amount, 0)).toBe(100000)
    expect(transfers.every((t) => t.toMemberId === 'm1')).toBe(true)
  })
})

describe('password & session utils', () => {
  it('hashes and verifies passwords with AdonisJS Scrypt format', async () => {
    const hash = await hashPassword('supersecret123')
    expect(hash).toContain('$scrypt$')
    expect(await verifyPassword(hash, 'supersecret123')).toBe(true)
    expect(await verifyPassword(hash, 'wrongpassword')).toBe(false)
  })

  it('deterministically hashes opaque session tokens with SHA-256', () => {
    const h1 = hashSessionToken('abc123')
    const h2 = hashSessionToken('abc123')
    const h3 = hashSessionToken('xyz789')
    expect(h1).toHaveLength(64)
    expect(h1).toBe(h2)
    expect(h1).not.toBe(h3)
  })
})

describe('JSON view presenters', () => {
  it('AuthView.renderSessionUser strips sensitive passwordHash fields', () => {
    const presented = AuthView.renderSessionUser({
      id: 'usr_123',
      name: 'Arjun',
      email: 'arjun@example.com',
      passwordHash: '$scrypt$secret_hash',
      phone: null,
      avatarUrl: null,
      authProvider: 'email',
      createdAt: new Date(),
    })

    expect(presented).toEqual({
      id: 'usr_123',
      name: 'Arjun',
      email: 'arjun@example.com',
      phone: null,
      avatarUrl: null,
      authProvider: 'email',
    })
    expect('passwordHash' in presented).toBe(false)
  })

  it('ErrorView.renderErrorResponse formats consistent error envelopes', () => {
    expect(ErrorView.renderErrorResponse(404, 'Not found')).toEqual({
      statusCode: 404,
      statusMessage: 'Not found',
    })
  })
})

describe('isOutingPlanExpired', () => {
  const fixedNow = new Date('2026-06-15T15:00:00.000Z')

  it('expires restaurant plans once the eventDate timestamp has passed', () => {
    expect(
      isOutingPlanExpired(
        {
          category: 'restaurant',
          status: 'planning',
          eventDate: '2026-06-15T14:59:00.000Z',
        },
        { now: fixedNow },
      ),
    ).toBe(true)

    expect(
      isOutingPlanExpired(
        {
          category: 'restaurant',
          status: 'planning',
          eventDate: '2026-06-15T16:00:00.000Z',
        },
        { now: fixedNow },
      ),
    ).toBe(false)
  })

  it('expires trips only after the end of endDate (or eventDate if no endDate)', () => {
    const localMidday = new Date(2026, 5, 15, 12, 0, 0)
    const yesterday = new Date(2026, 5, 14, 12, 0, 0).toISOString()
    const today = new Date(2026, 5, 15, 9, 0, 0).toISOString()
    const tomorrow = new Date(2026, 5, 16, 12, 0, 0).toISOString()

    expect(
      isOutingPlanExpired(
        { category: 'trip', status: 'planning', eventDate: yesterday, endDate: yesterday },
        { now: localMidday },
      ),
    ).toBe(true)

    expect(
      isOutingPlanExpired(
        { category: 'trip', status: 'planning', eventDate: yesterday, endDate: today },
        { now: localMidday },
      ),
    ).toBe(false)

    expect(
      isOutingPlanExpired(
        { category: 'trip', status: 'planning', eventDate: yesterday, endDate: tomorrow },
        { now: localMidday },
      ),
    ).toBe(false)
  })

  it('does not mark active, settling, completed, undated, or expense-bearing outings as expired', () => {
    const pastDate = '2026-06-01T12:00:00.000Z'

    expect(
      isOutingPlanExpired(
        { category: 'restaurant', status: 'active', eventDate: pastDate },
        { now: fixedNow },
      ),
    ).toBe(false)

    expect(
      isOutingPlanExpired(
        { category: 'restaurant', status: 'settling', eventDate: pastDate },
        { now: fixedNow },
      ),
    ).toBe(false)

    expect(
      isOutingPlanExpired(
        { category: 'restaurant', status: 'completed', eventDate: pastDate },
        { now: fixedNow },
      ),
    ).toBe(false)

    expect(
      isOutingPlanExpired(
        { category: 'restaurant', status: 'planning', eventDate: null },
        { now: fixedNow },
      ),
    ).toBe(false)

    expect(
      isOutingPlanExpired(
        { category: 'restaurant', status: 'planning', eventDate: pastDate },
        { hasExpenses: true, now: fixedNow },
      ),
    ).toBe(false)
  })
})
