import type { ExpenseWithDetails } from '../models/expense.model.js'

export function renderExpensesList(expenses: ExpenseWithDetails[]) {
  return { expenses }
}

export function renderExpense(expense: ExpenseWithDetails) {
  return { expense }
}

export function renderExpenseDeleted(expenseId: string) {
  return { deleted: true, expenseId }
}
