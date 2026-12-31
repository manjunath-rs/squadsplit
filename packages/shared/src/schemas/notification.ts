import { z } from 'zod'

export const markNotificationsReadSchema = z.object({
  notificationId: z.string().trim().min(1).optional(),
  markAll: z.boolean().optional(),
})

export type MarkNotificationsReadInput = z.infer<typeof markNotificationsReadSchema>
