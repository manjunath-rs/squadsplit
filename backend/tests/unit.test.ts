import { describe, it, expect } from 'vitest'
import {
  calculateExpenseSplits,
  simplifyGroupDebts,
} from '../src/utils/splitEngine.js'
import { hashPassword, verifyPassword } from '../src/utils/password.js'
import { hashSessionToken } from '../src/utils/session.js'
import {
  isOutingPlanExpired,
  shouldAutoMoveToSettling,
} from '../src/utils/outingExpiration.js'
import {
  matchKnownFriend,
  type KnownFriendUserMap,
} from '../src/utils/friendLinking.js'
import {
  findRegisteredNameConflict,
  maskEmailAddress,
  type RegisteredCandidate,
} from '../src/utils/inviteMatch.js'
import {
  formatPaiseAmount,
  prepareNotificationRows,
} from '../src/utils/notifications.js'
import {
  emailRegisterSchema,
  guestAuthSchema,
  looksLikeEmail,
} from '../src/schemas/auth.js'
import {
  changeMyPasswordSchema,
  updateMyProfileSchema,
} from '../src/schemas/user.js'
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

describe('guest & display-name email protection and account schemas', () => {
  it('blocks email addresses from being entered as display names in guest, register, and profile schemas', () => {
    expect(looksLikeEmail('sarun.shiv@gmail.com')).toBe(true)
    expect(looksLikeEmail('Arun Shivananjappa')).toBe(false)
    expect(guestAuthSchema.safeParse({ name: 'sarun.shiv@gmail.com' }).success).toBe(false)
    expect(guestAuthSchema.safeParse({ name: 'Arun' }).success).toBe(true)
    expect(
      emailRegisterSchema.safeParse({
        name: 'sarun.shiv@gmail.com',
        email: 'sarun.shiv@gmail.com',
        password: 'password123',
      }).success,
    ).toBe(false)
    expect(updateMyProfileSchema.safeParse({ name: 'sarun.shiv@gmail.com' }).success).toBe(false)
  })

  it('validates display name and optional phone updates', () => {
    expect(
      updateMyProfileSchema.safeParse({ name: 'Manjunath', phone: '9620879594' }).success,
    ).toBe(true)
    expect(updateMyProfileSchema.safeParse({ name: 'Manjunath', phone: '' }).success).toBe(true)
    expect(updateMyProfileSchema.safeParse({ name: 'A' }).success).toBe(false)
  })

  it('requires matching password confirmation and minimum length', () => {
    expect(
      changeMyPasswordSchema.safeParse({
        currentPassword: 'oldpassword',
        newPassword: 'newpassword',
        confirmPassword: 'newpassword',
      }).success,
    ).toBe(true)

    expect(
      changeMyPasswordSchema.safeParse({
        currentPassword: 'oldpassword',
        newPassword: 'newpassword',
        confirmPassword: 'differentpassword',
      }).success,
    ).toBe(false)

    expect(
      changeMyPasswordSchema.safeParse({
        currentPassword: 'oldpassword',
        newPassword: '123',
        confirmPassword: '123',
      }).success,
    ).toBe(false)
  })
})

describe('matchKnownFriend', () => {
  const knownMap: KnownFriendUserMap = {
    byUserId: new Map([
      ['usr_priya', { userId: 'usr_priya', displayName: 'Priya Patel', upiId: 'priya@okicici' }],
      ['usr_rohan_1', { userId: 'usr_rohan_1', displayName: 'Rohan', upiId: null }],
      ['usr_rohan_2', { userId: 'usr_rohan_2', displayName: 'Rohan', upiId: null }],
    ]),
    byNormalizedName: new Map([
      ['priya patel', { userId: 'usr_priya', displayName: 'Priya Patel', upiId: 'priya@okicici' }],
    ]),
  }

  it('matches a verified frequent friend by explicit userId', () => {
    const matched = matchKnownFriend(
      { displayName: 'Rohan', userId: 'usr_rohan_2' },
      knownMap,
    )
    expect(matched?.userId).toBe('usr_rohan_2')
  })

  it('matches a verified frequent friend by unambiguous case-insensitive name', () => {
    const matched = matchKnownFriend({ displayName: '  priya patel  ' }, knownMap)
    expect(matched).toEqual({
      userId: 'usr_priya',
      displayName: 'Priya Patel',
      upiId: 'priya@okicici',
    })
  })

  it('refuses unknown stranger userIds not present in the co-member graph', () => {
    const matched = matchKnownFriend(
      { displayName: 'Stranger', userId: 'usr_stranger_999' },
      knownMap,
    )
    expect(matched).toBeNull()
  })

  it('leaves ambiguous names without explicit userId as unclaimed (null)', () => {
    const matched = matchKnownFriend({ displayName: 'Rohan' }, knownMap)
    expect(matched).toBeNull()
  })
})

describe('prepareNotificationRows & formatPaiseAmount', () => {
  it('filters out self-notifications and deduplicates identical recipient events', () => {
    let seq = 0
    const rows = prepareNotificationRows(
      [
        {
          userId: 'usr_aarav',
          actorUserId: 'usr_aarav',
          outingId: 'out_1',
          type: 'outing_invite',
          title: 'Self invite',
          body: 'Should be skipped',
          actionUrl: '/outings/out_1',
        },
        {
          userId: 'usr_priya',
          actorUserId: 'usr_aarav',
          outingId: 'out_1',
          type: 'outing_invite',
          title: 'Invited to Goa Trip',
          body: 'Aarav invited you.',
          actionUrl: '/outings/out_1',
        },
        {
          userId: 'usr_priya',
          actorUserId: 'usr_aarav',
          outingId: 'out_1',
          type: 'outing_invite',
          title: 'Invited to Goa Trip',
          body: 'Duplicate should be deduped.',
          actionUrl: '/outings/out_1',
        },
      ],
      () => `ntf_test_${++seq}`,
    )

    expect(rows).toHaveLength(1)
    expect(rows[0]).toEqual({
      id: 'ntf_test_1',
      userId: 'usr_priya',
      actorUserId: 'usr_aarav',
      outingId: 'out_1',
      type: 'outing_invite',
      title: 'Invited to Goa Trip',
      body: 'Aarav invited you.',
      actionUrl: '/outings/out_1',
      isRead: false,
    })
  })

  it('formats whole rupee amounts without trailing decimals and preserves paise when non-zero', () => {
    expect(formatPaiseAmount(240000, 'INR')).toBe('₹2,400')
    expect(formatPaiseAmount(15050, 'INR')).toBe('₹150.50')
  })
})

describe('maskEmailAddress & findRegisteredNameConflict', () => {
  const outingRegistered: RegisteredCandidate[] = [
    {
      userId: 'usr_aarav',
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      authProvider: 'email',
    },
    {
      userId: 'usr_guest_rohan',
      name: 'Rohan Verma',
      email: null,
      authProvider: 'guest',
    },
  ]

  const globalRegistered: RegisteredCandidate[] = [
    {
      userId: 'usr_priya',
      name: 'Priya Patel',
      email: 'priya@example.com',
      authProvider: 'email',
    },
  ]

  it('masks standard and short emails safely without exposing full address', () => {
    expect(maskEmailAddress('aarav@example.com')).toBe('aa***@example.com')
    expect(maskEmailAddress('ab@test.io')).toBe('a***@test.io')
    expect(maskEmailAddress(null)).toBeNull()
    expect(maskEmailAddress('invalid-email')).toBeNull()
  })

  it('detects exact and first-name conflicts for registered users while ignoring guests', () => {
    expect(
      findRegisteredNameConflict('aarav sharma', outingRegistered, globalRegistered),
    ).toEqual({
      matchedName: 'Aarav Sharma',
      maskedEmail: 'aa***@example.com',
    })
    expect(
      findRegisteredNameConflict('aarav', outingRegistered, globalRegistered),
    ).toEqual({
      matchedName: 'Aarav Sharma',
      maskedEmail: 'aa***@example.com',
    })
    expect(
      findRegisteredNameConflict('Priya Patel', outingRegistered, globalRegistered),
    ).toEqual({
      matchedName: 'Priya Patel',
      maskedEmail: 'pr***@example.com',
    })
    expect(
      findRegisteredNameConflict('Rohan Verma', outingRegistered, globalRegistered),
    ).toBeNull()
    expect(
      findRegisteredNameConflict('Brand New Friend', outingRegistered, globalRegistered),
    ).toBeNull()
  })
})

describe('isOutingPlanExpired & shouldAutoMoveToSettling', () => {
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
