import type { Request, Response } from 'express'
import { ensureSchemaExtensions } from '../db/index.js'
import { ExpenseModel, MemberModel, SettlementModel } from '../models/index.js'
import { ExpenseView } from '../views/index.js'
import type { CreateExpenseInput } from '../schemas/expense.js'
import { requireOutingMember } from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'
import { createNotifications, formatPaiseAmount } from '../utils/notifications.js'
import { isOutingPlanExpired } from '../utils/outingExpiration.js'

export async function listExpenses(req: Request, res: Response): Promise<void> {
  const outingId = String(req.params.id)
  await requireOutingMember(req, outingId)

  const expenses = await ExpenseModel.listExpensesWithDetails(outingId)
  res.json(ExpenseView.renderExpensesList(expenses))
}

export async function createExpense(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  const { user, member, outing } = await requireOutingMember(req, outingId)
  const body = req.body as CreateExpenseInput

  if (outing.status === 'planning') {
    const hasExpenses = await ExpenseModel.hasOutingExpenses(outingId)
    if (isOutingPlanExpired(outing, { hasExpenses })) {
      throw createHttpError(
        403,
        'Expenses are disabled for expired outing plans. Please reschedule the outing date first.',
      )
    }
  }

  const outingMembers = await MemberModel.listMembersByOuting(outingId)
  const validMemberIds = new Set(outingMembers.map((m) => m.id))

  for (const payer of body.payers) {
    if (!validMemberIds.has(payer.memberId)) {
      throw createHttpError(400, 'One or more payers do not belong to this outing.')
    }
  }

  for (const split of body.splits) {
    if (!validMemberIds.has(split.memberId)) {
      throw createHttpError(
        400,
        'One or more split participants do not belong to this outing.',
      )
    }
  }

  const createdExpense = await ExpenseModel.createExpenseWithPayersAndSplits(
    outingId,
    member.id,
    body,
  )

  // Notify other linked members involved in this expense
  const involvedMemberIds = new Set<string>([
    ...body.payers.map((p) => p.memberId),
    ...body.splits.filter((s) => s.amountOwed > 0).map((s) => s.memberId),
  ])
  const amountLabel = formatPaiseAmount(body.totalAmount, outing.currency || 'INR')
  const expenseNotifications = outingMembers
    .filter((m) => involvedMemberIds.has(m.id) && m.userId && m.userId !== user.id)
    .map((m) => ({
      userId: m.userId!,
      actorUserId: user.id,
      outingId,
      type: 'expense_added' as const,
      title: `New expense in ${outing.title}`,
      body: `${member.displayName} added "${body.title}" (${amountLabel}).`,
      actionUrl: `/outings/${outingId}?tab=expenses`,
    }))

  await createNotifications(expenseNotifications)

  res.status(201).json(ExpenseView.renderExpense(createdExpense))
}

export async function updateExpense(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  const expenseId = String(req.params.expenseId)
  const { member, outing } = await requireOutingMember(req, outingId)
  const body = req.body as CreateExpenseInput

  const existing = await ExpenseModel.findExpenseById(outingId, expenseId)
  if (!existing) {
    throw createHttpError(404, 'Expense not found.')
  }

  // 1. Block editing once the outing is completed or any active settlement payment has been initiated
  if (outing.status === 'completed') {
    throw createHttpError(
      403,
      'Expenses cannot be edited once the outing is Completed.',
    )
  }

  const existingSettlements = await SettlementModel.listSettlementsByOuting(outingId)
  const hasActiveSettlements = existingSettlements.some(
    (s) => (s.status || 'confirmed') !== 'rejected',
  )

  if (hasActiveSettlements) {
    throw createHttpError(
      403,
      'Expenses are locked and cannot be edited once settlement payments have been initiated.',
    )
  }

  // 2. Allow the expense creator, any payer on the expense, or the outing organizer to edit it
  const existingPayers = await ExpenseModel.findExpensePayers(expenseId)
  const isExistingPayer = existingPayers.some((p) => p.memberId === member.id)
  const canEdit =
    existing.createdByMemberId === member.id ||
    isExistingPayer ||
    member.role === 'organizer'

  if (!canEdit) {
    throw createHttpError(
      403,
      'Only the member who logged or paid for this expense (or the outing organizer) can edit it.',
    )
  }

  const outingMembers = await MemberModel.listMembersByOuting(outingId)
  const validMemberIds = new Set(outingMembers.map((m) => m.id))

  for (const payer of body.payers) {
    if (!validMemberIds.has(payer.memberId)) {
      throw createHttpError(400, 'One or more payers do not belong to this outing.')
    }
  }

  for (const split of body.splits) {
    if (!validMemberIds.has(split.memberId)) {
      throw createHttpError(
        400,
        'One or more split participants do not belong to this outing.',
      )
    }
  }

  const updatedExpense = await ExpenseModel.updateExpenseWithPayersAndSplits(
    outingId,
    expenseId,
    existing.expenseDate,
    body,
  )

  res.json(ExpenseView.renderExpense(updatedExpense))
}

export async function deleteExpense(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  const expenseId = String(req.params.expenseId)
  const { member, outing } = await requireOutingMember(req, outingId)

  const expense = await ExpenseModel.findExpenseById(outingId, expenseId)
  if (!expense) {
    throw createHttpError(404, 'Expense not found.')
  }

  // 1. Block deletion once the outing is completed or any active settlement payment has been initiated
  if (outing.status === 'completed') {
    throw createHttpError(
      403,
      'Expenses cannot be deleted once the outing is Completed.',
    )
  }

  const existingSettlements = await SettlementModel.listSettlementsByOuting(outingId)
  const hasActiveSettlements = existingSettlements.some(
    (s) => (s.status || 'confirmed') !== 'rejected',
  )

  if (hasActiveSettlements) {
    throw createHttpError(
      403,
      'Expenses are locked and cannot be deleted once settlement payments have been initiated.',
    )
  }

  // 2. Only the member who both logged AND paid for this expense can delete it
  const payers = await ExpenseModel.findExpensePayers(expenseId)
  const isOwnLoggedAndPaidExpense =
    expense.createdByMemberId === member.id &&
    payers.length > 0 &&
    payers.every((p) => p.memberId === member.id)

  if (!isOwnLoggedAndPaidExpense) {
    throw createHttpError(
      403,
      'You can only delete an expense that you personally logged and paid for.',
    )
  }

  await ExpenseModel.deleteExpenseById(expenseId)
  res.json(ExpenseView.renderExpenseDeleted(expenseId))
}
