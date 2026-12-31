import { defineStore } from 'pinia'

export interface NotificationItem {
  id: string
  userId: string
  actorUserId: string | null
  outingId: string | null
  type: 'outing_invite' | 'expense_added' | 'settlement_requested' | 'settlement_updated' | string
  title: string
  body: string
  actionUrl: string
  isRead: boolean
  createdAt: string
}

export const useNotificationsStore = defineStore('notifications', () => {
  const items = ref<NotificationItem[]>([])
  const unreadCount = ref(0)
  const isLoading = ref(false)
  const hasLoaded = ref(false)

  async function fetchNotifications(silent = false) {
    try {
      if (!silent) isLoading.value = true
      const data = await apiFetch<{
        notifications: NotificationItem[]
        unreadCount: number
      }>('/api/notifications')
      items.value = data.notifications || []
      unreadCount.value = data.unreadCount || 0
      hasLoaded.value = true
    } catch {
      // Ignore transient network errors for background notification polling
    } finally {
      if (!silent) isLoading.value = false
    }
  }

  async function markAsRead(notificationId: string) {
    const target = items.value.find((n) => n.id === notificationId)
    if (target && !target.isRead) {
      target.isRead = true
      unreadCount.value = Math.max(0, unreadCount.value - 1)
    }

    try {
      await apiFetch('/api/notifications/read', {
        method: 'PATCH',
        body: { notificationId },
      })
    } catch {
      await fetchNotifications(true)
    }
  }

  async function markAllAsRead() {
    if (unreadCount.value === 0) return
    for (const item of items.value) {
      item.isRead = true
    }
    unreadCount.value = 0

    try {
      await apiFetch('/api/notifications/read', {
        method: 'PATCH',
        body: { markAll: true },
      })
    } catch {
      await fetchNotifications(true)
    }
  }

  function clear() {
    items.value = []
    unreadCount.value = 0
    hasLoaded.value = false
  }

  return {
    items,
    unreadCount,
    isLoading,
    hasLoaded,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    clear,
  }
})
