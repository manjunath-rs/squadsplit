import type { NotificationRecord } from '../models/notification.model.js'

export function renderNotificationsList(
  notifications: NotificationRecord[],
  unreadCount: number,
) {
  return {
    notifications,
    unreadCount,
  }
}

export function renderMarkedAllRead() {
  return { ok: true, markedAll: true }
}

export function renderMarkedOneRead(notificationId: string) {
  return { ok: true, notificationId }
}
