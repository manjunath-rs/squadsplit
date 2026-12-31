<script setup lang="ts">
import type { NotificationItem } from '../stores/notifications'

const authStore = useAuthStore()
const notificationsStore = useNotificationsStore()
const router = useRouter()

const isOpen = ref(false)
const containerRef = ref<HTMLElement | null>(null)
let pollTimer: ReturnType<typeof setInterval> | null = null

const badgeLabel = computed(() => {
  if (notificationsStore.unreadCount <= 0) return ''
  return notificationsStore.unreadCount > 9 ? '9+' : String(notificationsStore.unreadCount)
})

function getNotificationMeta(type: string): { icon: string; colorClass: string } {
  switch (type) {
    case 'outing_invite':
      return {
        icon: 'party-popper',
        colorClass: 'bg-primary/15 text-primary',
      }
    case 'rsvp_updated':
      return {
        icon: 'check-circle-2',
        colorClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      }
    case 'expense_added':
      return {
        icon: 'receipt',
        colorClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      }
    case 'settling_started':
      return {
        icon: 'scale',
        colorClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      }
    case 'settlement_requested':
    case 'settlement_updated':
      return {
        icon: 'banknote',
        colorClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      }
    default:
      return {
        icon: 'bell',
        colorClass: 'bg-secondary text-foreground',
      }
  }
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (diffSec < 60) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

async function toggleOpen() {
  isOpen.value = !isOpen.value
  if (isOpen.value) {
    await notificationsStore.fetchNotifications(notificationsStore.hasLoaded)
  }
}

async function handleSelectNotification(item: NotificationItem) {
  isOpen.value = false
  if (!item.isRead) {
    void notificationsStore.markAsRead(item.id)
  }
  if (item.actionUrl) {
    await router.push(item.actionUrl)
  }
}

function handleDocumentClick(event: MouseEvent) {
  if (!isOpen.value) return
  if (containerRef.value && !containerRef.value.contains(event.target as Node)) {
    isOpen.value = false
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isOpen.value) {
    isOpen.value = false
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && authStore.loggedIn) {
    void notificationsStore.fetchNotifications(true)
  }
}

watch(
  () => authStore.user?.id,
  (userId) => {
    if (userId) {
      void notificationsStore.fetchNotifications(true)
    } else {
      isOpen.value = false
      notificationsStore.clear()
    }
  },
  { immediate: true },
)

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleKeydown)
  document.addEventListener('visibilitychange', handleVisibilityChange)

  pollTimer = setInterval(() => {
    if (authStore.loggedIn && document.visibilityState === 'visible') {
      void notificationsStore.fetchNotifications(true)
    }
  }, 60_000)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleKeydown)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
})
</script>

<template>
  <div ref="containerRef" class="relative">
    <Button
      variant="outline"
      size="sm"
      class="relative px-2.5"
      aria-label="Notifications"
      :aria-expanded="isOpen"
      @click="toggleOpen"
    >
      <LucideIcon name="bell" class="h-4 w-4" />
      <span
        v-if="notificationsStore.unreadCount > 0"
        class="absolute -top-1.5 -right-1.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-extrabold leading-none text-white shadow-xs ring-2 ring-card"
      >
        {{ badgeLabel }}
      </span>
    </Button>

    <!-- Dropdown Panel -->
    <div
      v-if="isOpen"
      class="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-16 sm:top-full sm:mt-2 z-50 sm:w-96 max-h-[75vh] flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
    >
      <!-- Header -->
      <div class="flex items-center justify-between gap-2 border-b border-border px-4 py-3 bg-secondary/40">
        <div class="flex items-center gap-2">
          <LucideIcon name="bell" class="w-4 h-4 text-primary" />
          <h3 class="text-sm font-bold text-foreground">Notifications</h3>
          <Badge v-if="notificationsStore.unreadCount > 0" variant="default" class="text-[10px] px-1.5 py-0">
            {{ notificationsStore.unreadCount }} new
          </Badge>
        </div>

        <button
          v-if="notificationsStore.unreadCount > 0"
          type="button"
          class="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
          @click="notificationsStore.markAllAsRead()"
        >
          <LucideIcon name="check-check" class="w-3.5 h-3.5" />
          <span>Mark all read</span>
        </button>
      </div>

      <!-- Notification Items -->
      <div class="overflow-y-auto divide-y divide-border/70">
        <div
          v-if="notificationsStore.isLoading && !notificationsStore.hasLoaded"
          class="p-6 text-center text-xs text-muted-foreground"
        >
          Loading notifications...
        </div>

        <div
          v-else-if="notificationsStore.items.length === 0"
          class="p-8 text-center space-y-2"
        >
          <div class="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
            <LucideIcon name="bell" class="w-5 h-5" />
          </div>
          <p class="text-xs font-semibold text-foreground">You're all caught up</p>
          <p class="text-[11px] text-muted-foreground">
            Outing invites, new expenses, and settlement updates will show up here.
          </p>
        </div>

        <button
          v-for="item in notificationsStore.items"
          v-else
          :key="item.id"
          type="button"
          class="w-full text-left px-4 py-3 flex items-start gap-3 transition-colors hover:bg-accent/60 cursor-pointer"
          :class="!item.isRead ? 'bg-primary/[0.04]' : ''"
          @click="handleSelectNotification(item)"
        >
          <div
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl mt-0.5"
            :class="getNotificationMeta(item.type).colorClass"
          >
            <LucideIcon :name="getNotificationMeta(item.type).icon" class="w-4 h-4" />
          </div>

          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-start justify-between gap-2">
              <p
                class="text-xs leading-snug line-clamp-1"
                :class="!item.isRead ? 'font-bold text-foreground' : 'font-semibold text-foreground/85'"
              >
                {{ item.title }}
              </p>
              <span class="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
                {{ formatRelativeTime(item.createdAt) }}
              </span>
            </div>
            <p class="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">
              {{ item.body }}
            </p>
          </div>

          <span
            v-if="!item.isRead"
            class="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary"
            aria-label="Unread"
          />
        </button>
      </div>
    </div>
  </div>
</template>
