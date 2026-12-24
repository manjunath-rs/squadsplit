import { Router } from 'express'
import {
  ExpenseController,
  MemberController,
  OutingController,
  PollController,
  SettlementController,
} from '../controllers/index.js'
import { validateBody } from '../middleware/validate.js'
import {
  addManualMemberSchema,
  createOutingSchema,
  updateMemberSchema,
  updateOutingSchema,
} from '../schemas/outing.js'
import { createPollSchema } from '../schemas/poll.js'
import { createExpenseSchema } from '../schemas/expense.js'
import {
  createSettlementSchema,
  updateSettlementStatusSchema,
} from '../schemas/settlement.js'

const router = Router()

// Outing CRUD
router.get('/', OutingController.listOutings)
router.post('/', validateBody(createOutingSchema), OutingController.createOuting)
router.get('/:id', OutingController.getOutingById)
router.patch('/:id', validateBody(updateOutingSchema), OutingController.updateOuting)
router.delete('/:id', OutingController.deleteOuting)

// Members
router.post(
  '/:id/members',
  validateBody(addManualMemberSchema),
  MemberController.addManualMember,
)
router.patch(
  '/:id/members/:memberId',
  validateBody(updateMemberSchema),
  MemberController.updateMember,
)

// Polls
router.post('/:id/polls', validateBody(createPollSchema), PollController.createPoll)

// Expenses
router.get('/:id/expenses', ExpenseController.listExpenses)
router.post(
  '/:id/expenses',
  validateBody(createExpenseSchema),
  ExpenseController.createExpense,
)
router.patch(
  '/:id/expenses/:expenseId',
  validateBody(createExpenseSchema),
  ExpenseController.updateExpense,
)
router.delete('/:id/expenses/:expenseId', ExpenseController.deleteExpense)

// Balances & Settlements
router.get('/:id/balances', SettlementController.getBalances)
router.post(
  '/:id/settlements',
  validateBody(createSettlementSchema),
  SettlementController.createSettlement,
)
router.patch(
  '/:id/settlements/:settlementId',
  validateBody(updateSettlementStatusSchema),
  SettlementController.updateSettlementStatus,
)

export default router
