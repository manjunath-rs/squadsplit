import { z } from 'zod'

export const initialMemberDetailSchema = z.object({
  displayName: z.string().trim().min(1).max(50),
  userId: z.string().trim().optional().nullable(),
  upiId: z.string().trim().max(100).optional().nullable(),
})

export const createOutingSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Outing title must be at least 2 characters')
    .max(100, 'Outing title must be under 100 characters'),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  category: z.enum(['trip', 'restaurant', 'party', 'outing']).default('outing'),
  travelMode: z.enum(['car', 'bus', 'train', 'flight', 'bike']).optional().nullable(),
  location: z.string().trim().max(150).optional().or(z.literal('')),
  eventDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  currency: z.string().trim().min(3).max(5).default('INR'),
  estimatedBudget: z.number().int().nonnegative().optional().nullable(), // in paise/cents
  initialTravelExpenseAmount: z.number().int().nonnegative().optional().nullable(), // in paise/cents
  initialTravelExpenseTitle: z.string().trim().max(120).optional().nullable(),
  joinPolicy: z.enum(['auto_approve', 'require_approval']).default('require_approval'),
  createRsvpPoll: z.boolean().default(true),
  initialMembers: z.array(z.string().trim().min(1)).optional().default([]),
  initialMemberDetails: z.array(initialMemberDetailSchema).optional().default([]),
})

export const updateOutingSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  category: z.enum(['trip', 'restaurant', 'party', 'outing']).optional(),
  travelMode: z.enum(['car', 'bus', 'train', 'flight', 'bike']).optional().nullable(),
  location: z.string().trim().max(150).optional().nullable(),
  eventDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  estimatedBudget: z.number().int().nonnegative().optional().nullable(),
  joinPolicy: z.enum(['auto_approve', 'require_approval']).optional(),
  inviteEnabled: z.boolean().optional(),
  regenerateInviteCode: z.boolean().optional(),
  status: z.enum(['planning', 'active', 'settling', 'completed']).optional(),
  deleteOuting: z.boolean().optional(),
  cancelDeleteRequest: z.boolean().optional(),
})

export const addManualMemberSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Friend name must be at least 2 characters')
    .max(50, 'Friend name must be under 50 characters'),
  upiId: z.string().trim().max(100).optional().or(z.literal('')),
  userId: z.string().trim().optional().nullable(),
  rsvpStatus: z.enum(['pending', 'going', 'maybe', 'not_going']).default('going'),
})

export const updateMemberSchema = z.object({
  displayName: z.string().trim().min(2).max(50).optional(),
  upiId: z.string().trim().max(100).optional().nullable(),
  joinStatus: z.enum(['unclaimed', 'pending_approval', 'joined', 'rejected']).optional(),
  rsvpStatus: z.enum(['pending', 'going', 'maybe', 'not_going']).optional(),
})

export const joinOutingByCodeSchema = z.object({
  guestName: z.string().trim().min(2).max(50).optional().or(z.literal('')),
  guestPhone: z.string().trim().max(20).optional().or(z.literal('')),
  claimMemberId: z.string().optional().nullable(),
  rsvpStatus: z.enum(['pending', 'going', 'maybe', 'not_going']).default('going'),
  upiId: z.string().trim().max(100).optional().or(z.literal('')),
  asAnotherFriend: z.boolean().optional(),
  forceNewGuest: z.boolean().optional(),
})

export type CreateOutingInput = z.infer<typeof createOutingSchema>
export type UpdateOutingInput = z.infer<typeof updateOutingSchema>
export type AddManualMemberInput = z.infer<typeof addManualMemberSchema>
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>
export type JoinOutingByCodeInput = z.infer<typeof joinOutingByCodeSchema>
