import { describe, expect, it } from 'vitest'
import {
  changeMyPasswordSchema,
  createExpenseSchema,
  createOutingSchema,
  createPollSchema,
  createSettlementSchema,
  emailRegisterSchema,
  guestAuthSchema,
  looksLikeEmail,
  markNotificationsReadSchema,
  updateMyProfileSchema,
} from '../src/schemas/index.js'

describe('shared Zod schemas', () => {
  it('blocks email addresses from being used as display names', () => {
    expect(looksLikeEmail('alex@example.com')).toBe(true)
    expect(looksLikeEmail('Alex Kumar')).toBe(false)

    expect(guestAuthSchema.safeParse({ name: 'alex@example.com' }).success).toBe(false)
    expect(guestAuthSchema.safeParse({ name: 'Alex' }).success).toBe(true)
    expect(
      emailRegisterSchema.safeParse({
        name: 'alex@example.com',
        email: 'alex@example.com',
        password: 'password123',
      }).success,
    ).toBe(false)
    expect(updateMyProfileSchema.safeParse({ name: 'alex@example.com' }).success).toBe(false)
  })

  it('validates password change confirmation', () => {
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
        confirmPassword: 'mismatch',
      }).success,
    ).toBe(false)
  })

  it('enforces exact payer and split sums on createExpenseSchema', () => {
    const valid = createExpenseSchema.safeParse({
      title: 'Team Dinner',
      totalAmount: 10000,
      payers: [{ memberId: 'm1', amountPaid: 10000 }],
      splits: [
        { memberId: 'm1', amountOwed: 5000 },
        { memberId: 'm2', amountOwed: 5000 },
      ],
    })
    expect(valid.success).toBe(true)

    const payerMismatch = createExpenseSchema.safeParse({
      title: 'Team Dinner',
      totalAmount: 10000,
      payers: [{ memberId: 'm1', amountPaid: 9000 }],
      splits: [{ memberId: 'm1', amountOwed: 10000 }],
    })
    expect(payerMismatch.success).toBe(false)

    const splitMismatch = createExpenseSchema.safeParse({
      title: 'Team Dinner',
      totalAmount: 10000,
      payers: [{ memberId: 'm1', amountPaid: 10000 }],
      splits: [
        { memberId: 'm1', amountOwed: 4000 },
        { memberId: 'm2', amountOwed: 5000 },
      ],
    })
    expect(splitMismatch.success).toBe(false)
  })

  it('rejects self-settlements in createSettlementSchema', () => {
    expect(
      createSettlementSchema.safeParse({
        fromMemberId: 'm1',
        toMemberId: 'm1',
        amount: 5000,
      }).success,
    ).toBe(false)

    expect(
      createSettlementSchema.safeParse({
        fromMemberId: 'm1',
        toMemberId: 'm2',
        amount: 5000,
      }).success,
    ).toBe(true)
  })

  it('applies defaults on createOutingSchema, createPollSchema, and markNotificationsReadSchema', () => {
    const outing = createOutingSchema.parse({ title: 'Goa Trip' })
    expect(outing.category).toBe('outing')
    expect(outing.currency).toBe('INR')
    expect(outing.joinPolicy).toBe('require_approval')
    expect(outing.createRsvpPoll).toBe(true)

    const poll = createPollSchema.parse({
      title: 'Where to eat?',
      options: ['Pizza', 'Biryani'],
    })
    expect(poll.pollType).toBe('venue')
    expect(poll.allowMultiple).toBe(false)

    expect(markNotificationsReadSchema.safeParse({ markAll: true }).success).toBe(true)
  })
})
