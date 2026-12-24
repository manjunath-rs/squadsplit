import type { Request, Response } from 'express'
import { ensureSchemaExtensions } from '../db/index.js'
import { NotificationModel } from '../models/index.js'
import { NotificationView } from '../views/index.js'
import type { MarkNotificationsReadInput } from '../schemas/notification.js'
import { requireAuthUser } from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'

export async function listNotifications(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  if (!req.user?.id) {
    res.json(NotificationView.renderNotificationsList([], 0))
    return
  }

  const { notifications, unreadCount } =
    await NotificationModel.listNotificationsForUser(req.user.id)
  res.json(NotificationView.renderNotificationsList(notifications, unreadCount))
}

export async function markNotificationsRead(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const user = requireAuthUser(req)
  const body = req.body as MarkNotificationsReadInput

  if (body.markAll) {
    await NotificationModel.markAllNotificationsRead(user.id)
    res.json(NotificationView.renderMarkedAllRead())
    return
  }

  if (body.notificationId) {
    await NotificationModel.markNotificationRead(user.id, body.notificationId)
    res.json(NotificationView.renderMarkedOneRead(body.notificationId))
    return
  }

  throw createHttpError(400, 'Provide notificationId or markAll: true.')
}
