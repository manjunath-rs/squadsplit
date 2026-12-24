import { and, desc, eq, inArray } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db, schema } from '../db/index.js'
import type { CreateExpenseInput } from '../schemas/expense.js'

export type ExpenseRecord = typeof schema.expenses.$inferSelect
export type ExpensePayerRecord = typeof schema.expensePayers.$inferSelect
export type ExpenseSplitRecord = typeof schema.expenseSplits.$inferSelect

export interface ExpenseWithDetails extends ExpenseRecord {
  payers: ExpensePayerRecord[]
  splits: ExpenseSplitRecord[]
}

export async function listExpensesWithDetails(
  outingId: string,
): Promise<ExpenseWithDetails[]> {
  const expensesList = await db
    .select()
    .from(schema.expenses)
    .where(eq(schema.expenses.outingId, outingId))
    .orderBy(desc(schema.expenses.expenseDate), desc(schema.expenses.createdAt))

  if (!expensesList.length) {
    return []
  }

  const expenseIds = expensesList.map((e) => e.id)

  const [payersList, splitsList] = await Promise.all([
    db
      .select()
      .from(schema.expensePayers)
      .where(inArray(schema.expensePayers.expenseId, expenseIds)),
    db
      .select()
      .from(schema.expenseSplits)
      .where(inArray(schema.expenseSplits.expenseId, expenseIds)),
  ])

  return expensesList.map((exp) => ({
    ...exp,
    payers: payersList.filter((p) => p.expenseId === exp.id),
    splits: splitsList.filter((s) => s.expenseId === exp.id),
  }))
}

export async function hasOutingExpenses(outingId: string): Promise<boolean> {
  const [existing] = await db
    .select({ id: schema.expenses.id })
    .from(schema.expenses)
    .where(eq(schema.expenses.outingId, outingId))
    .limit(1)
  return Boolean(existing)
}

export async function findExpenseById(
  outingId: string,
  expenseId: string,
): Promise<ExpenseRecord | undefined> {
  const [expense] = await db
    .select()
    .from(schema.expenses)
    .where(and(eq(schema.expenses.id, expenseId), eq(schema.expenses.outingId, outingId)))
    .limit(1)
  return expense
}

export async function findExpensePayers(expenseId: string): Promise<ExpensePayerRecord[]> {
  return db
    .select()
    .from(schema.expensePayers)
    .where(eq(schema.expensePayers.expenseId, expenseId))
}

export async function createExpenseWithPayersAndSplits(
  outingId: string,
  createdByMemberId: string,
  body: CreateExpenseInput,
): Promise<ExpenseWithDetails> {
  const expenseId = `exp_${nanoid(10)}`

  return db.transaction(async (tx) => {
    const [exp] = await tx
      .insert(schema.expenses)
      .values({
        id: expenseId,
        outingId,
        createdByMemberId,
        title: body.title,
        category: body.category,
        totalAmount: body.totalAmount,
        splitType: body.splitType,
        receiptUrl: body.receiptUrl || null,
        notes: body.notes || null,
        expenseDate: body.expenseDate ? new Date(body.expenseDate) : new Date(),
      })
      .returning()

    const insertedPayers = await tx
      .insert(schema.expensePayers)
      .values(
        body.payers.map((p) => ({
          id: `pay_${nanoid(10)}`,
          expenseId,
          memberId: p.memberId,
          amountPaid: p.amountPaid,
        })),
      )
      .returning()

    const insertedSplits = await tx
      .insert(schema.expenseSplits)
      .values(
        body.splits
          .filter((s) => s.amountOwed > 0)
          .map((s) => ({
            id: `spl_${nanoid(10)}`,
            expenseId,
            memberId: s.memberId,
            amountOwed: s.amountOwed,
            splitValue: s.splitValue ?? null,
          })),
      )
      .returning()

    // Automatically move outing status from 'planning' to 'active' when first expense is logged
    // (guarded so logging a late bill during 'settling' never reverts status backward)
    await tx
      .update(schema.outings)
      .set({ status: 'active' })
      .where(and(eq(schema.outings.id, outingId), eq(schema.outings.status, 'planning')))

    return {
      ...exp!,
      payers: insertedPayers,
      splits: insertedSplits,
    }
  })
}

export async function updateExpenseWithPayersAndSplits(
  outingId: string,
  expenseId: string,
  existingExpenseDate: Date,
  body: CreateExpenseInput,
): Promise<ExpenseWithDetails> {
  return db.transaction(async (tx) => {
    const [exp] = await tx
      .update(schema.expenses)
      .set({
        title: body.title,
        category: body.category,
        totalAmount: body.totalAmount,
        splitType: body.splitType,
        receiptUrl: body.receiptUrl || null,
        notes: body.notes || null,
        expenseDate: body.expenseDate ? new Date(body.expenseDate) : existingExpenseDate,
      })
      .where(and(eq(schema.expenses.id, expenseId), eq(schema.expenses.outingId, outingId)))
      .returning()

    await tx
      .delete(schema.expensePayers)
      .where(eq(schema.expensePayers.expenseId, expenseId))

    await tx
      .delete(schema.expenseSplits)
      .where(eq(schema.expenseSplits.expenseId, expenseId))

    const insertedPayers = await tx
      .insert(schema.expensePayers)
      .values(
        body.payers.map((p) => ({
          id: `pay_${nanoid(10)}`,
          expenseId,
          memberId: p.memberId,
          amountPaid: p.amountPaid,
        })),
      )
      .returning()

    const insertedSplits = await tx
      .insert(schema.expenseSplits)
      .values(
        body.splits
          .filter((s) => s.amountOwed > 0)
          .map((s) => ({
            id: `spl_${nanoid(10)}`,
            expenseId,
            memberId: s.memberId,
            amountOwed: s.amountOwed,
            splitValue: s.splitValue ?? null,
          })),
      )
      .returning()

    return {
      ...exp!,
      payers: insertedPayers,
      splits: insertedSplits,
    }
  })
}

export async function deleteExpenseById(expenseId: string): Promise<void> {
  await db.delete(schema.expenses).where(eq(schema.expenses.id, expenseId))
}
