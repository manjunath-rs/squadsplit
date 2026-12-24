import 'dotenv/config'
import { db, pool, schema, ensureSchemaExtensions } from './index.js'
import { hashPassword } from '../utils/password.js'

async function seed() {
  await ensureSchemaExtensions()

  console.log('Seeding sample data into squad-split database...')

  const passwordHash = await hashPassword('password123')

  // 1. Demo Users
  await db
    .insert(schema.users)
    .values([
      {
        id: 'usr_demo_aarav',
        name: 'Aarav Sharma',
        email: 'aarav@example.com',
        passwordHash,
        phone: '+91 9876543210',
        authProvider: 'email',
      },
      {
        id: 'usr_demo_priya',
        name: 'Priya Patel',
        email: 'priya@example.com',
        passwordHash,
        phone: '+91 9876543211',
        authProvider: 'email',
      },
      {
        id: 'usr_demo_rohan',
        name: 'Rohan Verma',
        email: null,
        passwordHash: null,
        phone: '+91 9876543212',
        authProvider: 'guest',
      },
    ])
    .onConflictDoNothing()

  // 2. Sample Outings (Active Trip, Upcoming Planning Dinner, Settling Trek)
  await db
    .insert(schema.outings)
    .values([
      {
        id: 'out_demo_goa2026',
        title: 'Goa Weekend Getaway',
        description:
          'Beach shacks, water sports, scooter rides, and sunset dinner in North Goa!',
        category: 'trip',
        travelMode: 'flight',
        location: 'Anjuna & Vagator, Goa',
        eventDate: new Date('2026-12-26T10:00:00Z'),
        endDate: new Date('2026-12-28T18:00:00Z'),
        currency: 'INR',
        estimatedBudget: 2500000, // ₹25,000.00
        organizerId: 'usr_demo_aarav',
        inviteCode: 'GOA2026X',
        joinPolicy: 'auto_approve',
        inviteEnabled: true,
        status: 'active',
      },
      {
        id: 'out_demo_dinner',
        title: 'Friday Craft Beer & Pizza Night',
        description:
          'Catching up over wood-fired pizzas and craft beers this Friday evening.',
        category: 'restaurant',
        location: 'Indiranagar, Bengaluru',
        eventDate: new Date('2026-12-30T14:30:00Z'),
        currency: 'INR',
        estimatedBudget: 600000, // ₹6,000.00
        organizerId: 'usr_demo_priya',
        inviteCode: 'PIZZA99X',
        joinPolicy: 'auto_approve',
        inviteEnabled: true,
        status: 'planning',
      },
      {
        id: 'out_demo_coorg',
        title: 'Coorg Coffee Estate Trek',
        description:
          '2-day misty mountain trek, waterfall visit, and estate homestay bonfire.',
        category: 'outing',
        location: 'Madikeri, Coorg',
        eventDate: new Date('2026-12-10T06:00:00Z'),
        currency: 'INR',
        estimatedBudget: 1200000, // ₹12,000.00
        organizerId: 'usr_demo_aarav',
        inviteCode: 'COORG26X',
        joinPolicy: 'require_approval',
        inviteEnabled: true,
        status: 'settling',
      },
    ])
    .onConflictDoNothing()

  // 3. Outing Members
  await db
    .insert(schema.outingMembers)
    .values([
      // Goa Weekend Getaway
      {
        id: 'mem_demo_aarav',
        outingId: 'out_demo_goa2026',
        userId: 'usr_demo_aarav',
        displayName: 'Aarav Sharma',
        upiId: 'aarav@okaxis',
        role: 'organizer',
        joinStatus: 'joined',
        rsvpStatus: 'going',
      },
      {
        id: 'mem_demo_priya',
        outingId: 'out_demo_goa2026',
        userId: 'usr_demo_priya',
        displayName: 'Priya Patel',
        upiId: 'priya@okicici',
        role: 'member',
        joinStatus: 'joined',
        rsvpStatus: 'going',
      },
      {
        id: 'mem_demo_rohan',
        outingId: 'out_demo_goa2026',
        userId: 'usr_demo_rohan',
        displayName: 'Rohan Verma',
        upiId: 'rohan@ybl',
        role: 'member',
        joinStatus: 'joined',
        rsvpStatus: 'going',
      },
      {
        id: 'mem_demo_kabir',
        outingId: 'out_demo_goa2026',
        userId: null,
        displayName: 'Kabir (Unclaimed)',
        upiId: null,
        role: 'member',
        joinStatus: 'unclaimed',
        rsvpStatus: 'pending',
      },
      {
        id: 'mem_demo_sneha',
        outingId: 'out_demo_goa2026',
        userId: null,
        displayName: 'Sneha Nair',
        upiId: 'sneha@okhdfcbank',
        role: 'member',
        joinStatus: 'pending_approval',
        rsvpStatus: 'maybe',
      },

      // Friday Craft Beer & Pizza Night
      {
        id: 'mem_dinner_priya',
        outingId: 'out_demo_dinner',
        userId: 'usr_demo_priya',
        displayName: 'Priya Patel',
        upiId: 'priya@okicici',
        role: 'organizer',
        joinStatus: 'joined',
        rsvpStatus: 'going',
      },
      {
        id: 'mem_dinner_aarav',
        outingId: 'out_demo_dinner',
        userId: 'usr_demo_aarav',
        displayName: 'Aarav Sharma',
        upiId: 'aarav@okaxis',
        role: 'member',
        joinStatus: 'joined',
        rsvpStatus: 'going',
      },
      {
        id: 'mem_dinner_rohan',
        outingId: 'out_demo_dinner',
        userId: 'usr_demo_rohan',
        displayName: 'Rohan Verma',
        upiId: 'rohan@ybl',
        role: 'member',
        joinStatus: 'joined',
        rsvpStatus: 'maybe',
      },
      {
        id: 'mem_dinner_ananya',
        outingId: 'out_demo_dinner',
        userId: null,
        displayName: 'Ananya (Unclaimed)',
        upiId: null,
        role: 'member',
        joinStatus: 'unclaimed',
        rsvpStatus: 'pending',
      },

      // Coorg Coffee Estate Trek
      {
        id: 'mem_coorg_aarav',
        outingId: 'out_demo_coorg',
        userId: 'usr_demo_aarav',
        displayName: 'Aarav Sharma',
        upiId: 'aarav@okaxis',
        role: 'organizer',
        joinStatus: 'joined',
        rsvpStatus: 'going',
      },
      {
        id: 'mem_coorg_priya',
        outingId: 'out_demo_coorg',
        userId: 'usr_demo_priya',
        displayName: 'Priya Patel',
        upiId: 'priya@okicici',
        role: 'member',
        joinStatus: 'joined',
        rsvpStatus: 'going',
      },
      {
        id: 'mem_coorg_rohan',
        outingId: 'out_demo_coorg',
        userId: 'usr_demo_rohan',
        displayName: 'Rohan Verma',
        upiId: 'rohan@ybl',
        role: 'member',
        joinStatus: 'joined',
        rsvpStatus: 'going',
      },
    ])
    .onConflictDoNothing()

  // 4. Polls, Options, and Votes
  await db
    .insert(schema.polls)
    .values([
      {
        id: 'pol_goa_venue',
        outingId: 'out_demo_goa2026',
        createdByMemberId: 'mem_demo_aarav',
        title: 'Where should we stay in North Goa?',
        pollType: 'venue',
        allowMultiple: true,
        isClosed: false,
      },
      {
        id: 'pol_goa_activities',
        outingId: 'out_demo_goa2026',
        createdByMemberId: 'mem_demo_priya',
        title: 'Saturday afternoon group activity?',
        pollType: 'custom',
        allowMultiple: false,
        isClosed: false,
      },
      {
        id: 'pol_dinner_venue',
        outingId: 'out_demo_dinner',
        createdByMemberId: 'mem_dinner_priya',
        title: 'Pick the brewery for Friday 8 PM',
        pollType: 'venue',
        allowMultiple: false,
        isClosed: false,
      },
    ])
    .onConflictDoNothing()

  await db
    .insert(schema.pollOptions)
    .values([
      { id: 'opt_goa_villa', pollId: 'pol_goa_venue', label: 'Casa Anjuna Pool Villa (₹6k/night)' },
      { id: 'opt_goa_zostel', pollId: 'pol_goa_venue', label: 'Zostel Morjim Beachfront' },
      { id: 'opt_goa_resort', pollId: 'pol_goa_venue', label: 'Vagator Cliff Boutique Resort' },
      { id: 'opt_goa_kayak', pollId: 'pol_goa_activities', label: 'Backwater Kayaking in Chapora' },
      { id: 'opt_goa_parasail', pollId: 'pol_goa_activities', label: 'Baga Scuba & Parasailing' },
      { id: 'opt_goa_chapora', pollId: 'pol_goa_activities', label: 'Chapora Fort Sunset & Cafe Hopping' },
      { id: 'opt_dinner_toit', pollId: 'pol_dinner_venue', label: 'Toit Brewpub, Indiranagar' },
      { id: 'opt_dinner_brik', pollId: 'pol_dinner_venue', label: 'Brik Oven + Bob’s Bar' },
      { id: 'opt_dinner_arbor', pollId: 'pol_dinner_venue', label: 'Arbor Brewing Company (ABC)' },
    ])
    .onConflictDoNothing()

  await db
    .insert(schema.pollVotes)
    .values([
      { id: 'vot_demo_1', pollId: 'pol_goa_venue', optionId: 'opt_goa_villa', memberId: 'mem_demo_aarav' },
      { id: 'vot_demo_2', pollId: 'pol_goa_venue', optionId: 'opt_goa_villa', memberId: 'mem_demo_priya' },
      { id: 'vot_demo_3', pollId: 'pol_goa_venue', optionId: 'opt_goa_resort', memberId: 'mem_demo_rohan' },
      { id: 'vot_demo_4', pollId: 'pol_goa_activities', optionId: 'opt_goa_chapora', memberId: 'mem_demo_aarav' },
      { id: 'vot_demo_5', pollId: 'pol_goa_activities', optionId: 'opt_goa_chapora', memberId: 'mem_demo_priya' },
      { id: 'vot_demo_6', pollId: 'pol_dinner_venue', optionId: 'opt_dinner_toit', memberId: 'mem_dinner_priya' },
      { id: 'vot_demo_7', pollId: 'pol_dinner_venue', optionId: 'opt_dinner_toit', memberId: 'mem_dinner_aarav' },
    ])
    .onConflictDoNothing()

  // 5. Expenses, Payers, and Splits (in paise)
  await db
    .insert(schema.expenses)
    .values([
      {
        id: 'exp_demo_dinner',
        outingId: 'out_demo_goa2026',
        createdByMemberId: 'mem_demo_aarav',
        title: 'Thalassa Dinner & Drinks',
        category: 'food',
        totalAmount: 240000, // ₹2,400.00
        splitType: 'equal',
        notes: 'First night sunset dinner',
      },
      {
        id: 'exp_demo_villa',
        outingId: 'out_demo_goa2026',
        createdByMemberId: 'mem_demo_priya',
        title: 'Casa Anjuna Pool Villa Booking',
        category: 'stay',
        totalAmount: 900000, // ₹9,000.00
        splitType: 'equal',
        notes: '2 nights villa booking (Aarav paid ₹6k, Priya paid ₹3k)',
      },
      {
        id: 'exp_demo_scooters',
        outingId: 'out_demo_goa2026',
        createdByMemberId: 'mem_demo_rohan',
        title: 'Scooter Rentals & Fuel (3x Activa)',
        category: 'travel',
        totalAmount: 180000, // ₹1,800.00
        splitType: 'equal',
        notes: '2 days rental + full tank petrol',
      },
      {
        id: 'exp_dinner_deposit',
        outingId: 'out_demo_dinner',
        createdByMemberId: 'mem_dinner_priya',
        title: 'Table Reservation Cover Charge',
        category: 'drinks',
        totalAmount: 150000, // ₹1,500.00
        splitType: 'equal',
        notes: 'Redeemable against Friday bill',
      },
      {
        id: 'exp_coorg_stay',
        outingId: 'out_demo_coorg',
        createdByMemberId: 'mem_coorg_priya',
        title: 'Coffee Estate Homestay & Bonfire',
        category: 'stay',
        totalAmount: 600000, // ₹6,000.00
        splitType: 'equal',
        notes: 'Includes breakfast and plantation walk',
      },
      {
        id: 'exp_coorg_fuel',
        outingId: 'out_demo_coorg',
        createdByMemberId: 'mem_coorg_aarav',
        title: 'SUV Diesel & Highway Fastag Tolls',
        category: 'travel',
        totalAmount: 360000, // ₹3,600.00
        splitType: 'equal',
        notes: 'Round trip Bengaluru <-> Madikeri',
      },
    ])
    .onConflictDoNothing()

  await db
    .insert(schema.expensePayers)
    .values([
      { id: 'pay_demo_1', expenseId: 'exp_demo_dinner', memberId: 'mem_demo_aarav', amountPaid: 240000 },
      { id: 'pay_demo_2a', expenseId: 'exp_demo_villa', memberId: 'mem_demo_aarav', amountPaid: 600000 },
      { id: 'pay_demo_2b', expenseId: 'exp_demo_villa', memberId: 'mem_demo_priya', amountPaid: 300000 },
      { id: 'pay_demo_3', expenseId: 'exp_demo_scooters', memberId: 'mem_demo_rohan', amountPaid: 180000 },
      { id: 'pay_dinner_1', expenseId: 'exp_dinner_deposit', memberId: 'mem_dinner_priya', amountPaid: 150000 },
      { id: 'pay_coorg_1', expenseId: 'exp_coorg_stay', memberId: 'mem_coorg_priya', amountPaid: 600000 },
      { id: 'pay_coorg_2', expenseId: 'exp_coorg_fuel', memberId: 'mem_coorg_aarav', amountPaid: 360000 },
    ])
    .onConflictDoNothing()

  await db
    .insert(schema.expenseSplits)
    .values([
      { id: 'spl_demo_1', expenseId: 'exp_demo_dinner', memberId: 'mem_demo_aarav', amountOwed: 80000 },
      { id: 'spl_demo_2', expenseId: 'exp_demo_dinner', memberId: 'mem_demo_priya', amountOwed: 80000 },
      { id: 'spl_demo_3', expenseId: 'exp_demo_dinner', memberId: 'mem_demo_rohan', amountOwed: 80000 },

      { id: 'spl_demo_4', expenseId: 'exp_demo_villa', memberId: 'mem_demo_aarav', amountOwed: 300000 },
      { id: 'spl_demo_5', expenseId: 'exp_demo_villa', memberId: 'mem_demo_priya', amountOwed: 300000 },
      { id: 'spl_demo_6', expenseId: 'exp_demo_villa', memberId: 'mem_demo_rohan', amountOwed: 300000 },

      { id: 'spl_demo_7', expenseId: 'exp_demo_scooters', memberId: 'mem_demo_aarav', amountOwed: 60000 },
      { id: 'spl_demo_8', expenseId: 'exp_demo_scooters', memberId: 'mem_demo_priya', amountOwed: 60000 },
      { id: 'spl_demo_9', expenseId: 'exp_demo_scooters', memberId: 'mem_demo_rohan', amountOwed: 60000 },

      { id: 'spl_dinner_1', expenseId: 'exp_dinner_deposit', memberId: 'mem_dinner_priya', amountOwed: 50000 },
      { id: 'spl_dinner_2', expenseId: 'exp_dinner_deposit', memberId: 'mem_dinner_aarav', amountOwed: 50000 },
      { id: 'spl_dinner_3', expenseId: 'exp_dinner_deposit', memberId: 'mem_dinner_rohan', amountOwed: 50000 },

      { id: 'spl_coorg_1', expenseId: 'exp_coorg_stay', memberId: 'mem_coorg_aarav', amountOwed: 200000 },
      { id: 'spl_coorg_2', expenseId: 'exp_coorg_stay', memberId: 'mem_coorg_priya', amountOwed: 200000 },
      { id: 'spl_coorg_3', expenseId: 'exp_coorg_stay', memberId: 'mem_coorg_rohan', amountOwed: 200000 },

      { id: 'spl_coorg_4', expenseId: 'exp_coorg_fuel', memberId: 'mem_coorg_aarav', amountOwed: 120000 },
      { id: 'spl_coorg_5', expenseId: 'exp_coorg_fuel', memberId: 'mem_coorg_priya', amountOwed: 120000 },
      { id: 'spl_coorg_6', expenseId: 'exp_coorg_fuel', memberId: 'mem_coorg_rohan', amountOwed: 120000 },
    ])
    .onConflictDoNothing()

  // 6. Partial Settlement
  await db
    .insert(schema.settlements)
    .values({
      id: 'set_demo_1',
      outingId: 'out_demo_goa2026',
      fromMemberId: 'mem_demo_rohan',
      toMemberId: 'mem_demo_aarav',
      amount: 100000, // ₹1,000.00 partial payment
      paymentMethod: 'upi',
      status: 'confirmed',
      note: 'Sent ₹1,000 advance via GPay',
    })
    .onConflictDoNothing()

  // 7. Sample In-App Notifications
  await db
    .insert(schema.notifications)
    .values([
      {
        id: 'ntf_demo_1',
        userId: 'usr_demo_aarav',
        actorUserId: 'usr_demo_priya',
        outingId: 'out_demo_dinner',
        type: 'outing_invite',
        title: 'Invited to Friday Craft Beer & Pizza Night',
        body: 'Priya Patel added you to "Friday Craft Beer & Pizza Night". Tap to RSVP.',
        actionUrl: '/outings/out_demo_dinner',
        isRead: false,
      },
      {
        id: 'ntf_demo_2',
        userId: 'usr_demo_priya',
        actorUserId: 'usr_demo_aarav',
        outingId: 'out_demo_coorg',
        type: 'settling_started',
        title: 'Time to settle up for Coorg Coffee Estate Trek',
        body: 'Aarav Sharma moved "Coorg Coffee Estate Trek" to Settling Up. Tap to view your balance.',
        actionUrl: '/outings/out_demo_coorg?tab=balances',
        isRead: false,
      },
    ])
    .onConflictDoNothing()

  console.log('✅ Seeded sample users, outings, polls, expenses, settlements, and notifications into squad-split.')
  await pool.end()
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err)
  process.exit(1)
})
