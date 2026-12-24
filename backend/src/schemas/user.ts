import { z } from 'zod'
import { looksLikeEmail } from './auth.js'

export const updateMyProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(50, 'Name must be under 50 characters')
    .refine((val) => !looksLikeEmail(val), {
      message: 'Please enter your display name, not an email address.',
    }),
  phone: z
    .string()
    .trim()
    .max(20, 'Phone number is too long')
    .optional()
    .nullable()
    .or(z.literal('')),
})

export const changeMyPasswordSchema = z
  .object({
    currentPassword: z.string().optional().default(''),
    newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match',
    path: ['confirmPassword'],
  })

export type UpdateMyProfileInput = z.infer<typeof updateMyProfileSchema>
export type ChangeMyPasswordInput = z.infer<typeof changeMyPasswordSchema>
