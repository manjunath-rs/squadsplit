<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import { isOutingPlanExpired } from '~~/shared/utils/outingExpiration'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const outingStore = useOutingStore()
const notificationsStore = useNotificationsStore()
const toast = useToast()
const { copy } = useClipboard()

const outingId = computed(() => String(route.params.id))
const outingLoadError = ref<string | null>(null)

const { refresh: refreshOuting } = await useAsyncData(
  () => `outing-${outingId.value}`,
  async () => {
    outingLoadError.value = null
    try {
      return await outingStore.fetchOutingById(outingId.value)
    } catch (err: any) {
      outingStore.currentOuting = null
      outingLoadError.value =
        err?.data?.statusMessage ||
        err?.statusMessage ||
        'You no longer have access to this outing, or it was removed.'
      return null
    }
  },
  { watch: [outingId] },
)

// If the user signs in or switches accounts while on this page, reload the outing cleanly
watch(
  () => authStore.user?.id,
  async (newUserId, oldUserId) => {
    if (newUserId && newUserId !== oldUserId) {
      await refreshOuting()
    }
  },
)

const hasExpensesToSettle = computed(
  () =>
    outingStore.expenses.length > 0 ||
    outingStore.settlementHistory.length > 0 ||
    outingStore.currentOuting?.status === 'settling',
)

const isSettlingPriority = computed(
  () => outingStore.currentOuting?.status === 'settling',
)

const isExpensesPriority = computed(
  () => Boolean(outingStore.currentOuting && outingStore.currentOuting.status !== 'planning'),
)

const showSquadTab = computed(
  () =>
    !outingStore.currentOuting ||
    outingStore.currentOuting.status === 'planning' ||
    outingStore.summary.pendingApprovalCount > 0,
)

const visibleTabCount = computed(() => {
  let count = 1 // Expenses is always visible
  if (hasExpensesToSettle.value) count += 1
  if (showSquadTab.value) count += 1
  return count
})

const activeTab = ref<'members' | 'expenses' | 'balances'>(
  outingStore.currentOuting?.status === 'settling' && hasExpensesToSettle.value
    ? 'balances'
    : outingStore.currentOuting?.status && outingStore.currentOuting.status !== 'planning'
      ? 'expenses'
      : 'members',
)

watch(
  () => [outingStore.currentOuting?.status, showSquadTab.value] as const,
  ([newStatus, canShowSquad], [oldStatus]) => {
    if (newStatus === 'settling' && oldStatus !== 'settling' && hasExpensesToSettle.value) {
      activeTab.value = 'balances'
    } else if (newStatus === 'active' && oldStatus === 'planning') {
      activeTab.value = 'expenses'
    } else if (newStatus === 'planning' && oldStatus && oldStatus !== 'planning') {
      activeTab.value = 'members'
    } else if (!canShowSquad && activeTab.value === 'members') {
      activeTab.value =
        newStatus === 'settling' && hasExpensesToSettle.value ? 'balances' : 'expenses'
    }
  },
)

const isRescheduleModalOpen = ref(false)
const isSavingDate = ref(false)
const syncTitleWithNewDate = ref(true)

const isShareModalOpen = ref(false)
const shareModalJustCreated = ref(false)
const isUpdatingRsvp = ref(false)
const isStartSettlingModalOpen = ref(false)
const isStartingSettling = ref(false)

const canStartSettlingUp = computed(
  () =>
    Boolean(
      outingStore.isOrganizer &&
        outingStore.currentOuting?.status === 'active' &&
        outingStore.expenses.length > 0,
    ),
)

async function handleConfirmStartSettling() {
  if (!outingStore.currentOuting || !canStartSettlingUp.value) return
  try {
    isStartingSettling.value = true
    await outingStore.updateOuting(outingId.value, { status: 'settling' })
    isStartSettlingModalOpen.value = false
    activeTab.value = 'balances'
    toast.add({
      title: 'Moved to Settling Up!',
      description: 'Balances & Settle Up is now active and squad members have been notified.',
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not start Settling Up',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    isStartingSettling.value = false
  }
}

const isPendingMyRsvp = computed(
  () =>
    Boolean(
      outingStore.myMember &&
        outingStore.myMember.role !== 'organizer' &&
        outingStore.myMember.joinStatus === 'joined' &&
        outingStore.myMember.rsvpStatus === 'pending',
    ),
)

function openShareModal(justCreated = false) {
  shareModalJustCreated.value = justCreated
  isShareModalOpen.value = true
}

async function handleRespondToInvite(status: 'going' | 'maybe' | 'not_going') {
  const myMember = outingStore.myMember
  if (!myMember) return
  try {
    isUpdatingRsvp.value = true
    await outingStore.updateMember(outingId.value, myMember.id, { rsvpStatus: status })
    await notificationsStore.fetchNotifications(true)
    const labelMap = {
      going: "You accepted the invite and are marked as Going!",
      maybe: "You're marked as Maybe.",
      not_going: "You declined this invitation (Not Going).",
    }
    toast.add({
      title: status === 'going' ? 'Invitation Accepted!' : status === 'maybe' ? 'Marked as Maybe' : 'Invitation Declined',
      description: labelMap[status],
      variant: status === 'not_going' ? 'default' : 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not update RSVP',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    isUpdatingRsvp.value = false
  }
}

const isDeleteModalOpen = ref(false)
const isDeletingOuting = ref(false)
const isCancellingDelete = ref(false)

const isDeleteDisabledStage = computed(() => {
  const s = outingStore.currentOuting?.status
  return s === 'settling' || s === 'completed'
})

const requiredDeleteConfirmMembers = computed(() =>
  outingStore.members.filter(
    (m) => m.joinStatus === 'joined' && m.rsvpStatus !== 'not_going',
  ),
)

const deleteApprovalMemberIds = computed<string[]>(() => {
  const raw = outingStore.currentOuting?.deleteApprovals
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : []
  } catch {
    return []
  }
})

const hasActiveDeleteRequest = computed(
  () =>
    outingStore.currentOuting?.status === 'active' &&
    deleteApprovalMemberIds.value.length > 0,
)

const hasCurrentUserApprovedDelete = computed(() => {
  const myId = outingStore.myMember?.id
  return Boolean(myId && deleteApprovalMemberIds.value.includes(myId))
})

const pendingDeleteConfirmNames = computed(() =>
  requiredDeleteConfirmMembers.value
    .filter((m) => !deleteApprovalMemberIds.value.includes(m.id))
    .map((m) => m.displayName),
)

const travelModeBadgeMeta: Record<string, { label: string; icon: string }> = {
  car: { label: 'By Car', icon: 'car' },
  bus: { label: 'By Bus', icon: 'bus' },
  train: { label: 'By Train', icon: 'train-front' },
  flight: { label: 'By Flight', icon: 'plane' },
  bike: { label: 'By Bike', icon: 'bike' },
}

const currentTripTravelMeta = computed(() => {
  const outing = outingStore.currentOuting
  if (!outing || outing.category !== 'trip' || !outing.travelMode) return null
  return travelModeBadgeMeta[outing.travelMode] || null
})

function formatDateInput(date: Date): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function extractTimeInput(iso?: string | null): string {
  if (!iso) return '20:00'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '20:00'
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

const rescheduleForm = reactive({
  eventDate: '',
  eventTime: '20:00',
  endDate: '',
})

const dinnerTimePresets = [
  { label: '11:00 AM (Brunch)', value: '11:00' },
  { label: '1:00 PM (Lunch)', value: '13:00' },
  { label: '5:00 PM (Cafe)', value: '17:00' },
  { label: '8:00 PM (Dinner)', value: '20:00' },
  { label: '9:00 PM (Late Dinner)', value: '21:00' },
] as const

// Keep To Date >= From Date in reschedule dialog
watch(
  () => rescheduleForm.eventDate,
  (newFrom) => {
    if (newFrom && rescheduleForm.endDate && rescheduleForm.endDate < newFrom) {
      rescheduleForm.endDate = newFrom
    }
  },
)

const isActivityCompleted = computed(() => {
  const outing = outingStore.currentOuting
  if (!outing) return false
  if (outing.status === 'completed' || outing.status === 'settling') return true
  if (
    (outingStore.expenses.length > 0 || outingStore.settlementHistory.length > 0) &&
    outingStore.suggestedSettlements.length === 0
  ) {
    return true
  }
  return false
})

const hasReachedScheduledTime = computed(() => {
  const outing = outingStore.currentOuting
  if (!outing?.eventDate) return false
  const parsed = new Date(outing.eventDate)
  if (Number.isNaN(parsed.getTime())) return false

  const now = new Date()
  if (outing.category === 'restaurant') {
    return now.getTime() >= parsed.getTime()
  }
  const startOfDay = new Date(parsed)
  startOfDay.setHours(0, 0, 0, 0)
  return now.getTime() >= startOfDay.getTime()
})

const canChangeOutingDate = computed(() => {
  const outing = outingStore.currentOuting
  if (!outing || !outingStore.isOrganizer) return false
  if (isActivityCompleted.value) return false
  if (outing.status === 'active' && hasReachedScheduledTime.value) return false
  return true
})

const isDateExpired = computed(() => {
  if (isActivityCompleted.value) return false
  return isOutingPlanExpired(outingStore.currentOuting, {
    hasExpenses: outingStore.expenses.length > 0,
  })
})

watch(
  isDateExpired,
  (expired) => {
    if (expired && activeTab.value === 'expenses') {
      activeTab.value = 'members'
    }
  },
  { immediate: true },
)

function openRescheduleModal() {
  const outing = outingStore.currentOuting
  if (!outing || !canChangeOutingDate.value) return

  if (outing.eventDate && !isDateExpired.value) {
    const start = new Date(outing.eventDate)
    rescheduleForm.eventDate = !Number.isNaN(start.getTime())
      ? formatDateInput(start)
      : formatDateInput(new Date())
  } else {
    rescheduleForm.eventDate = formatDateInput(new Date())
  }

  rescheduleForm.eventTime = extractTimeInput(outing.eventDate)

  if (outing.category === 'trip') {
    if (outing.endDate && !isDateExpired.value) {
      const end = new Date(outing.endDate)
      rescheduleForm.endDate = !Number.isNaN(end.getTime())
        ? formatDateInput(end)
        : rescheduleForm.eventDate
    } else {
      const start = new Date(`${rescheduleForm.eventDate}T00:00:00`)
      const nextDay = new Date(start)
      nextDay.setDate(start.getDate() + 1)
      rescheduleForm.endDate = formatDateInput(nextDay)
    }
  } else {
    rescheduleForm.endDate = ''
  }

  syncTitleWithNewDate.value = true
  isRescheduleModalOpen.value = true
}

function applyTabFromQuery(tabParam: unknown) {
  if (tabParam === 'expenses' && !isDateExpired.value) {
    activeTab.value = 'expenses'
  } else if (tabParam === 'balances' && hasExpensesToSettle.value) {
    activeTab.value = 'balances'
  } else if (tabParam === 'members' && showSquadTab.value) {
    activeTab.value = 'members'
  }
}

watch(
  () => route.query.tab,
  (tabParam) => {
    if (tabParam) {
      applyTabFromQuery(tabParam)
    }
  },
  { immediate: true },
)

onMounted(async () => {
  if (
    authStore.loggedIn &&
    (!outingStore.currentOuting || outingStore.currentOuting.id !== outingId.value)
  ) {
    await refreshOuting()
  }

  if (route.query.created === '1') {
    openShareModal(true)
    const { created: _removed, ...restQuery } = route.query
    router.replace({ query: restQuery })
  } else if (route.query.reschedule === '1' && outingStore.isOrganizer) {
    openRescheduleModal()
    router.replace({ query: {} })
  } else if (route.query.delete === '1' && outingStore.isOrganizer) {
    isDeleteModalOpen.value = true
    router.replace({ query: {} })
  }
})

async function handleConfirmDeleteOuting() {
  if (!outingStore.currentOuting) return
  const title = outingStore.currentOuting.title
  try {
    isDeletingOuting.value = true
    const result = await outingStore.deleteOuting(outingId.value)
    isDeleteModalOpen.value = false

    if (result?.deleted) {
      toast.add({
        title: 'Outing Deleted',
        description: `"${title}" has been permanently removed.`,
        variant: 'success',
      })
      await router.push('/')
    } else {
      toast.add({
        title: 'Delete Confirmation Recorded',
        description: `Waiting for ${pendingDeleteConfirmNames.value.join(', ') || 'other joined members'} to confirm deletion.`,
        variant: 'warning',
      })
    }
  } catch (err: any) {
    toast.add({
      title: 'Could not delete outing',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    isDeletingOuting.value = false
  }
}

async function handleCancelDeleteRequest() {
  try {
    isCancellingDelete.value = true
    await outingStore.cancelDeleteOutingRequest(outingId.value)
    toast.add({
      title: 'Delete Request Cancelled',
      description: 'The outing will remain active.',
      variant: 'default',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not cancel delete request',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    isCancellingDelete.value = false
  }
}

function getUpcomingDayDate(targetDay: number): string {
  const now = new Date()
  const currentDay = now.getDay()
  let diff = (targetDay - currentDay + 7) % 7
  if (diff === 0) diff = 7
  const target = new Date(now)
  target.setDate(now.getDate() + diff)
  return formatDateInput(target)
}

function applyReschedulePreset(
  preset: 'today' | 'tomorrow' | 'friday' | 'saturday' | 'sunday' | 'weekend' | 'long_weekend',
) {
  const now = new Date()
  if (preset === 'today') {
    const d = formatDateInput(now)
    rescheduleForm.eventDate = d
    rescheduleForm.endDate = d
  } else if (preset === 'tomorrow') {
    const tom = new Date(now)
    tom.setDate(now.getDate() + 1)
    const d = formatDateInput(tom)
    rescheduleForm.eventDate = d
    rescheduleForm.endDate = d
  } else if (preset === 'friday') {
    const fri = getUpcomingDayDate(5)
    rescheduleForm.eventDate = fri
    rescheduleForm.endDate = fri
  } else if (preset === 'saturday') {
    const sat = getUpcomingDayDate(6)
    rescheduleForm.eventDate = sat
    rescheduleForm.endDate = sat
  } else if (preset === 'sunday') {
    const sun = getUpcomingDayDate(0)
    rescheduleForm.eventDate = sun
    rescheduleForm.endDate = sun
  } else if (preset === 'weekend') {
    const satStr = getUpcomingDayDate(6)
    const satDate = new Date(`${satStr}T00:00:00`)
    const sunDate = new Date(satDate)
    sunDate.setDate(satDate.getDate() + 1)
    rescheduleForm.eventDate = satStr
    rescheduleForm.endDate = formatDateInput(sunDate)
  } else if (preset === 'long_weekend') {
    const friStr = getUpcomingDayDate(5)
    const friDate = new Date(`${friStr}T00:00:00`)
    const sunDate = new Date(friDate)
    sunDate.setDate(friDate.getDate() + 2)
    rescheduleForm.eventDate = friStr
    rescheduleForm.endDate = formatDateInput(sunDate)
  }
}

const newShortDateMonthLabel = computed(() => {
  if (!rescheduleForm.eventDate) return ''
  const start = new Date(`${rescheduleForm.eventDate}T00:00:00`)
  if (Number.isNaN(start.getTime())) return ''
  const startDay = start.getDate()
  const startMonth = start.toLocaleDateString('en-IN', { month: 'short' })

  const isTrip = outingStore.currentOuting?.category === 'trip'
  if (!isTrip || !rescheduleForm.endDate || rescheduleForm.endDate === rescheduleForm.eventDate) {
    return `${startDay} ${startMonth}`
  }

  const end = new Date(`${rescheduleForm.endDate}T00:00:00`)
  if (Number.isNaN(end.getTime())) return `${startDay} ${startMonth}`
  const endDay = end.getDate()
  const endMonth = end.toLocaleDateString('en-IN', { month: 'short' })

  if (startMonth === endMonth) {
    return `${startDay}–${endDay} ${startMonth}`
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth}`
})

const updatedTitlePreview = computed(() => {
  const currentTitle = outingStore.currentOuting?.title || ''
  const newDatePart = newShortDateMonthLabel.value
  if (!newDatePart) return currentTitle

  // If current title already contains " • <OldDate>", replace the suffix after " • "
  if (currentTitle.includes(' • ')) {
    const basePart = currentTitle.split(' • ')[0]?.trim() || currentTitle
    return `${basePart} • ${newDatePart}`
  }
  return `${currentTitle} • ${newDatePart}`
})

async function handleSaveReschedule() {
  const outing = outingStore.currentOuting
  if (!outing || !rescheduleForm.eventDate) return

  if (
    outing.category === 'trip' &&
    rescheduleForm.endDate &&
    rescheduleForm.endDate < rescheduleForm.eventDate
  ) {
    toast.add({
      title: 'Invalid Date Range',
      description: 'To Date cannot be earlier than From Date.',
      variant: 'warning',
    })
    return
  }

  try {
    isSavingDate.value = true
    const startTimeStr =
      outing.category === 'restaurant' && rescheduleForm.eventTime
        ? `${rescheduleForm.eventTime}:00`
        : '12:00:00'

    const payload: {
      eventDate: string
      endDate: string | null
      title?: string
    } = {
      eventDate: new Date(`${rescheduleForm.eventDate}T${startTimeStr}`).toISOString(),
      endDate:
        outing.category === 'trip' && rescheduleForm.endDate
          ? new Date(`${rescheduleForm.endDate}T12:00:00`).toISOString()
          : null,
    }

    if (syncTitleWithNewDate.value && updatedTitlePreview.value.trim().length >= 2) {
      payload.title = updatedTitlePreview.value.trim()
    }

    await outingStore.updateOuting(outingId.value, payload)
    isRescheduleModalOpen.value = false

    toast.add({
      title: 'Outing Date Updated!',
      description: `Rescheduled to ${formatOutingDateRange(
        outingStore.currentOuting?.eventDate,
        outingStore.currentOuting?.endDate,
        outingStore.currentOuting?.category,
      )}.`,
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not update date',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    isSavingDate.value = false
  }
}

const pendingSettlementConfirmationsCount = computed(
  () =>
    outingStore.settlementHistory.filter((s) => s.status === 'pending_confirmation')
      .length,
)

watch(hasExpensesToSettle, (canSettle) => {
  if (!canSettle && activeTab.value === 'balances') {
    activeTab.value = 'expenses'
  }
})

const statusStageRank: Record<'planning' | 'active' | 'settling' | 'completed', number> = {
  planning: 0,
  active: 1,
  settling: 2,
  completed: 3,
}

const currentStageRank = computed(() => {
  const s = outingStore.currentOuting?.status || 'planning'
  return statusStageRank[s] ?? 0
})

const lifecycleSteps = computed<
  Array<{
    value: 'planning' | 'active' | 'settling' | 'completed'
    label: string
    rank: number
  }>
>(() => {
  if (!hasExpensesToSettle.value && currentStageRank.value <= 1) {
    return [
      { value: 'planning', label: 'Planning', rank: 0 },
      { value: 'active', label: 'Active', rank: 1 },
    ]
  }
  return [
    { value: 'planning', label: 'Planning', rank: 0 },
    { value: 'active', label: 'Active', rank: 1 },
    { value: 'settling', label: 'Settling Up', rank: 2 },
    { value: 'completed', label: 'Completed', rank: 3 },
  ]
})

const myPersonalNetBalance = computed(() => {
  const myId = outingStore.myMember?.id
  if (!myId) return 0
  const entry = outingStore.memberBalances.find((b) => b.memberId === myId)
  return entry?.netBalance || 0
})

function copyInviteLink() {
  if (!outingStore.currentOuting?.inviteCode) return
  const url = `${window.location.origin}/join/${outingStore.currentOuting.inviteCode}`
  copy(url)
  toast.add({
    title: 'Invite Link Copied!',
    description: 'Share this link on WhatsApp or group chats to invite friends.',
    variant: 'success',
  })
}

function formatMoney(paise: number | undefined | null, currency = 'INR') {
  const amount = (paise || 0) / 100
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount)
}

function formatOutingDateRange(
  startIso?: string | null,
  endIso?: string | null,
  category?: string,
) {
  if (!startIso) return null
  const start = new Date(startIso)
  if (Number.isNaN(start.getTime())) return null
  const startStr = start.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  if (category === 'restaurant' || !endIso) {
    const timeStr = start.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    return category === 'restaurant' ? `${startStr} • ${timeStr}` : startStr
  }

  const end = new Date(endIso)
  if (Number.isNaN(end.getTime())) return startStr
  const endStr = end.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  if (startStr === endStr) return startStr
  const startShort = start.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })
  return `${startShort} – ${endStr}`
}
</script>

<template>
  <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
    <!-- 1. Top Breadcrumb & Quick Actions Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <Button
        to="/"
        variant="ghost"
        size="sm"
        icon="arrow-left"
        class="text-muted-foreground hover:text-foreground -ml-2"
      >
        Back to My Outings
      </Button>

      <div v-if="outingStore.currentOuting" class="flex flex-wrap items-center gap-2">
        <!-- Read-Only Automatic Outing Lifecycle Progress Stepper -->
        <div
          class="inline-flex items-center rounded-xl border border-border bg-secondary/70 p-1 text-xs font-medium select-none"
          title="Outing stage updates automatically as friends accept, expenses are logged, and payments are settled"
        >
          <div
            v-for="step in lifecycleSteps"
            :key="step.value"
            class="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-all"
            :class="
              outingStore.currentOuting.status === step.value
                ? step.value === 'completed'
                  ? 'bg-emerald-600 text-white shadow-2xs font-bold'
                  : 'bg-card text-primary shadow-2xs font-bold border border-primary/25'
                : step.rank < currentStageRank
                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  : 'text-muted-foreground/60'
            "
          >
            <LucideIcon
              v-if="step.rank < currentStageRank || (step.value === 'completed' && outingStore.currentOuting.status === 'completed')"
              name="check-circle-2"
              class="w-3.5 h-3.5 shrink-0"
            />
            <span
              v-else-if="outingStore.currentOuting.status === step.value"
              class="h-1.5 w-1.5 rounded-full bg-primary shrink-0"
            />
            <span>{{ step.label }}</span>
          </div>
        </div>

        <template
          v-if="
            outingStore.currentOuting.status === 'planning' ||
            outingStore.currentOuting.status === 'active'
          "
        >
          <Button
            v-if="!showSquadTab"
            :variant="activeTab === 'members' ? 'default' : 'outline'"
            size="sm"
            icon="user-plus"
            @click="activeTab = activeTab === 'members' ? 'expenses' : 'members'"
          >
            {{ activeTab === 'members' ? 'Back to Expenses' : `Squad & Invite (${outingStore.summary.memberCount})` }}
          </Button>

          <Button
            variant="outline"
            size="sm"
            icon="share-2"
            @click="openShareModal(false)"
          >
            Share Plan
          </Button>
        </template>

        <Button
          v-if="outingStore.isOrganizer"
          variant="outline"
          size="sm"
          icon="trash-2"
          :disabled="isDeleteDisabledStage || hasActiveDeleteRequest"
          :class="
            isDeleteDisabledStage || hasActiveDeleteRequest
              ? 'opacity-50 cursor-not-allowed text-muted-foreground border-border'
              : 'text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30'
          "
          :title="
            isDeleteDisabledStage
              ? 'Delete is disabled during Settling Up and Completed stages'
              : hasActiveDeleteRequest
                ? 'Waiting for other members to confirm deletion'
                : outingStore.currentOuting.status === 'active'
                  ? 'Request confirmation from squad members to delete this active outing'
                  : 'Delete this planning outing'
          "
          @click="!isDeleteDisabledStage && !hasActiveDeleteRequest && (isDeleteModalOpen = true)"
        >
          {{
            isDeleteDisabledStage
              ? 'Delete Locked'
              : hasActiveDeleteRequest
                ? 'Delete Pending'
                : outingStore.currentOuting.status === 'active'
                  ? 'Request Delete'
                  : 'Delete'
          }}
        </Button>
      </div>
    </div>

    <!-- ACTIVE OUTING DELETE CONFIRMATION BANNER (Shown when organizer requests deletion during Active stage) -->
    <div
      v-if="hasActiveDeleteRequest"
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3.5"
    >
      <div class="flex items-start sm:items-center gap-3">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-destructive text-white">
          <LucideIcon name="trash-2" class="w-4 h-4" />
        </div>
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-sm font-bold text-destructive">
              Outing Deletion Requested ({{ deleteApprovalMemberIds.length }} / {{ requiredDeleteConfirmMembers.length }} confirmed)
            </p>
            <Badge variant="destructive" class="text-[10px] px-1.5 py-0">
              Requires Squad Confirmation
            </Badge>
          </div>
          <p class="text-xs text-muted-foreground mt-0.5">
            Because this outing is <strong>Active</strong>, all joined members must confirm before it is deleted.
            <template v-if="pendingDeleteConfirmNames.length > 0">
              Waiting for: <strong class="text-foreground">{{ pendingDeleteConfirmNames.join(', ') }}</strong>.
            </template>
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <Button
          v-if="!hasCurrentUserApprovedDelete"
          size="sm"
          variant="destructive"
          icon="check"
          class="font-semibold"
          :loading="isDeletingOuting"
          @click="handleConfirmDeleteOuting"
        >
          Confirm Delete Outing
        </Button>
        <Badge v-else variant="outline" class="text-xs py-1 px-2.5">
          ✓ You confirmed
        </Badge>

        <Button
          size="sm"
          variant="outline"
          icon="x"
          class="font-semibold"
          :loading="isCancellingDelete"
          @click="handleCancelDeleteRequest"
        >
          {{ outingStore.isOrganizer ? 'Cancel Delete Request' : 'Keep Outing (Decline)' }}
        </Button>
      </div>
    </div>

    <!-- ACCESS ERROR / REMOVED OUTING FALLBACK CARD -->
    <Card
      v-if="outingLoadError && !outingStore.currentOuting"
      class="p-8 text-center space-y-4 border-dashed max-w-lg mx-auto"
    >
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <LucideIcon name="alert-circle" class="w-6 h-6" />
      </div>
      <div class="space-y-1">
        <h2 class="text-base font-bold text-foreground">Unable to Open Outing</h2>
        <p class="text-xs text-muted-foreground leading-relaxed">
          {{ outingLoadError }}
        </p>
      </div>
      <div class="pt-1 flex justify-center">
        <Button to="/" variant="default" size="sm" icon="arrow-left">
          Back to My Outings
        </Button>
      </div>
    </Card>

    <!-- INVITATION RSVP BANNER (Shown when an auto-linked friend has a pending RSVP) -->
    <div
      v-if="outingStore.currentOuting && isPendingMyRsvp && !isDateExpired"
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-primary/40 bg-primary/[0.08] px-4 py-3.5 shadow-2xs"
    >
      <div class="flex items-start sm:items-center gap-3">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
          <LucideIcon name="party-popper" class="w-4 h-4" />
        </div>
        <div>
          <p class="text-sm font-bold text-foreground">
            You've been invited to this outing!
          </p>
          <p class="text-xs text-muted-foreground mt-0.5">
            Accept or decline this invitation so the squad knows if you're joining.
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <Button
          size="sm"
          variant="default"
          icon="check"
          class="font-bold"
          :loading="isUpdatingRsvp"
          @click="handleRespondToInvite('going')"
        >
          Accept Invitation
        </Button>
        <Button
          size="sm"
          variant="outline"
          class="font-semibold"
          :disabled="isUpdatingRsvp"
          @click="handleRespondToInvite('maybe')"
        >
          Maybe
        </Button>
        <Button
          size="sm"
          variant="ghost"
          class="text-muted-foreground hover:text-destructive"
          :disabled="isUpdatingRsvp"
          @click="handleRespondToInvite('not_going')"
        >
          Decline
        </Button>
      </div>
    </div>

    <!-- EXPIRED PLAN DATE ALERT BANNER -->
    <div
      v-if="outingStore.currentOuting && isDateExpired"
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3.5"
    >
      <div class="flex items-start sm:items-center gap-3">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white">
          <LucideIcon name="calendar-clock" class="w-5 h-5" />
        </div>
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-sm font-bold text-amber-800 dark:text-amber-300">
              Planned Outing Date Has Expired
            </p>
            <Badge variant="warning" class="text-[10px] px-1.5 py-0">
              {{
                formatOutingDateRange(
                  outingStore.currentOuting.eventDate,
                  outingStore.currentOuting.endDate,
                  outingStore.currentOuting.category,
                )
              }}
            </Badge>
          </div>
          <p class="text-xs text-amber-700/90 dark:text-amber-300/80 mt-0.5">
            The planned date for this outing has passed, so logging expenses is disabled. You can update the date to reschedule or delete this outing.
          </p>
        </div>
      </div>

      <div v-if="outingStore.isOrganizer" class="flex flex-wrap items-center gap-2 shrink-0">
        <Button
          size="sm"
          variant="default"
          icon="calendar"
          class="font-semibold"
          @click="openRescheduleModal"
        >
          Update Date
        </Button>
        <Button
          size="sm"
          variant="destructive"
          icon="trash-2"
          class="font-semibold"
          @click="isDeleteModalOpen = true"
        >
          Delete Outing
        </Button>
      </div>
    </div>

    <!-- 2. Clean Outing Header + 4-Column KPI Summary Row -->
    <div v-if="outingStore.currentOuting" class="space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <Badge variant="default" class="capitalize">
              {{
                outingStore.currentOuting.category === 'restaurant'
                  ? 'Dinner & Cafe'
                  : outingStore.currentOuting.category
              }}
            </Badge>
            <Badge
              v-if="currentTripTravelMeta"
              variant="secondary"
              class="inline-flex items-center gap-1 font-semibold"
            >
              <LucideIcon :name="currentTripTravelMeta.icon" class="w-3.5 h-3.5 text-primary" />
              <span>{{ currentTripTravelMeta.label }}</span>
            </Badge>
            <Badge v-if="!outingStore.isOrganizer" variant="outline" class="capitalize">
              {{ outingStore.currentOuting.status }}
            </Badge>
            <span
              v-if="outingStore.currentOuting.location"
              class="text-xs text-muted-foreground flex items-center gap-1 font-medium"
            >
              <LucideIcon name="map-pin" class="w-3.5 h-3.5 text-primary" />
              {{ outingStore.currentOuting.location }}
            </span>

            <!-- Highlighted Date Badge + Change Date Action -->
            <div
              v-if="
                formatOutingDateRange(
                  outingStore.currentOuting.eventDate,
                  outingStore.currentOuting.endDate,
                  outingStore.currentOuting.category,
                )
              "
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold border transition-colors"
              :class="
                isDateExpired
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-border bg-secondary/70 text-foreground'
              "
            >
              <LucideIcon
                :name="isDateExpired ? 'alert-triangle' : 'calendar'"
                class="w-3.5 h-3.5"
                :class="isDateExpired ? 'text-amber-600 dark:text-amber-400' : 'text-primary'"
              />
              <span>
                {{
                  formatOutingDateRange(
                    outingStore.currentOuting.eventDate,
                    outingStore.currentOuting.endDate,
                    outingStore.currentOuting.category,
                  )
                }}
              </span>
              <span
                v-if="isDateExpired"
                class="rounded bg-amber-500/20 px-1.5 py-0 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200"
              >
                Expired
              </span>

              <button
                v-if="canChangeOutingDate"
                type="button"
                class="ml-1 inline-flex items-center gap-0.5 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                @click="openRescheduleModal"
              >
                <LucideIcon name="pencil" class="w-3 h-3" />
                <span>Change</span>
              </button>
            </div>

            <!-- Add Date Button if no date was set initially -->
            <button
              v-else-if="canChangeOutingDate"
              type="button"
              class="inline-flex items-center gap-1 rounded-full border border-dashed border-primary/40 bg-primary/5 px-2.5 py-0.5 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
              @click="openRescheduleModal"
            >
              <LucideIcon name="calendar-plus" class="w-3.5 h-3.5" />
              <span>Set Outing Date</span>
            </button>
          </div>

          <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {{ outingStore.currentOuting.title }}
          </h1>

          <p v-if="outingStore.currentOuting.description" class="text-xs text-muted-foreground">
            {{ outingStore.currentOuting.description }}
          </p>
        </div>

        <!-- Primary Date Action (Organizer) OR Member RSVP Quick Switcher (Invited Member) -->
        <div class="flex flex-wrap items-center gap-2">
          <div
            v-if="
              outingStore.myMember &&
              !outingStore.isOrganizer &&
              outingStore.myMember.joinStatus === 'joined' &&
              outingStore.myMember.rsvpStatus !== 'pending' &&
              outingStore.expenses.length === 0 &&
              !isDateExpired
            "
            class="inline-flex items-center gap-1 rounded-xl border border-border bg-secondary/50 p-1 text-xs"
          >
            <span class="px-1.5 text-[11px] font-semibold text-muted-foreground">Your RSVP:</span>
            <button
              type="button"
              class="rounded-lg px-2 py-1 font-semibold transition cursor-pointer"
              :class="
                outingStore.myMember.rsvpStatus === 'going'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              "
              :disabled="isUpdatingRsvp"
              @click="handleRespondToInvite('going')"
            >
              Going
            </button>
            <button
              type="button"
              class="rounded-lg px-2 py-1 font-semibold transition cursor-pointer"
              :class="
                outingStore.myMember.rsvpStatus === 'maybe'
                  ? 'bg-sky-600 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              "
              :disabled="isUpdatingRsvp"
              @click="handleRespondToInvite('maybe')"
            >
              Maybe
            </button>
            <button
              type="button"
              class="rounded-lg px-2 py-1 font-semibold transition cursor-pointer"
              :class="
                outingStore.myMember.rsvpStatus === 'not_going'
                  ? 'bg-rose-600 text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              "
              :disabled="isUpdatingRsvp"
              @click="handleRespondToInvite('not_going')"
            >
              Not Going
            </button>
          </div>

          <Button
            v-if="canStartSettlingUp"
            variant="default"
            size="sm"
            icon="scale"
            class="font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
            @click="isStartSettlingModalOpen = true"
          >
            Start Settling Up
          </Button>

          <Button
            v-if="canChangeOutingDate"
            variant="outline"
            size="sm"
            icon="calendar"
            @click="openRescheduleModal"
          >
            {{ isDateExpired ? 'Reschedule Date' : 'Change Date' }}
          </Button>
        </div>
      </div>

      <!-- Responsive Button-Style Section Tabs (Squad & Invite shown only during Planning; Expenses & Settle Up 2-button bar once Active) -->
      <div
        v-if="visibleTabCount > 1"
        class="rounded-2xl border border-border bg-secondary/50 p-1.5 grid sm:inline-flex gap-1.5 sm:gap-2 w-full sm:w-auto"
        :class="visibleTabCount === 3 ? 'grid-cols-3' : 'grid-cols-2'"
      >
        <!-- Tab Button: Expenses -->
        <button
          type="button"
          :disabled="isDateExpired"
          :aria-disabled="isDateExpired"
          :title="
            isDateExpired
              ? 'Expenses are disabled because this plan date has expired. Reschedule the outing date to enable expenses.'
              : undefined
          "
          class="relative flex items-center justify-center gap-2 rounded-xl border px-3 sm:px-4 py-2.5 text-center text-xs sm:text-sm transition-all select-none"
          :class="[
            isSettlingPriority ? 'order-2' : isExpensesPriority ? 'order-1' : 'order-2',
            isDateExpired
              ? 'border-border bg-card/60 text-muted-foreground opacity-55 cursor-not-allowed font-semibold'
              : activeTab === 'expenses'
                ? 'border-primary bg-primary text-primary-foreground font-bold shadow-sm cursor-pointer'
                : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent/60 font-semibold shadow-2xs cursor-pointer',
          ]"
          @click="!isDateExpired && (activeTab = 'expenses')"
        >
          <LucideIcon :name="isDateExpired ? 'lock' : 'receipt'" class="w-4 h-4 shrink-0" />
          <span>Expenses</span>
          <span
            v-if="isDateExpired"
            class="inline-flex items-center justify-center rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-700 dark:text-amber-300 shrink-0"
          >
            Expired
          </span>
          <span
            v-else
            class="inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] sm:text-[11px] font-extrabold leading-none shrink-0"
            :class="
              activeTab === 'expenses'
                ? 'bg-primary-foreground/20 text-primary-foreground'
                : 'bg-secondary text-foreground'
            "
          >
            {{ outingStore.expenses.length }}
          </span>
        </button>

        <!-- Tab Button: Balances & Settle Up -->
        <button
          v-if="hasExpensesToSettle"
          type="button"
          class="relative flex items-center justify-center gap-2 rounded-xl border px-3 sm:px-4 py-2.5 text-center text-xs sm:text-sm transition-all cursor-pointer select-none"
          :class="[
            isSettlingPriority ? 'order-1' : isExpensesPriority ? 'order-2' : 'order-3',
            activeTab === 'balances'
              ? isSettlingPriority
                ? 'border-primary bg-primary text-primary-foreground font-bold shadow-md ring-2 ring-amber-500/50 ring-offset-1 ring-offset-card'
                : 'border-primary bg-primary text-primary-foreground font-bold shadow-sm'
              : isSettlingPriority
                ? 'border-amber-500/60 bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:border-amber-500 hover:bg-amber-500/20 font-bold shadow-xs ring-1 ring-amber-500/30'
                : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent/60 font-semibold shadow-2xs',
          ]"
          @click="activeTab = 'balances'"
        >
          <!-- Floating Corner Pending Confirmation Badge on Mobile, Inline on Desktop -->
          <span
            v-if="pendingSettlementConfirmationsCount > 0"
            class="absolute -top-1.5 -right-1 sm:static sm:order-last inline-flex items-center justify-center rounded-full border border-background sm:border-amber-500/40 bg-amber-500 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold leading-none text-white shadow-xs"
            :title="`${pendingSettlementConfirmationsCount} payment(s) awaiting receiver confirmation`"
          >
            {{ pendingSettlementConfirmationsCount }}<span class="hidden md:inline">&nbsp;confirm</span>
          </span>

          <span
            v-if="isSettlingPriority"
            class="h-2 w-2 rounded-full animate-pulse shrink-0"
            :class="activeTab === 'balances' ? 'bg-amber-300' : 'bg-amber-500'"
          />
          <LucideIcon name="scale" class="w-4 h-4 shrink-0" />
          <span class="sm:hidden">Settle Up</span>
          <span class="hidden sm:inline">Balances &amp; Settle Up</span>
          <span
            v-if="outingStore.suggestedSettlements.length > 0"
            class="inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] sm:text-[11px] font-extrabold leading-none shrink-0"
            :class="
              activeTab === 'balances'
                ? 'bg-primary-foreground/20 text-primary-foreground'
                : isSettlingPriority
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                  : 'bg-primary/12 text-primary'
            "
          >
            {{ outingStore.suggestedSettlements.length }}
          </span>
        </button>

        <!-- Tab Button: Squad & Invite (Shown only while Outing is in Planning stage or has pending approvals) -->
        <button
          v-if="showSquadTab"
          type="button"
          class="relative flex items-center justify-center gap-2 rounded-xl border px-3 sm:px-4 py-2.5 text-center text-xs sm:text-sm transition-all cursor-pointer select-none"
          :class="[
            isExpensesPriority ? 'order-3' : 'order-1',
            activeTab === 'members'
              ? 'border-primary bg-primary text-primary-foreground font-bold shadow-sm'
              : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent/60 font-semibold shadow-2xs',
          ]"
          @click="activeTab = 'members'"
        >
          <!-- Floating Corner Pending Approval Badge on Mobile, Inline on Desktop -->
          <span
            v-if="outingStore.summary.pendingApprovalCount > 0"
            class="absolute -top-1.5 -right-1 sm:static sm:order-last inline-flex items-center justify-center rounded-full border border-background sm:border-amber-500/40 bg-amber-500 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold leading-none text-white shadow-xs"
            :title="`${outingStore.summary.pendingApprovalCount} pending join request(s)`"
          >
            {{ outingStore.summary.pendingApprovalCount }}<span class="hidden md:inline">&nbsp;pending</span>
          </span>

          <LucideIcon name="users" class="w-4 h-4 shrink-0" />
          <span class="sm:hidden">Squad &amp; Invite</span>
          <span class="hidden sm:inline">Squad &amp; Invite</span>
          <span
            class="inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] sm:text-[11px] font-extrabold leading-none shrink-0"
            :class="
              activeTab === 'members'
                ? 'bg-primary-foreground/20 text-primary-foreground'
                : 'bg-secondary text-foreground'
            "
          >
            {{ outingStore.summary.memberCount }}
          </span>
        </button>
      </div>
    </div>

    <!-- Tab 1: Squad & Invite Panel -->
    <div v-if="activeTab === 'members'">
      <MemberOutingMembersPanel :outing-id="outingId" />
    </div>

    <!-- Tab 2: Collaborative Expense Ledger -->
    <div v-else-if="activeTab === 'expenses'">
      <ExpenseOutingExpenseLedger :outing-id="outingId" />
    </div>

    <!-- Tab 3: Smart Debt Simplification & Settlements -->
    <div v-else-if="activeTab === 'balances'">
      <SettlementOutingBalancesPanel :outing-id="outingId" />
    </div>

    <!-- Bottom 4 KPI Metric Cards: Total Group Spend, Your Net Standing, Pending Transfers, Confirmed Going -->
    <div
      v-if="outingStore.currentOuting"
      class="pt-4 border-t border-border space-y-2.5"
    >
      <div class="flex items-center justify-between px-0.5">
        <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Outing Summary &amp; Standing
        </span>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card
          class="p-4 space-y-1 transition-all"
          :class="
            isExpensesPriority
              ? 'order-1 border-primary/35 bg-primary/[0.03] shadow-2xs'
              : 'order-2'
          "
        >
          <div class="flex items-center justify-between">
            <p class="text-xs font-medium text-muted-foreground">Total Group Spend</p>
            <LucideIcon
              v-if="isExpensesPriority"
              name="receipt"
              class="w-3.5 h-3.5 text-primary"
            />
          </div>
          <p class="text-xl font-bold text-foreground">
            {{ formatMoney(outingStore.summary.totalSpent, outingStore.currentOuting.currency) }}
          </p>
        </Card>

        <Card
          class="p-4 space-y-1 transition-all"
          :class="
            isExpensesPriority
              ? 'order-2 border-primary/25 bg-primary/[0.02]'
              : 'order-3'
          "
        >
          <p class="text-xs font-medium text-muted-foreground">Your Net Standing</p>
          <p
            class="text-xl font-bold"
            :class="
              myPersonalNetBalance > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : myPersonalNetBalance < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-foreground'
            "
          >
            <template v-if="myPersonalNetBalance > 0">
              +{{ formatMoney(myPersonalNetBalance, outingStore.currentOuting.currency) }}
            </template>
            <template v-else-if="myPersonalNetBalance < 0">
              -{{ formatMoney(Math.abs(myPersonalNetBalance), outingStore.currentOuting.currency) }}
            </template>
            <template v-else>Settled (₹0)</template>
          </p>
        </Card>

        <Card
          class="p-4 space-y-1 transition-all"
          :class="isExpensesPriority ? 'order-3' : 'order-4'"
        >
          <p class="text-xs font-medium text-muted-foreground">Pending Transfers</p>
          <p class="text-xl font-bold text-primary">
            {{ outingStore.suggestedSettlements.length }}
            <span class="text-xs font-normal text-muted-foreground">to settle</span>
          </p>
        </Card>

        <Card
          class="p-4 space-y-1 transition-all"
          :class="
            isExpensesPriority
              ? 'order-4'
              : 'order-1 border-primary/35 bg-primary/[0.03] shadow-2xs'
          "
        >
          <p class="text-xs font-medium text-muted-foreground">Confirmed Going</p>
          <p class="text-xl font-bold text-foreground">
            {{ outingStore.summary.goingCount }} / {{ outingStore.summary.memberCount }}
            <span class="text-xs font-normal text-muted-foreground">members</span>
          </p>
        </Card>
      </div>
    </div>

    <!-- Reschedule / Change Outing Date Dialog -->
    <Dialog v-model:open="isRescheduleModalOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-2">
            <LucideIcon name="calendar-clock" class="w-5 h-5 text-primary" />
            <span>{{ isDateExpired ? 'Reschedule Expired Outing Date' : 'Change Outing Date' }}</span>
          </DialogTitle>
          <DialogDescription>
            Pick a new date{{
              outingStore.currentOuting?.category === 'restaurant' ? ' and dinner time' : ' range'
            }}
            for this plan.
          </DialogDescription>
        </DialogHeader>

        <form class="space-y-4" @submit.prevent="handleSaveReschedule">
          <!-- Dinner & Cafe: Single Date + Time -->
          <template v-if="outingStore.currentOuting?.category === 'restaurant'">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1.5">
                <Label required>New Date</Label>
                <Input
                  v-model="rescheduleForm.eventDate"
                  type="date"
                  icon="calendar"
                  class="w-full"
                  required
                />
              </div>

              <div class="space-y-1.5">
                <Label>Time of Dinner / Meetup</Label>
                <Input
                  v-model="rescheduleForm.eventTime"
                  type="time"
                  icon="clock"
                  class="w-full"
                />
              </div>
            </div>

            <!-- Quick Single Date Chips -->
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] text-muted-foreground">Quick date:</span>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('today')"
              >
                Today
              </button>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('tomorrow')"
              >
                Tomorrow
              </button>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('friday')"
              >
                This Fri
              </button>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('saturday')"
              >
                This Sat
              </button>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('sunday')"
              >
                This Sun
              </button>
            </div>

            <!-- Quick Time Chips -->
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] text-muted-foreground">Quick time:</span>
              <button
                v-for="tp in dinnerTimePresets"
                :key="tp.value"
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                :class="rescheduleForm.eventTime === tp.value ? 'border-primary text-primary bg-primary/10' : ''"
                @click="rescheduleForm.eventTime = tp.value"
              >
                {{ tp.label }}
              </button>
            </div>
          </template>

          <!-- Trip & Vacation: From Date & To Date -->
          <template v-else>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1.5">
                <Label required>From Date (Start)</Label>
                <Input
                  v-model="rescheduleForm.eventDate"
                  type="date"
                  icon="calendar"
                  class="w-full"
                  required
                />
              </div>

              <div class="space-y-1.5">
                <Label>To Date (End)</Label>
                <Input
                  v-model="rescheduleForm.endDate"
                  type="date"
                  icon="calendar-check"
                  :min="rescheduleForm.eventDate || undefined"
                  class="w-full"
                />
              </div>
            </div>

            <!-- Quick Weekend Range Chips -->
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] text-muted-foreground">Quick select:</span>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('weekend')"
              >
                Weekend (Sat–Sun)
              </button>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('long_weekend')"
              >
                Long Weekend (Fri–Sun)
              </button>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('today')"
              >
                Today
              </button>
              <button
                type="button"
                class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                @click="applyReschedulePreset('tomorrow')"
              >
                Tomorrow
              </button>
            </div>
          </template>

          <!-- Auto-Update Date in Outing Title Checkbox -->
          <div
            class="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-1.5 cursor-pointer"
            @click="syncTitleWithNewDate = !syncTitleWithNewDate"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-foreground flex items-center gap-1.5">
                <LucideIcon name="sparkles" class="w-3.5 h-3.5 text-primary" />
                Also update date in Outing Title
              </span>
              <input
                v-model="syncTitleWithNewDate"
                type="checkbox"
                class="h-4 w-4 accent-indigo-600 rounded cursor-pointer"
                @click.stop
              />
            </div>
            <p v-if="syncTitleWithNewDate" class="text-xs text-muted-foreground">
              New title: <strong class="text-foreground">{{ updatedTitlePreview }}</strong>
            </p>
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              @click="isRescheduleModalOpen = false"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="default"
              size="sm"
              icon="check"
              :loading="isSavingDate"
            >
              Save New Date
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>

    <!-- Delete Outing Confirmation Dialog -->
    <Dialog v-model:open="isDeleteModalOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-2 text-destructive">
            <LucideIcon name="alert-triangle" class="w-5 h-5" />
            <span>
              {{
                outingStore.currentOuting?.status === 'active'
                  ? 'Request Squad Confirmation to Delete Outing?'
                  : 'Delete Outing?'
              }}
            </span>
          </DialogTitle>
          <DialogDescription>
            <template v-if="outingStore.currentOuting?.status === 'active'">
              Because <strong class="text-foreground">"{{ outingStore.currentOuting?.title }}"</strong> is already
              <strong>Active</strong>, requesting deletion will ask the other joined squad members to confirm before the outing and any logged bills are removed.
            </template>
            <template v-else>
              Are you sure you want to permanently delete
              <strong class="text-foreground">"{{ outingStore.currentOuting?.title }}"</strong>?
              This will remove the outing plan and member list. This action cannot be undone.
            </template>
          </DialogDescription>
        </DialogHeader>

        <div class="flex justify-end gap-2 pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            :disabled="isDeletingOuting"
            @click="isDeleteModalOpen = false"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            icon="trash-2"
            class="font-semibold"
            :loading="isDeletingOuting"
            @click="handleConfirmDeleteOuting"
          >
            {{
              outingStore.currentOuting?.status === 'active'
                ? 'Request Squad Confirmation'
                : 'Yes, Delete Outing'
            }}
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    <!-- Start Settling Up Confirmation Dialog -->
    <Dialog v-model:open="isStartSettlingModalOpen">
      <DialogContent class="sm:max-w-md space-y-3">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <LucideIcon name="scale" class="w-5 h-5" />
            <span>Move Outing to Settling Up?</span>
          </DialogTitle>
          <DialogDescription>
            Ready to settle balances for
            <strong class="text-foreground">"{{ outingStore.currentOuting?.title }}"</strong>?
          </DialogDescription>
        </DialogHeader>

        <ul class="space-y-1.5 text-xs text-muted-foreground list-disc pl-4 leading-relaxed">
          <li><strong>Balances &amp; Settle Up</strong> becomes the default highlighted tab for everyone.</li>
          <li>Linked squad members receive an in-app notification to review and settle their dues.</li>
          <li>Invite links are closed to new members and deleting expenses/the outing is locked (you can still log any forgotten bill if needed).</li>
        </ul>

        <div class="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            :disabled="isStartingSettling"
            @click="isStartSettlingModalOpen = false"
          >
            Not Yet
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            icon="scale"
            class="font-semibold bg-amber-600 hover:bg-amber-700 text-white"
            :loading="isStartingSettling"
            @click="handleConfirmStartSettling"
          >
            Yes, Start Settling Up
          </Button>
        </div>
      </DialogContent>
    </Dialog>

    <!-- Post-Creation & Reusable Outing Share Modal -->
    <MemberOutingShareModal
      v-model:open="isShareModalOpen"
      :outing="outingStore.currentOuting"
      :members="outingStore.members"
      :just-created="shareModalJustCreated"
    />
  </div>
</template>
