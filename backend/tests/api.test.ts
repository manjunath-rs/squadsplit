import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import request from 'supertest'
import { eq, inArray } from 'drizzle-orm'
import { createApp } from '../src/app.js'
import { db, pool, schema, ensureSchemaExtensions } from '../src/db/index.js'

const app = createApp()

let dbAvailable = false
const createdUserIds: string[] = []
const createdOutingIds: string[] = []

beforeAll(async () => {
  try {
    await pool.query('SELECT 1')
    await ensureSchemaExtensions()
    dbAvailable = true
  } catch {
    dbAvailable = false
  }
})

afterAll(async () => {
  if (dbAvailable) {
    try {
      for (const outingId of createdOutingIds) {
        await db.delete(schema.outings).where(eq(schema.outings.id, outingId))
      }
      if (createdUserIds.length > 0) {
        await db.delete(schema.users).where(inArray(schema.users.id, createdUserIds))
      }
    } catch {
      // Ignore cleanup errors
    }
  }
  await pool.end()
})

describe('Express 5 core endpoints (no DB required)', () => {
  it('GET /api/health reports database connectivity status', async () => {
    const res = await request(app).get('/api/health')
    expect(res.body.service).toBe('squadsplit-backend')
    if (dbAvailable) {
      expect(res.status).toBe(200)
      expect(res.body.status).toBe('ok')
      expect(res.body.database).toBe('connected')
    } else {
      expect(res.status).toBe(503)
      expect(res.body.status).toBe('error')
      expect(res.body.database).toBe('disconnected')
    }
  })

  it('returns 404 JSON on unknown route', async () => {
    const res = await request(app).get('/api/does-not-exist')
    expect(res.status).toBe(404)
    expect(res.body.statusCode).toBe(404)
  })

  it('validates payloads with Zod and returns 400 on invalid input', async () => {
    const res = await request(app).post('/api/auth/guest').send({ name: 'A' })
    expect(res.status).toBe(400)
    expect(res.body.statusCode).toBe(400)
    expect(res.body.issues).toBeDefined()

    const emailAsNameRes = await request(app)
      .post('/api/auth/guest')
      .send({ name: 'test@example.com' })
    expect(emailAsNameRes.status).toBe(400)
  })

  it('returns 401 when creating an outing or viewing account without authentication', async () => {
    const res = await request(app).post('/api/outings').send({
      title: 'Unauthorized Trip',
      category: 'trip',
    })
    expect(res.status).toBe(401)
    expect(res.body.statusCode).toBe(401)

    const accountRes = await request(app).get('/api/account/me')
    expect(accountRes.status).toBe(401)
  })
})

describe('End-to-end PostgreSQL API flows', () => {
  it('supports guest auth (cookie + bearer), upgrade to email, account profile/password, check-email, outing flow, join claim, polls, expense edit, notifications, balances, settlements, and logout', async () => {
    if (!dbAvailable) {
      console.warn('Skipping DB integration test: PostgreSQL is not reachable.')
      return
    }

    // 1. Quick Guest Sign-In (receives HTTP-only cookie + Bearer token)
    const guestRes = await request(app)
      .post('/api/auth/guest')
      .send({ name: 'Test Organizer' })
    expect(guestRes.status).toBe(201)
    expect(guestRes.body.user.authProvider).toBe('guest')
    expect(guestRes.body.token).toBeTruthy()
    expect(guestRes.headers['set-cookie']).toBeDefined()

    const organizerUserId = guestRes.body.user.id as string
    const organizerToken = guestRes.body.token as string
    const organizerCookie = guestRes.headers['set-cookie']!
    createdUserIds.push(organizerUserId)

    // 2. Verify GET /api/auth/me works with BOTH Bearer token and Cookie
    const meBearer = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${organizerToken}`)
    expect(meBearer.status).toBe(200)
    expect(meBearer.body.user.id).toBe(organizerUserId)

    const meCookie = await request(app)
      .get('/api/auth/me')
      .set('Cookie', organizerCookie)
    expect(meCookie.status).toBe(200)
    expect(meCookie.body.user.id).toBe(organizerUserId)

    // 3. In-place Guest -> Email upgrade preserves users.id immediately!
    const uniqueEmail = `org_${Date.now()}@example.com`
    const checkBeforeRes = await request(app)
      .post('/api/auth/check-email')
      .send({ email: uniqueEmail })
    expect(checkBeforeRes.status).toBe(200)
    expect(checkBeforeRes.body.exists).toBe(false)

    const upgradeRes = await request(app)
      .post('/api/auth/register')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        name: 'Test Organizer',
        email: uniqueEmail,
        password: 'password123',
      })
    expect(upgradeRes.status).toBe(200)
    expect(upgradeRes.body.upgradedFromGuest).toBe(true)
    expect(upgradeRes.body.user.id).toBe(organizerUserId)
    expect(upgradeRes.body.user.authProvider).toBe('email')

    const checkAfterRes = await request(app)
      .post('/api/auth/check-email')
      .send({ email: uniqueEmail.toUpperCase() })
    expect(checkAfterRes.status).toBe(200)
    expect(checkAfterRes.body).toEqual({
      exists: true,
      authProvider: 'email',
      hasPassword: true,
    })

    // Account profile & password endpoints
    const accountMeRes = await request(app)
      .get('/api/account/me')
      .set('Authorization', `Bearer ${organizerToken}`)
    expect(accountMeRes.status).toBe(200)
    expect(accountMeRes.body.user.hasPassword).toBe(true)

    const updateProfileRes = await request(app)
      .patch('/api/account/profile')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ name: 'Test Organizer', phone: '9876543210' })
    expect(updateProfileRes.status).toBe(200)
    expect(updateProfileRes.body.user.phone).toBe('9876543210')

    const changePwdRes = await request(app)
      .post('/api/account/password')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        currentPassword: 'password123',
        newPassword: 'newpassword123',
        confirmPassword: 'newpassword123',
      })
    expect(changePwdRes.status).toBe(200)
    expect(changePwdRes.body.updated).toBe(true)

    // 4. Create an outing with a placeholder member ("Rahul") + RSVP poll
    const outingRes = await request(app)
      .post('/api/outings')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: 'Goa Express Integration Test',
        category: 'trip',
        currency: 'INR',
        joinPolicy: 'auto_approve',
        createRsvpPoll: true,
        initialMembers: ['Rahul'],
      })
    expect(outingRes.status).toBe(201)
    const outing = outingRes.body.outing
    createdOutingIds.push(outing.id)

    // 5. Public invite preview shows unclaimed placeholder "Rahul"
    const previewRes = await request(app).get(`/api/join/${outing.inviteCode}`)
    expect(previewRes.status).toBe(200)
    expect(previewRes.body.unclaimedMembers).toHaveLength(1)
    const rahulPlaceholderId = previewRes.body.unclaimedMembers[0].id as string

    // 5b. Unauthenticated join with registered organizer's name triggers 409 conflict
    const conflictRes = await request(app)
      .post(`/api/join/${outing.inviteCode}`)
      .send({ guestName: 'Test Organizer' })
    expect(conflictRes.status).toBe(409)
    expect(conflictRes.body.data?.requiresSignIn).toBe(true)

    // 6. Friend opens invite link and claims Rahul's slot (auto-creates Quick Guest + returns token)
    const joinRes = await request(app)
      .post(`/api/join/${outing.inviteCode}`)
      .send({
        claimMemberId: rahulPlaceholderId,
        rsvpStatus: 'going',
      })
    expect(joinRes.status).toBe(200)
    expect(joinRes.body.claimedExisting).toBe(true)
    expect(joinRes.body.outingStatus).toBe('active')
    expect(joinRes.body.token).toBeTruthy()
    const rahulToken = joinRes.body.token as string
    createdUserIds.push(joinRes.body.member.userId)

    // 7. Fetch full outing hub to get member IDs & poll
    const hubRes = await request(app)
      .get(`/api/outings/${outing.id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
    expect(hubRes.status).toBe(200)
    const organizerMemberId = hubRes.body.myMember.id as string
    const rsvpPoll = hubRes.body.polls[0]
    expect(rsvpPoll.options).toHaveLength(3)

    // 8. Rahul votes "Maybe" on RSVP poll
    const maybeOption = rsvpPoll.options.find((o: { label: string }) => o.label === 'Maybe')
    const voteRes = await request(app)
      .post(`/api/polls/${rsvpPoll.id}/vote`)
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ optionIds: [maybeOption.id] })
    expect(voteRes.status).toBe(200)

    // 9. Organizer logs an expense of ₹1,000 (100000 paise) split equally between Organizer & Rahul
    const expenseRes = await request(app)
      .post(`/api/outings/${outing.id}/expenses`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: 'Beach Shack Dinner',
        category: 'food',
        totalAmount: 100000,
        splitType: 'equal',
        payers: [{ memberId: organizerMemberId, amountPaid: 100000 }],
        splits: [
          { memberId: organizerMemberId, amountOwed: 50000 },
          { memberId: rahulPlaceholderId, amountOwed: 50000 },
        ],
      })
    expect(expenseRes.status).toBe(201)
    const expenseId = expenseRes.body.expense.id as string

    // 9b. Edit expense via PATCH /api/outings/:id/expenses/:expenseId
    const editExpenseRes = await request(app)
      .patch(`/api/outings/${outing.id}/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: 'Beach Shack Dinner (Updated)',
        category: 'food',
        totalAmount: 100000,
        splitType: 'equal',
        payers: [{ memberId: organizerMemberId, amountPaid: 100000 }],
        splits: [
          { memberId: organizerMemberId, amountOwed: 50000 },
          { memberId: rahulPlaceholderId, amountOwed: 50000 },
        ],
      })
    expect(editExpenseRes.status).toBe(200)
    expect(editExpenseRes.body.expense.title).toBe('Beach Shack Dinner (Updated)')

    // 9c. Rahul received an in-app notification for the expense and can mark all read
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${rahulToken}`)
    expect(notifRes.status).toBe(200)
    expect(notifRes.body.unreadCount).toBeGreaterThanOrEqual(1)

    const markReadRes = await request(app)
      .patch('/api/notifications/read')
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({ markAll: true })
    expect(markReadRes.status).toBe(200)
    expect(markReadRes.body.markedAll).toBe(true)

    // 10. Balances show Rahul owes Organizer ₹500 (50000 paise)
    const balancesRes = await request(app)
      .get(`/api/outings/${outing.id}/balances`)
      .set('Authorization', `Bearer ${organizerToken}`)
    expect(balancesRes.status).toBe(200)
    expect(balancesRes.body.suggestedSettlements).toHaveLength(1)
    expect(balancesRes.body.suggestedSettlements[0]).toMatchObject({
      fromMemberId: rahulPlaceholderId,
      toMemberId: organizerMemberId,
      amount: 50000,
    })

    // 11. Rahul records settlement payment -> Organizer confirms -> outing moves to 'completed'
    const settleRes = await request(app)
      .post(`/api/outings/${outing.id}/settlements`)
      .set('Authorization', `Bearer ${rahulToken}`)
      .send({
        fromMemberId: rahulPlaceholderId,
        toMemberId: organizerMemberId,
        amount: 50000,
        paymentMethod: 'upi',
        note: 'Paid via GPay',
      })
    expect(settleRes.status).toBe(201)
    expect(settleRes.body.settlement.status).toBe('pending_confirmation')

    const confirmRes = await request(app)
      .patch(`/api/outings/${outing.id}/settlements/${settleRes.body.settlement.id}`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ status: 'confirmed' })
    expect(confirmRes.status).toBe(200)
    expect(confirmRes.body.settlement.status).toBe('confirmed')
    expect(confirmRes.body.outingStatus).toBe('completed')

    // 12. Frequent friends lists Rahul and supports ?toggleStar=rahul
    const friendsRes = await request(app)
      .get('/api/friends?toggleStar=rahul')
      .set('Authorization', `Bearer ${organizerToken}`)
    expect(friendsRes.status).toBe(200)
    expect(
      friendsRes.body.friends.some(
        (f: { key: string; isStarred: boolean }) => f.key === 'rahul' && f.isStarred,
      ),
    ).toBe(true)

    // 13. Logout revokes session token immediately
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${organizerToken}`)
    expect(logoutRes.status).toBe(200)

    const meAfterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${organizerToken}`)
    expect(meAfterLogout.body.user).toBeNull()
  })

  it('rejects expense creation with 403 for expired planning outings and allows it after rescheduling', async () => {
    if (!dbAvailable) {
      console.warn('Skipping DB integration test: PostgreSQL is not reachable.')
      return
    }

    const guestRes = await request(app)
      .post('/api/auth/guest')
      .send({ name: 'Expired Plan Organizer' })
    expect(guestRes.status).toBe(201)
    const token = guestRes.body.token as string
    createdUserIds.push(guestRes.body.user.id as string)

    const pastDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
    const outingRes = await request(app)
      .post('/api/outings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Past Dinner Plan',
        category: 'restaurant',
        eventDate: pastDate,
      })
    expect(outingRes.status).toBe(201)
    const outingId = outingRes.body.outing.id as string
    createdOutingIds.push(outingId)

    const detailRes = await request(app)
      .get(`/api/outings/${outingId}`)
      .set('Authorization', `Bearer ${token}`)
    expect(detailRes.status).toBe(200)
    const organizerMemberId = detailRes.body.myMember.id as string

    // Attempting to add an expense while expired returns 403
    const blockedRes = await request(app)
      .post(`/api/outings/${outingId}/expenses`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Blocked Dinner Bill',
        category: 'food',
        totalAmount: 50000,
        splitType: 'equal',
        payers: [{ memberId: organizerMemberId, amountPaid: 50000 }],
        splits: [{ memberId: organizerMemberId, amountOwed: 50000 }],
      })
    expect(blockedRes.status).toBe(403)
    expect(blockedRes.body.statusMessage).toMatch(/expired/i)

    // Reschedule outing to a future date -> adding an expense succeeds
    const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
    const rescheduleRes = await request(app)
      .patch(`/api/outings/${outingId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ eventDate: futureDate })
    expect(rescheduleRes.status).toBe(200)

    const allowedRes = await request(app)
      .post(`/api/outings/${outingId}/expenses`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Rescheduled Dinner Bill',
        category: 'food',
        totalAmount: 50000,
        splitType: 'equal',
        payers: [{ memberId: organizerMemberId, amountPaid: 50000 }],
        splits: [{ memberId: organizerMemberId, amountOwed: 50000 }],
      })
    expect(allowedRes.status).toBe(201)
  })
})
