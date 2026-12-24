import { z } from 'zod'

export const createPollSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Poll question must be at least 3 characters')
    .max(150, 'Poll question must be under 150 characters'),
  pollType: z.enum(['rsvp', 'venue', 'date', 'custom']).default('venue'),
  allowMultiple: z.boolean().default(false),
  options: z
    .array(z.string().trim().min(1, 'Option cannot be empty').max(100))
    .min(2, 'Please provide at least 2 options')
    .max(15, 'Maximum 15 options per poll'),
})

export const castPollVoteSchema = z.object({
  optionIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Please select at least one option'),
})

export const updatePollSchema = z.object({
  isClosed: z.boolean().optional(),
  newOptionLabel: z.string().trim().min(1).max(100).optional(),
})

export type CreatePollInput = z.infer<typeof createPollSchema>
export type CastPollVoteInput = z.infer<typeof castPollVoteSchema>
export type UpdatePollInput = z.infer<typeof updatePollSchema>
