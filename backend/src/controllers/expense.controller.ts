import type { Request, Response } from 'express'
import { ensureSchemaExtensions } from '../db/index.js'
import { ExpenseModel, MemberModel, SettlementModel } from '../models/index.js'
import { ExpenseView } from '../views/index.js'
import type { CreateExpenseInput } from '../schemas/expense.js'
import { requireOutingMember } from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'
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
  const { member, outing } = await requireOutingMember(req, outingId)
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

  res.status(201).json(ExpenseView.renderExpense(createdExpense))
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

  if (outing.status === 'settling' || outing.status === 'completed') {
    throw createHttpError(
      403,
      'Expenses cannot be deleted once the outing has moved to Settling Up or Completed.',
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
