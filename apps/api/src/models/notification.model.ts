import { and, desc, eq, sql } from 'drizzle-orm'
import { db, schema } from '../db/index.js'

export type NotificationRecord = typeof schema.notifications.$inferSelect

export async function listNotificationsForUser(
  userId: string,
  limit = 25,
): Promise<{ notifications: NotificationRecord[]; unreadCount: number }> {
  const [rows, unreadResult] = await Promise.all([
    db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, userId))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(limit),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.userId, userId),
          eq(schema.notifications.isRead, false),
        ),
      ),
  ])

  return {
    notifications: rows,
    unreadCount: unreadResult[0]?.count || 0,
  }
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await db
    .update(schema.notifications)
    .set({ isRead: true })
    .where(
      and(
        eq(schema.notifications.userId, userId),
        eq(schema.notifications.isRead, false),
      ),
    )
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<void> {
  await db
    .update(schema.notifications)
    .set({ isRead: true })
    .where(
      and(
        eq(schema.notifications.id, notificationId),
        eq(schema.notifications.userId, userId),
      ),
    )
}

export async function markInviteNotificationsRead(
  userId: string,
  outingId: string,
): Promise<void> {
  await db
    .update(schema.notifications)
    .set({ isRead: true })
    .where(
      and(
        eq(schema.notifications.userId, userId),
        eq(schema.notifications.outingId, outingId),
        eq(schema.notifications.type, 'outing_invite'),
      ),
    )
}

export async function deleteInviteNotifications(
  userId: string,
  outingId: string,
): Promise<void> {
  await db
    .delete(schema.notifications)
    .where(
      and(
        eq(schema.notifications.userId, userId),
        eq(schema.notifications.outingId, outingId),
        eq(schema.notifications.type, 'outing_invite'),
      ),
    )
}
