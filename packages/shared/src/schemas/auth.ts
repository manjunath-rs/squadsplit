import { z } from 'zod'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function looksLikeEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

export const guestAuthSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(50, 'Name must be under 50 characters')
    .refine((val) => !looksLikeEmail(val), {
      message:
        'Please enter your name instead of an email. Use Register or Sign In for email accounts.',
    }),
  phone: z
    .string()
    .trim()
    .max(20, 'Phone number is too long')
    .optional()
    .or(z.literal('')),
})

export const emailLoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

export const emailRegisterSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(50, 'Name must be under 50 characters')
    .refine((val) => !looksLikeEmail(val), {
      message: 'Please enter your display name, not your email address.',
    }),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone: z
    .string()
    .trim()
    .max(20, 'Phone number is too long')
    .optional()
    .or(z.literal('')),
})

export const checkEmailSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
})

export type GuestAuthInput = z.infer<typeof guestAuthSchema>
export type EmailLoginInput = z.infer<typeof emailLoginSchema>
export type EmailRegisterInput = z.infer<typeof emailRegisterSchema>
export type CheckEmailInput = z.infer<typeof checkEmailSchema>
