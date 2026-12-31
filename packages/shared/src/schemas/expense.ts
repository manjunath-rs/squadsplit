import { z } from 'zod'

export const expensePayerSchema = z.object({
  memberId: z.string().trim().min(1, 'Payer memberId is required'),
  amountPaid: z.number().int().positive('Paid amount must be greater than 0'),
})

export const expenseSplitItemSchema = z.object({
  memberId: z.string().trim().min(1, 'Split memberId is required'),
  amountOwed: z.number().int().nonnegative('Owed amount cannot be negative'),
  splitValue: z.number().nonnegative().optional().nullable(),
})

export const createExpenseSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Expense title must be at least 2 characters')
      .max(120, 'Expense title must be under 120 characters'),
    category: z
      .enum(['food', 'travel', 'stay', 'drinks', 'tickets', 'misc'])
      .default('food'),
    totalAmount: z
      .number()
      .int()
      .positive('Total amount must be greater than 0 (in paise/cents)'),
    splitType: z
      .enum(['equal', 'exact', 'percentage', 'shares'])
      .default('equal'),
    expenseDate: z.string().optional().nullable(),
    notes: z.string().trim().max(500).optional().or(z.literal('')),
    receiptUrl: z.string().trim().max(500).optional().or(z.literal('')),
    payers: z
      .array(expensePayerSchema)
      .min(1, 'At least one payer must be specified'),
    splits: z
      .array(expenseSplitItemSchema)
      .min(1, 'At least one participant must be included in the split'),
  })
  .superRefine((data, ctx) => {
    const payersSum = data.payers.reduce((acc, p) => acc + p.amountPaid, 0)
    if (payersSum !== data.totalAmount) {
      ctx.addIssue({
        code: 'custom',
        message: `Sum of payer contributions (${payersSum}) does not match total bill amount (${data.totalAmount}).`,
        path: ['payers'],
      })
    }

    const splitsSum = data.splits.reduce((acc, s) => acc + s.amountOwed, 0)
    if (splitsSum !== data.totalAmount) {
      ctx.addIssue({
        code: 'custom',
        message: `Sum of member splits (${splitsSum}) does not match total bill amount (${data.totalAmount}).`,
        path: ['splits'],
      })
    }
  })

export type ExpensePayerInput = z.infer<typeof expensePayerSchema>
export type ExpenseSplitItemInput = z.infer<typeof expenseSplitItemSchema>
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>
