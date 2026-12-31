import { z } from 'zod'

export const createSettlementSchema = z
  .object({
    fromMemberId: z.string().trim().min(1, 'Payer (fromMemberId) is required'),
    toMemberId: z.string().trim().min(1, 'Recipient (toMemberId) is required'),
    amount: z
      .number()
      .int()
      .positive('Settlement amount must be greater than 0 (in paise/cents)'),
    paymentMethod: z
      .enum(['upi', 'cash', 'bank', 'other'])
      .default('upi'),
    note: z.string().trim().max(250).optional().or(z.literal('')),
  })
  .refine((data) => data.fromMemberId !== data.toMemberId, {
    message: 'Cannot record a settlement to the same member.',
    path: ['toMemberId'],
  })

export type CreateSettlementInput = z.infer<typeof createSettlementSchema>

export const updateSettlementStatusSchema = z.object({
  status: z.enum(['confirmed', 'rejected']),
})

export type UpdateSettlementStatusInput = z.infer<typeof updateSettlementStatusSchema>
