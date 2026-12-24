import {
  pgTable,
  pgEnum,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

// PostgreSQL Enums
export const authProviderEnum = pgEnum('auth_provider', ['guest', 'google', 'email'])
export const outingCategoryEnum = pgEnum('outing_category', ['trip', 'restaurant', 'party', 'outing'])
export const joinPolicyEnum = pgEnum('join_policy', ['auto_approve', 'require_approval'])
export const outingStatusEnum = pgEnum('outing_status', ['planning', 'active', 'settling', 'completed'])
export const memberRoleEnum = pgEnum('member_role', ['organizer', 'member'])
export const joinStatusEnum = pgEnum('join_status', ['unclaimed', 'pending_approval', 'joined', 'rejected'])
export const rsvpStatusEnum = pgEnum('rsvp_status', ['pending', 'going', 'maybe', 'not_going'])
export const pollTypeEnum = pgEnum('poll_type', ['rsvp', 'venue', 'date', 'custom'])
export const expenseCategoryEnum = pgEnum('expense_category', ['food', 'travel', 'stay', 'drinks', 'tickets', 'misc'])
export const splitTypeEnum = pgEnum('split_type', ['equal', 'exact', 'percentage', 'shares'])
export const paymentMethodEnum = pgEnum('payment_method', ['upi', 'cash', 'bank', 'other'])

// 1. Users (Supports both Quick Guests and Registered Accounts)
export const users = pgTable('users', {
  id: text('id').primaryKey(), // nanoid()
  name: text('name').notNull(),
  email: text('email').unique(),
  passwordHash: text('password_hash'),
  phone: text('phone'),
  avatarUrl: text('avatar_url'),
  authProvider: authProviderEnum('auth_provider').notNull().default('guest'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// 2. Outings / Trips / Events
export const outings = pgTable('outings', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  category: outingCategoryEnum('category').notNull().default('outing'),
  travelMode: text('travel_mode'),
  location: text('location'),
  eventDate: timestamp('event_date', { withTimezone: true }),
  endDate: timestamp('end_date', { withTimezone: true }),
  currency: text('currency').notNull().default('INR'),
  estimatedBudget: integer('estimated_budget'), // in smallest currency unit (paise/cents)
  organizerId: text('organizer_id')
    .notNull()
    .references(() => users.id),
  inviteCode: text('invite_code').notNull().unique(), // 8-char code for /join/[code]
  joinPolicy: joinPolicyEnum('join_policy').notNull().default('auto_approve'),
  inviteEnabled: boolean('invite_enabled').notNull().default(true),
  status: outingStatusEnum('status').notNull().default('planning'),
  deleteApprovals: text('delete_approvals'), // JSON array of memberIds who confirmed deletion during 'active' stage
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// 3. Outing Members (Links Users OR Unclaimed Manual Placeholders to an Outing)
export const outingMembers = pgTable('outing_members', {
  id: text('id').primaryKey(),
  outingId: text('outing_id')
    .notNull()
    .references(() => outings.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
  displayName: text('display_name').notNull(),
  upiId: text('upi_id'),
  role: memberRoleEnum('role').notNull().default('member'),
  joinStatus: joinStatusEnum('join_status').notNull().default('joined'),
  rsvpStatus: rsvpStatusEnum('rsvp_status').notNull().default('pending'),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
})

// 4. Polls (Attendance, Venue, Date, or Custom Decision Polls)
export const polls = pgTable('polls', {
  id: text('id').primaryKey(),
  outingId: text('outing_id')
    .notNull()
    .references(() => outings.id, { onDelete: 'cascade' }),
  createdByMemberId: text('created_by_member_id')
    .notNull()
    .references(() => outingMembers.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  pollType: pollTypeEnum('poll_type').notNull().default('custom'),
  allowMultiple: boolean('allow_multiple').notNull().default(false),
  isClosed: boolean('is_closed').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// 5. Poll Options
export const pollOptions = pgTable('poll_options', {
  id: text('id').primaryKey(),
  pollId: text('poll_id')
    .notNull()
    .references(() => polls.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  metadataJson: text('metadata_json'),
})

// 6. Poll Votes
export const pollVotes = pgTable(
  'poll_votes',
  {
    id: text('id').primaryKey(),
    pollId: text('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
    optionId: text('option_id')
      .notNull()
      .references(() => pollOptions.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => outingMembers.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('unique_member_option_vote').on(table.optionId, table.memberId),
  ],
)

// 7. Expenses
export const expenses = pgTable('expenses', {
  id: text('id').primaryKey(),
  outingId: text('outing_id')
    .notNull()
    .references(() => outings.id, { onDelete: 'cascade' }),
  createdByMemberId: text('created_by_member_id')
    .notNull()
    .references(() => outingMembers.id),
  title: text('title').notNull(),
  category: expenseCategoryEnum('category').notNull().default('food'),
  totalAmount: integer('total_amount').notNull(), // Stored in smallest unit (paise/cents)
  splitType: splitTypeEnum('split_type').notNull().default('equal'),
  receiptUrl: text('receipt_url'),
  notes: text('notes'),
  expenseDate: timestamp('expense_date', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// 8. Expense Payers (Supports Single or Multi-Payer Bills)
export const expensePayers = pgTable('expense_payers', {
  id: text('id').primaryKey(),
  expenseId: text('expense_id')
    .notNull()
    .references(() => expenses.id, { onDelete: 'cascade' }),
  memberId: text('member_id')
    .notNull()
    .references(() => outingMembers.id, { onDelete: 'cascade' }),
  amountPaid: integer('amount_paid').notNull(),
})

// 9. Expense Splits (Who owes how much for a specific expense)
export const expenseSplits = pgTable('expense_splits', {
  id: text('id').primaryKey(),
  expenseId: text('expense_id')
    .notNull()
    .references(() => expenses.id, { onDelete: 'cascade' }),
  memberId: text('member_id')
    .notNull()
    .references(() => outingMembers.id, { onDelete: 'cascade' }),
  amountOwed: integer('amount_owed').notNull(),
  splitValue: doublePrecision('split_value'),
})

// 10. Settlements (Records Debt Payments Between Members)
export const settlements = pgTable('settlements', {
  id: text('id').primaryKey(),
  outingId: text('outing_id')
    .notNull()
    .references(() => outings.id, { onDelete: 'cascade' }),
  fromMemberId: text('from_member_id')
    .notNull()
    .references(() => outingMembers.id),
  toMemberId: text('to_member_id')
    .notNull()
    .references(() => outingMembers.id),
  amount: integer('amount').notNull(),
  paymentMethod: paymentMethodEnum('payment_method').notNull().default('upi'),
  status: text('status').notNull().default('confirmed'), // 'pending_confirmation' | 'confirmed' | 'rejected'
  note: text('note'),
  settledAt: timestamp('settled_at', { withTimezone: true }).notNull().defaultNow(),
})

// 11. Starred / Frequent Friends (Per-User Starred Friends)
export const starredFriends = pgTable(
  'starred_friends',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    friendKey: text('friend_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('unique_user_starred_friend').on(table.userId, table.friendKey)],
)

// 12. In-App Notifications (Invites, RSVP Updates, Expenses, Settlements)
export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  outingId: text('outing_id').references(() => outings.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // 'outing_invite' | 'rsvp_updated' | 'expense_added' | 'settling_started' | 'settlement_requested' | 'settlement_updated'
  title: text('title').notNull(),
  body: text('body').notNull(),
  actionUrl: text('action_url').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// 13. User Sessions (Dual-Transport Opaque DB Sessions for Cookie + Bearer Auth)
export const userSessions = pgTable('user_sessions', {
  id: text('id').primaryKey(), // `ses_${nanoid(16)}`
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(), // SHA-256 hex digest of raw opaque token
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
