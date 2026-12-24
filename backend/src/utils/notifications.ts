import { nanoid } from 'nanoid'
import { db, schema, ensureSchemaExtensions } from '../db/index.js'

export type NotificationType =
  | 'outing_invite'
  | 'rsvp_updated'
  | 'expense_added'
  | 'settling_started'
  | 'settlement_requested'
  | 'settlement_updated'

export interface CreateNotificationInput {
  userId: string
  actorUserId?: string | null
  outingId?: string | null
  type: NotificationType
  title: string
  body: string
  actionUrl: string
}

export interface PreparedNotificationRow {
  id: string
  userId: string
  actorUserId: string | null
  outingId: string | null
  type: NotificationType
  title: string
  body: string
  actionUrl: string
  isRead: boolean
}

export function formatPaiseAmount(paise: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format((paise || 0) / 100)
}

export function prepareNotificationRows(
  inputs: ReadonlyArray<CreateNotificationInput>,
  idGenerator: () => string = () => `ntf_${nanoid(10)}`,
): PreparedNotificationRow[] {
  const seenRecipients = new Set<string>()
  const rows: PreparedNotificationRow[] = []

  for (const item of inputs) {
    const recipientId = item.userId?.trim()
    if (!recipientId) continue
    if (item.actorUserId && recipientId === item.actorUserId) continue

    const dedupeKey = `${recipientId}:${item.type}:${item.outingId || ''}:${item.actionUrl}`
    if (seenRecipients.has(dedupeKey)) continue
    seenRecipients.add(dedupeKey)

    rows.push({
      id: idGenerator(),
      userId: recipientId,
      actorUserId: item.actorUserId || null,
      outingId: item.outingId || null,
      type: item.type,
      title: item.title.trim(),
      body: item.body.trim(),
      actionUrl: item.actionUrl.trim(),
      isRead: false,
    })
  }

  return rows
}

export async function createNotifications(
  inputs: ReadonlyArray<CreateNotificationInput>,
): Promise<void> {
  const rows = prepareNotificationRows(inputs)
  if (rows.length === 0) return

  try {
    await ensureSchemaExtensions()
    await db.insert(schema.notifications).values(rows)
  } catch (err) {
    console.error('[notifications] Failed to persist notifications:', err)
  }
}
