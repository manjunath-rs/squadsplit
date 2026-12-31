import { describe, expect, it } from 'vitest'
import {
  isOutingPlanExpired,
  shouldAutoMoveToSettling,
} from '../src/utils/outingExpiration.js'

describe('outingExpiration utils', () => {
  const fixedNow = new Date('2026-06-15T15:00:00.000Z')

  it('expires restaurant plans immediately after eventDate passes', () => {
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

  it('expires trips only after end-of-day of endDate (or eventDate)', () => {
    const localMidday = new Date(2026, 5, 15, 12, 0, 0)
    const yesterday = new Date(2026, 5, 14, 12, 0, 0).toISOString()
    const today = new Date(2026, 5, 15, 9, 0, 0).toISOString()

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
  })

  it('returns false for null, invalid dates, non-planning status, or outings with expenses', () => {
    expect(isOutingPlanExpired(null, { now: fixedNow })).toBe(false)
    expect(
      isOutingPlanExpired(
        { category: 'restaurant', status: 'planning', eventDate: 'not-a-date' },
        { now: fixedNow },
      ),
    ).toBe(false)
    expect(
      isOutingPlanExpired(
        { category: 'restaurant', status: 'active', eventDate: '2026-06-01T12:00:00.000Z' },
        { now: fixedNow },
      ),
    ).toBe(false)
    expect(
      isOutingPlanExpired(
        { category: 'restaurant', status: 'planning', eventDate: '2026-06-01T12:00:00.000Z' },
        { hasExpenses: true, now: fixedNow },
      ),
    ).toBe(false)
  })

  it('auto-moves active outings with expenses to settling after end-of-day', () => {
    const trip = {
      category: 'trip',
      status: 'active',
      eventDate: '2026-12-17T12:00:00.000Z',
      endDate: '2026-12-20T12:00:00.000Z',
    }

    expect(
      shouldAutoMoveToSettling(trip, {
        hasExpenses: true,
        now: new Date('2026-12-20T18:00:00.000Z'),
      }),
    ).toBe(false)

    expect(
      shouldAutoMoveToSettling(trip, {
        hasExpenses: true,
        now: new Date('2026-12-21T06:00:00.000Z'),
      }),
    ).toBe(true)

    expect(
      shouldAutoMoveToSettling(trip, {
        hasExpenses: false,
        now: new Date('2026-12-22T06:00:00.000Z'),
      }),
    ).toBe(false)
  })
})
