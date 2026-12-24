<script setup lang="ts">
import { emailLoginSchema, emailRegisterSchema, looksLikeEmail } from '~~/shared/schemas/auth'
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const notificationsStore = useNotificationsStore()
const toast = useToast()
const runtimeConfig = useRuntimeConfig()
const isGoogleAuthEnabled = computed(() => Boolean(runtimeConfig.public.googleAuthEnabled))
const googleAuthUrl = useApiUrl('/api/auth/google')

const code = computed(() => String(route.params.code))
const isJoining = ref(false)

interface InvitePreviewResponse {
  outing: {
    id: string
    title: string
    description?: string | null
    category: string
    location?: string | null
    eventDate?: string | null
    endDate?: string | null
    travelMode?: 'car' | 'bus' | 'train' | 'flight' | 'bike' | null
    estimatedBudget?: number | null
    currency: string
    joinPolicy: 'auto_approve' | 'require_approval'
    status: string
    organizerName: string
    memberCount: number
  }
  squadMembers?: Array<{
    id: string
    displayName: string
    role: 'organizer' | 'member'
    joinStatus: string
    rsvpStatus: 'pending' | 'going' | 'maybe' | 'not_going'
  }>
  unclaimedMembers: Array<{
    id: string
    displayName: string
    rsvpStatus: 'pending' | 'going' | 'maybe' | 'not_going'
  }>
  existingMyMember: {
    id: string
    displayName: string
    joinStatus: string
    rsvpStatus?: 'pending' | 'going' | 'maybe' | 'not_going'
  } | null
}

const { data: inviteData, error, refresh } = await useAsyncData<InvitePreviewResponse>(
  () => `join-${code.value}`,
  () => apiFetch<InvitePreviewResponse>(`/api/join/${code.value}`),
  { watch: [code] },
)

const travelModeMetaMap: Record<
  string,
  { label: string; subtitle: string; icon: string }
> = {
  car: { label: 'By Car', subtitle: 'Road Trip / Car', icon: 'car' },
  bus: { label: 'By Bus', subtitle: 'Sleeper / Volvo Bus', icon: 'bus' },
  train: { label: 'By Train', subtitle: 'Train / Rail', icon: 'train-front' },
  flight: { label: 'By Flight', subtitle: 'Flight / Air', icon: 'plane' },
  bike: { label: 'By Bike', subtitle: 'Two-Wheeler Ride', icon: 'bike' },
}

const activeTravelModeMeta = computed(() => {
  const outing = inviteData.value?.outing
  if (!outing || outing.category !== 'trip' || !outing.travelMode) return null
  return travelModeMetaMap[outing.travelMode] || null
})

const friendlyCategoryLabel = computed(() => {
  const cat = inviteData.value?.outing.category
  if (cat === 'restaurant') return 'Dinner & Cafe Invite'
  if (cat === 'trip') return 'Trip & Vacation Invite'
  if (cat === 'party') return 'Party & Celebrations Invite'
  if (cat === 'outing') return 'Group Outing Invite'
  return `${cat || 'Outing'} Invite`
})

const formattedWhenLabel = computed(() => {
  const outing = inviteData.value?.outing
  if (!outing?.eventDate) return 'Date TBD'
  const start = new Date(outing.eventDate)
  if (Number.isNaN(start.getTime())) return 'Date TBD'

  if (outing.category === 'trip' && outing.endDate) {
    const end = new Date(outing.endDate)
    if (!Number.isNaN(end.getTime()) && end.toDateString() !== start.toDateString()) {
      const startStr = start.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      })
      const endStr = end.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
      return `${startStr} – ${endStr}`
    }
  }

  if (outing.category === 'restaurant') {
    const datePart = start.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
    const timePart = start.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    })
    return `${datePart} • ${timePart}`
  }

  return start.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
})

const tripDurationBadge = computed(() => {
  const outing = inviteData.value?.outing
  if (!outing || outing.category !== 'trip' || !outing.eventDate) return ''
  const start = new Date(outing.eventDate)
  const end = outing.endDate ? new Date(outing.endDate) : start
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return ''
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate())
  const diffDays = Math.round((endDay.getTime() - startDay.getTime()) / (1000 * 60 * 60 * 24)) + 1
  if (diffDays <= 1) return 'Day Trip'
  return `${diffDays} Days • ${diffDays - 1} ${diffDays - 1 === 1 ? 'Night' : 'Nights'}`
})

function formatCurrency(paise: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format((paise || 0) / 100)
}

const formattedBudgetLabel = computed(() => {
  const outing = inviteData.value?.outing
  if (!outing?.estimatedBudget || outing.estimatedBudget <= 0) {
    return 'Flexible / Open'
  }
  const totalFormatted = formatCurrency(outing.estimatedBudget, outing.currency)
  const count = Math.max(1, outing.memberCount || 1)
  const perPersonFormatted = formatCurrency(
    Math.round(outing.estimatedBudget / count),
    outing.currency,
  )
  return `${totalFormatted} (~${perPersonFormatted}/pp)`
})

const isTrip = computed(() => inviteData.value?.outing.category === 'trip')

const tripTimelineDates = computed(() => {
  const outing = inviteData.value?.outing
  if (!outing || outing.category !== 'trip' || !outing.eventDate) return null
  const start = new Date(outing.eventDate)
  if (Number.isNaN(start.getTime())) return null
  const end = outing.endDate ? new Date(outing.endDate) : start

  const formatShort = (d: Date) =>
    d.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })

  return {
    fromLabel: formatShort(start),
    toLabel: !Number.isNaN(end.getTime()) ? formatShort(end) : formatShort(start),
    yearLabel: start.getFullYear(),
  }
})

const guestName = ref(authStore.user?.name || '')
const upiId = ref('')
const showUpiInput = ref(false)
const rsvpStatus = ref<'going' | 'maybe' | 'not_going'>('going')
const isTestingAsAnotherFriend = ref(false)
const registeredConflict = ref<{
  matchedName: string
  maskedEmail: string | null
} | null>(null)
const isRespondingPendingInvite = ref(false)

// Email-first onboarding state (for unauthenticated visitors)
const joinMode = ref<'email' | 'guest'>('email')
const emailStep = ref<'enter_email' | 'sign_in' | 'register'>('enter_email')
const emailInput = ref('')
const emailPassword = ref('')
const emailRegisterName = ref('')
const showEmailPassword = ref(false)
const isCheckingEmail = ref(false)
const checkedEmailMeta = ref<{
  exists: boolean
  authProvider: 'email' | 'google' | null
  hasPassword: boolean
} | null>(null)

function resetEmailFlow() {
  emailStep.value = 'enter_email'
  emailPassword.value = ''
  showEmailPassword.value = false
  checkedEmailMeta.value = null
}

async function handleCheckEmail() {
  const normalized = emailInput.value.trim().toLowerCase()
  const emailCheck = emailLoginSchema.shape.email.safeParse(normalized)
  if (!emailCheck.success) {
    toast.add({
      title: 'Enter a Valid Email',
      description: 'Please enter a valid email address (e.g. aarav@example.com).',
      variant: 'warning',
    })
    return
  }

  try {
    isCheckingEmail.value = true
    emailInput.value = normalized
    const res = await apiFetch<{
      exists: boolean
      authProvider: 'email' | 'google' | null
      hasPassword: boolean
    }>('/api/auth/check-email', {
      method: 'POST',
      body: { email: normalized },
    })
    checkedEmailMeta.value = res
    emailPassword.value = ''
    showEmailPassword.value = false
    emailStep.value = res.exists ? 'sign_in' : 'register'
  } catch (err: any) {
    toast.add({
      title: 'Could not verify email',
      description: err?.data?.statusMessage || err?.message || 'Please try again.',
      variant: 'destructive',
    })
  } finally {
    isCheckingEmail.value = false
  }
}

watch(guestName, () => {
  if (registeredConflict.value) {
    registeredConflict.value = null
  }
})

// Re-sync invite page immediately whenever the user signs in, registers, or switches accounts
watch(
  () => authStore.user?.id,
  async (newUserId, oldUserId) => {
    if (newUserId === oldUserId) return
    registeredConflict.value = null
    isTestingAsAnotherFriend.value = false
    guestName.value = authStore.user?.name || ''
    resetEmailFlow()
    await refresh()
  },
)

const isRecognizedLoggedInUser = computed(
  () => Boolean(authStore.loggedIn && authStore.user?.name && !isTestingAsAnotherFriend.value),
)

const isEmailFirstMode = computed(
  () => !isRecognizedLoggedInUser.value && joinMode.value === 'email',
)

const activePersonDisplayName = computed(() => {
  if (isRecognizedLoggedInUser.value) {
    return authStore.user?.name?.trim() || ''
  }
  if (joinMode.value === 'email' && emailStep.value === 'register') {
    return emailRegisterName.value.trim()
  }
  return guestName.value.trim()
})

// Automatically match if the current name matches an unclaimed placeholder slot
const matchedUnclaimedSlot = computed(() => {
  const targetName = activePersonDisplayName.value.toLowerCase()
  if (!targetName) return null
  return (
    inviteData.value?.unclaimedMembers.find(
      (m) => m.displayName.trim().toLowerCase() === targetName,
    ) || null
  )
})

const submitActionMeta = computed(() => {
  const isRequireApproval = inviteData.value?.outing.joinPolicy === 'require_approval'
  const personName = activePersonDisplayName.value
  const noun = isTrip.value ? 'Trip' : 'Outing'

  if (isEmailFirstMode.value && emailStep.value === 'sign_in') {
    return {
      label: 'Sign In to Continue',
      icon: 'log-in',
      variant: 'default' as const,
      extraClass: '',
    }
  }

  if (isEmailFirstMode.value && emailStep.value === 'register') {
    return {
      label:
        rsvpStatus.value === 'not_going'
          ? 'Create Account & Decline'
          : `Create Account & Join ${noun}`,
      icon: 'user-check',
      variant: 'default' as const,
      extraClass: '',
    }
  }

  if (rsvpStatus.value === 'not_going') {
    return {
      label: personName
        ? `Mark ${personName} as Not Going`
        : 'Decline Invite (Mark Not Going)',
      icon: 'circle-x',
      variant: 'outline' as const,
      extraClass:
        'border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300',
    }
  }

  if (rsvpStatus.value === 'maybe') {
    return {
      label: isRequireApproval
        ? personName
          ? `Send 'Maybe' Request as ${personName}`
          : "Send 'Maybe' Request"
        : personName
          ? `Save 'Maybe' RSVP as ${personName}`
          : "Respond as 'Maybe' & View Plan",
      icon: 'circle-help',
      variant: 'secondary' as const,
      extraClass:
        'border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25',
    }
  }

  return {
    label: isRequireApproval
      ? personName
        ? `Request to Join ${noun} as ${personName}`
        : `Request to Join ${noun}`
      : personName
        ? `Join ${noun} as ${personName}`
        : `Join ${noun} Now`,
    icon: 'arrow-right',
    variant: 'default' as const,
    extraClass: '',
  }
})

async function handleRespondToExistingPendingInvite(
  status: 'going' | 'maybe' | 'not_going',
) {
  const existing = inviteData.value?.existingMyMember
  const outingId = inviteData.value?.outing.id
  if (!existing || !outingId) return

  try {
    isRespondingPendingInvite.value = true
    await apiFetch(`/api/outings/${outingId}/members/${existing.id}`, {
      method: 'PATCH',
      body: { rsvpStatus: status },
    })
    await notificationsStore.fetchNotifications(true)

    if (status === 'not_going') {
      toast.add({
        title: 'Invitation Declined',
        description: `Marked ${existing.displayName} as Not Going.`,
        variant: 'default',
      })
      await refresh()
      return
    }

    toast.add({
      title: status === 'going' ? 'Invitation Accepted!' : 'Marked as Maybe',
      description:
        status === 'going'
          ? `You're in as ${existing.displayName}!`
          : `Saved Maybe RSVP as ${existing.displayName}.`,
      variant: 'success',
    })
    await router.push(`/outings/${outingId}`)
  } catch (err: any) {
    toast.add({
      title: 'Could not update RSVP',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    isRespondingPendingInvite.value = false
  }
}

async function handleJoinOuting(forceNewGuest = false) {
  // Step 1 of Email-first mode: check whether email already has an account
  if (isEmailFirstMode.value && emailStep.value === 'enter_email') {
    await handleCheckEmail()
    return
  }

  try {
    isJoining.value = true
    registeredConflict.value = null

    // Step 2A: Existing email -> Sign in ONLY, then refresh so the user sees their real invite & explicitly Accept/Decline
    if (isEmailFirstMode.value && emailStep.value === 'sign_in') {
      const parsed = emailLoginSchema.parse({
        email: emailInput.value,
        password: emailPassword.value,
      })
      const loggedInUser = await authStore.loginWithEmail(parsed)
      isTestingAsAnotherFriend.value = false
      resetEmailFlow()
      await Promise.all([refresh(), notificationsStore.fetchNotifications(true)])
      toast.add({
        title: `Signed in as ${loggedInUser?.name || 'your account'}`,
        description: 'Confirm or decline your invitation below.',
        variant: 'success',
      })
      return
    }

    // Step 2B: New email -> Register first, then join as that new registered user
    let authenticatedName: string | undefined
    if (isEmailFirstMode.value && emailStep.value === 'register') {
      const parsed = emailRegisterSchema.parse({
        name: emailRegisterName.value,
        email: emailInput.value,
        password: emailPassword.value,
      })
      const regRes = await authStore.registerOrUpgradeWithEmail(parsed)
      authenticatedName = regRes?.user?.name
      isTestingAsAnotherFriend.value = false
    }

    const effectiveName = authenticatedName || activePersonDisplayName.value || undefined
    const matchedSlotId = effectiveName
      ? inviteData.value?.unclaimedMembers.find(
          (m) => m.displayName.trim().toLowerCase() === effectiveName.trim().toLowerCase(),
        )?.id || null
      : matchedUnclaimedSlot.value?.id || null

    const response = await apiFetch<{
      outingId: string
      member: { id: string; displayName: string; joinStatus: string }
    }>(`/api/join/${code.value}`, {
      method: 'POST',
      body: {
        guestName: effectiveName,
        claimMemberId: matchedSlotId,
        rsvpStatus: rsvpStatus.value,
        upiId: rsvpStatus.value === 'not_going' ? '' : upiId.value,
        asAnotherFriend: isTestingAsAnotherFriend.value || undefined,
        forceNewGuest: forceNewGuest || undefined,
      },
    })

    await authStore.refreshSession()
    await notificationsStore.fetchNotifications(true)

    if (response.member.joinStatus === 'pending_approval') {
      toast.add({
        title:
          rsvpStatus.value === 'not_going'
            ? 'RSVP Sent to Organizer'
            : 'Join Request Sent!',
        description:
          rsvpStatus.value === 'not_going'
            ? `Let the organizer know ${response.member.displayName} is Not Going.`
            : 'The organizer will approve your request shortly.',
        variant: 'warning',
      })
      isTestingAsAnotherFriend.value = false
      await refresh()
      return
    }

    if (rsvpStatus.value === 'not_going') {
      toast.add({
        title: 'RSVP Recorded — Not Going',
        description: `Marked ${response.member.displayName} as Not Going.`,
        variant: 'default',
      })
    } else if (rsvpStatus.value === 'maybe') {
      toast.add({
        title: "RSVP Saved as 'Maybe'",
        description: `${response.member.displayName} is marked as Maybe. You can confirm anytime.`,
        variant: 'success',
      })
    } else {
      toast.add({
        title: 'Welcome to the Outing!',
        description: `Joined as ${response.member.displayName}.`,
        variant: 'success',
      })
    }

    await router.push(`/outings/${response.outingId}`)
  } catch (err: any) {
    const conflictPayload = err?.data?.data || err?.data
    if (
      (err?.statusCode === 409 || err?.response?.status === 409) &&
      conflictPayload?.requiresSignIn
    ) {
      registeredConflict.value = {
        matchedName: conflictPayload.matchedName || activePersonDisplayName.value,
        maskedEmail: conflictPayload.maskedEmail || null,
      }
      return
    }

    toast.add({
      title: 'Could not submit RSVP',
      description:
        err?.data?.statusMessage ||
        err?.issues?.[0]?.message ||
        err?.message ||
        'Please check your details.',
      variant: 'destructive',
    })
  } finally {
    isJoining.value = false
  }
}
</script>

<template>
  <div class="mx-auto w-full max-w-lg px-4 sm:px-6 py-10 sm:py-14">
    <!-- Invalid Link State -->
    <Card v-if="error || !inviteData" class="p-8 text-center space-y-4">
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
        <LucideIcon name="link-2-off" class="w-6 h-6" />
      </div>
      <div class="space-y-1">
        <h1 class="text-lg font-bold tracking-tight text-foreground">Invite Link Unavailable</h1>
        <p class="text-xs text-muted-foreground leading-relaxed">
          {{ (error?.data as { statusMessage?: string } | undefined)?.statusMessage || error?.statusMessage || 'This outing invite link is invalid or has expired.' }}
        </p>
      </div>
      <div class="pt-2">
        <Button to="/" variant="outline" icon="home">Return Home</Button>
      </div>
    </Card>

    <!-- Valid Outing Invite Card -->
    <Card v-else class="overflow-hidden border-primary/20 shadow-sm">
      <!-- Top Accent Strip for Trip vs Dinner -->
      <div
        class="h-1.5 w-full"
        :class="
          isTrip
            ? 'bg-gradient-to-r from-primary via-emerald-500 to-sky-500'
            : 'bg-gradient-to-r from-primary via-amber-500 to-rose-500'
        "
      />

      <CardHeader class="space-y-3.5 pb-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <Badge variant="default" class="inline-flex items-center gap-1">
              <LucideIcon :name="isTrip ? 'compass' : 'utensils'" class="w-3 h-3" />
              <span>{{ friendlyCategoryLabel }}</span>
            </Badge>
            <Badge
              v-if="activeTravelModeMeta"
              variant="secondary"
              class="inline-flex items-center gap-1 font-semibold"
            >
              <LucideIcon :name="activeTravelModeMeta.icon" class="w-3.5 h-3.5 text-primary" />
              <span>{{ activeTravelModeMeta.label }}</span>
            </Badge>
          </div>
          <span class="text-xs text-muted-foreground flex items-center gap-1 font-medium">
            <LucideIcon name="crown" class="w-3.5 h-3.5 text-amber-500" />
            Host: <strong class="text-foreground">{{ inviteData.outing.organizerName }}</strong>
          </span>
        </div>

        <div>
          <CardTitle class="text-2xl font-bold tracking-tight">
            {{ inviteData.outing.title }}
          </CardTitle>

          <p v-if="inviteData.outing.description" class="text-xs text-muted-foreground mt-1 leading-relaxed">
            {{ inviteData.outing.description }}
          </p>
        </div>

        <!-- Visual Boarding-Pass Trip Route & Timeline Banner (Shown for Trip & Vacation) -->
        <div
          v-if="isTrip && tripTimelineDates"
          class="rounded-2xl border border-primary/25 bg-primary/5 p-3.5 space-y-2.5"
        >
          <div class="flex items-center justify-between gap-2">
            <!-- Departure / From -->
            <div class="text-left">
              <span class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                Departure
              </span>
              <span class="text-sm font-bold text-foreground">
                {{ tripTimelineDates.fromLabel }}
              </span>
            </div>

            <!-- Route Connector with Travel Mode & Duration -->
            <div class="flex-1 flex flex-col items-center px-2">
              <div class="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-background px-2.5 py-0.5 text-[11px] font-semibold text-primary shadow-2xs">
                <LucideIcon
                  :name="activeTravelModeMeta?.icon || 'compass'"
                  class="w-3.5 h-3.5"
                />
                <span>
                  {{ activeTravelModeMeta?.label || 'Trip' }}
                  <template v-if="tripDurationBadge"> • {{ tripDurationBadge }}</template>
                </span>
              </div>
              <div class="w-full border-t border-dashed border-primary/35 mt-1.5" />
            </div>

            <!-- Return / To -->
            <div class="text-right">
              <span class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                Return
              </span>
              <span class="text-sm font-bold text-foreground">
                {{ tripTimelineDates.toLabel }}
              </span>
            </div>
          </div>

          <!-- Destination & Budget Sub-Row inside Boarding Pass -->
          <div class="grid grid-cols-2 gap-2 pt-2 border-t border-primary/15 text-xs">
            <div class="flex items-center gap-1.5 min-w-0">
              <LucideIcon name="map-pin" class="w-3.5 h-3.5 text-primary shrink-0" />
              <span class="text-muted-foreground">Destination:</span>
              <strong class="text-foreground truncate">
                {{ inviteData.outing.location || 'TBD' }}
              </strong>
            </div>
            <div class="flex items-center justify-end gap-1.5 min-w-0">
              <LucideIcon name="wallet" class="w-3.5 h-3.5 text-primary shrink-0" />
              <strong class="text-foreground truncate" :title="formattedBudgetLabel">
                {{ formattedBudgetLabel }}
              </strong>
            </div>
          </div>
        </div>

        <!-- Compact 2x2 Details Grid (Shown for Dinner & Cafe or Trips without dates) -->
        <div v-else class="grid grid-cols-2 gap-2.5 text-xs pt-1">
          <!-- 1. When & Time -->
          <div class="rounded-xl border border-border bg-secondary/40 p-2.5 space-y-0.5">
            <span class="text-[11px] text-muted-foreground flex items-center gap-1">
              <LucideIcon name="calendar" class="w-3 h-3 text-primary" />
              When
            </span>
            <p class="font-semibold text-foreground truncate" :title="formattedWhenLabel">
              {{ formattedWhenLabel }}
            </p>
          </div>

          <!-- 2. Where -->
          <div class="rounded-xl border border-border bg-secondary/40 p-2.5 space-y-0.5">
            <span class="text-[11px] text-muted-foreground flex items-center gap-1">
              <LucideIcon name="map-pin" class="w-3 h-3 text-primary" />
              Restaurant / Cafe
            </span>
            <p class="font-semibold text-foreground truncate" :title="inviteData.outing.location || 'Place TBD'">
              {{ inviteData.outing.location || 'Place TBD' }}
            </p>
          </div>

          <!-- 3. Estimated Budget -->
          <div class="rounded-xl border border-border bg-secondary/40 p-2.5 space-y-0.5">
            <span class="text-[11px] text-muted-foreground flex items-center gap-1">
              <LucideIcon name="wallet" class="w-3 h-3 text-primary" />
              Est. Budget
            </span>
            <p class="font-semibold text-foreground truncate" :title="formattedBudgetLabel">
              {{ formattedBudgetLabel }}
            </p>
          </div>

          <!-- 4. Join Policy -->
          <div class="rounded-xl border border-border bg-secondary/40 p-2.5 space-y-0.5">
            <span class="text-[11px] text-muted-foreground flex items-center gap-1">
              <LucideIcon name="shield-check" class="w-3 h-3 text-primary" />
              Join Policy
            </span>
            <p class="font-semibold text-foreground truncate">
              {{
                inviteData.outing.joinPolicy === 'auto_approve'
                  ? '1-Tap Instant Join'
                  : 'Organizer Approval'
              }}
            </p>
          </div>
        </div>

        <!-- Full Squad Roster Strip -->
        <div
          v-if="inviteData.squadMembers && inviteData.squadMembers.length > 0"
          class="rounded-xl border border-border bg-secondary/25 px-3 py-2.5 space-y-2 text-xs"
        >
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
              <LucideIcon name="users" class="w-3.5 h-3.5 text-primary" />
              Squad ({{ inviteData.outing.memberCount }})
            </span>
            <span class="text-[11px] text-muted-foreground">
              {{ inviteData.squadMembers.filter((m) => m.rsvpStatus === 'going').length }} going
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span
              v-for="member in inviteData.squadMembers"
              :key="member.id"
              class="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              :class="
                member.role === 'organizer'
                  ? 'border-amber-500/35 bg-amber-500/10 text-foreground font-semibold'
                  : member.rsvpStatus === 'not_going'
                    ? 'border-border bg-secondary/50 text-muted-foreground line-through'
                    : 'border-border bg-card text-foreground'
              "
            >
              <LucideIcon
                v-if="member.role === 'organizer'"
                name="crown"
                class="w-3 h-3 text-amber-500"
              />
              <span>{{ member.displayName }}</span>
              <span
                v-if="member.rsvpStatus === 'going'"
                class="text-[10px] font-bold text-emerald-600 dark:text-emerald-400"
              >
                ✓
              </span>
              <span
                v-else-if="member.rsvpStatus === 'maybe'"
                class="text-[10px] font-bold text-amber-600 dark:text-amber-400"
              >
                ?
              </span>
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <!-- Already a Member State (with option to test form as another friend) -->
        <div
          v-if="inviteData.existingMyMember && !isTestingAsAnotherFriend"
          class="space-y-4 text-center py-2"
        >
          <div
            v-if="inviteData.existingMyMember.joinStatus === 'pending_approval'"
            class="space-y-2 rounded-xl bg-amber-500/10 border border-amber-500/25 p-4"
          >
            <div class="flex justify-center text-amber-500">
              <LucideIcon name="clock" class="w-6 h-6 animate-pulse" />
            </div>
            <h3 class="text-sm font-bold text-amber-600 dark:text-amber-400">Waiting for Organizer Approval</h3>
            <p class="text-xs text-muted-foreground">
              Your request as <strong>{{ inviteData.existingMyMember.displayName }}</strong> is pending approval from {{ inviteData.outing.organizerName }}.
            </p>
          </div>

          <div
            v-else-if="inviteData.existingMyMember.rsvpStatus === 'pending'"
            class="space-y-4"
          >
            <div class="rounded-xl bg-primary/10 border border-primary/30 p-4 space-y-1.5">
              <div class="flex justify-center text-primary">
                <LucideIcon name="party-popper" class="w-6 h-6" />
              </div>
              <p class="text-sm font-bold text-foreground">
                You're invited to this {{ isTrip ? 'trip' : 'outing' }}!
              </p>
              <p class="text-xs text-muted-foreground">
                Signed in as <strong class="text-foreground">{{ inviteData.existingMyMember.displayName }}</strong>. Accept or decline below:
              </p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Button
                type="button"
                variant="default"
                size="md"
                icon="check"
                class="font-bold"
                :loading="isRespondingPendingInvite"
                @click="handleRespondToExistingPendingInvite('going')"
              >
                Accept Invite
              </Button>
              <Button
                type="button"
                variant="outline"
                size="md"
                class="font-semibold"
                :disabled="isRespondingPendingInvite"
                @click="handleRespondToExistingPendingInvite('maybe')"
              >
                Maybe
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="md"
                class="text-muted-foreground hover:text-destructive"
                :disabled="isRespondingPendingInvite"
                @click="handleRespondToExistingPendingInvite('not_going')"
              >
                Decline
              </Button>
            </div>

            <Button
              :to="`/outings/${inviteData.outing.id}`"
              variant="outline"
              size="sm"
              block
              icon="arrow-right"
            >
              Open Outing Dashboard
            </Button>
          </div>

          <div v-else class="space-y-4">
            <div class="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 space-y-1">
              <p class="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                You are already in this outing!
              </p>
              <p class="text-xs text-muted-foreground">
                Signed in as <strong>{{ inviteData.existingMyMember.displayName }}</strong>.
              </p>
            </div>

            <Button
              :to="`/outings/${inviteData.outing.id}`"
              variant="default"
              size="lg"
              block
              icon="arrow-right"
              class="font-semibold"
            >
              Open Outing Dashboard
            </Button>
          </div>

          <!-- Toggle to Preview / Test the Invite Form as Another Friend -->
          <div class="pt-2 border-t border-border">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
              @click="
                isTestingAsAnotherFriend = true;
                joinMode = 'guest';
                guestName = '';
              "
            >
              <LucideIcon name="user-plus" class="w-3.5 h-3.5" />
              <span>Test Invite Form as Another Friend</span>
            </button>
          </div>
        </div>

        <!-- Onboarding & Profile Claiming Form -->
        <form v-else class="space-y-5" @submit.prevent="handleJoinOuting()">
          <!-- Banner when testing as another friend while logged in -->
          <div
            v-if="inviteData.existingMyMember && isTestingAsAnotherFriend"
            class="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs"
          >
            <span class="text-muted-foreground">
              Testing invite card as a friend (you are signed in as
              <strong class="text-foreground">{{ inviteData.existingMyMember.displayName }}</strong>)
            </span>
            <button
              type="button"
              class="font-semibold text-primary hover:underline shrink-0 cursor-pointer"
              @click="isTestingAsAnotherFriend = false"
            >
              Back
            </button>
          </div>

          <!-- Recognized Signed-In Account Pill -->
          <div
            v-if="isRecognizedLoggedInUser && authStore.user"
            class="flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
            :class="
              authStore.isFullAccount
                ? 'border-emerald-500/35 bg-emerald-500/10'
                : 'border-border bg-secondary/40'
            "
          >
            <div class="flex items-center gap-2 min-w-0">
              <LucideIcon
                :name="authStore.isFullAccount ? 'shield-check' : 'user'"
                class="w-4 h-4 shrink-0"
                :class="authStore.isFullAccount ? 'text-emerald-600 dark:text-emerald-400' : 'text-primary'"
              />
              <div class="min-w-0">
                <p class="font-semibold text-foreground truncate">
                  Joining as {{ authStore.user.name }}
                </p>
                <p class="text-[11px] text-muted-foreground truncate">
                  {{
                    authStore.isFullAccount
                      ? authStore.user.email || 'Saved Registered Account'
                      : 'Guest Session — sign in if you already have an account'
                  }}
                </p>
              </div>
            </div>
            <Badge :variant="authStore.isFullAccount ? 'success' : 'warning'" class="text-[10px] shrink-0">
              {{ authStore.isFullAccount ? 'Saved Account' : 'Guest' }}
            </Badge>
          </div>

          <!-- =================================================================== -->
          <!-- EMAIL-FIRST ONBOARDING (Default for Logged-Out Visitors)            -->
          <!-- =================================================================== -->
          <div v-if="isEmailFirstMode" class="space-y-4">
            <!-- Step 1: Enter Email Address -->
            <template v-if="emailStep === 'enter_email'">
              <div class="space-y-1.5">
                <Label required>Your Email Address</Label>
                <Input
                  v-model="emailInput"
                  type="email"
                  autocomplete="email"
                  placeholder="Enter your email (e.g. aarav@example.com)"
                  icon="mail"
                  class="w-full"
                  required
                />
                <p class="text-[11px] text-muted-foreground">
                  Already registered? We'll sign you right into your saved profile. New here? Set up your account in seconds.
                </p>
              </div>

              <div class="space-y-2 pt-1">
                <Button
                  type="submit"
                  variant="default"
                  size="lg"
                  block
                  icon="arrow-right"
                  class="font-semibold"
                  :loading="isCheckingEmail"
                >
                  Continue with Email
                </Button>

                <Button
                  v-if="isGoogleAuthEnabled"
                  :to="googleAuthUrl"
                  external
                  variant="outline"
                  size="md"
                  block
                  icon="globe"
                >
                  Continue with Google
                </Button>
              </div>

              <div class="pt-2 border-t border-border text-center">
                <button
                  type="button"
                  class="text-xs text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                  @click="joinMode = 'guest'"
                >
                  Just visiting? <span class="font-semibold underline">Continue as Guest with just your name</span>
                </button>
              </div>
            </template>

            <!-- Step 2A: Existing Registered Email -> Inline Sign In -->
            <template v-else-if="emailStep === 'sign_in'">
              <div class="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                <div class="flex items-center gap-2 min-w-0">
                  <LucideIcon name="shield-check" class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div class="min-w-0">
                    <p class="font-bold text-foreground truncate">Welcome back!</p>
                    <p class="text-[11px] text-muted-foreground truncate">{{ emailInput }}</p>
                  </div>
                </div>
                <button
                  type="button"
                  class="text-xs font-semibold text-primary hover:underline shrink-0 cursor-pointer"
                  @click="resetEmailFlow"
                >
                  Change
                </button>
              </div>

              <div v-if="checkedEmailMeta?.hasPassword" class="space-y-3">
                <div class="space-y-1.5">
                  <Label required>Password</Label>
                  <Input
                    v-model="emailPassword"
                    :type="showEmailPassword ? 'text' : 'password'"
                    autocomplete="current-password"
                    placeholder="Enter your account password"
                    icon="lock"
                    class="w-full"
                    required
                  >
                    <template #trailing>
                      <button
                        type="button"
                        class="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        :aria-label="showEmailPassword ? 'Hide password' : 'Show password'"
                        @click="showEmailPassword = !showEmailPassword"
                      >
                        <LucideIcon :name="showEmailPassword ? 'eye-off' : 'eye'" class="h-4 w-4" />
                      </button>
                    </template>
                  </Input>
                </div>

                <Button
                  type="submit"
                  variant="default"
                  size="lg"
                  block
                  icon="log-in"
                  class="font-semibold"
                  :loading="isJoining"
                >
                  Sign In to Continue
                </Button>
              </div>

              <div
                v-else-if="checkedEmailMeta?.authProvider === 'google'"
                class="rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-xs space-y-2.5"
              >
                <p class="text-foreground font-medium">
                  This email uses Google Sign-In. Sign in with Google to open this outing in your saved account:
                </p>
                <Button
                  :to="googleAuthUrl"
                  external
                  variant="default"
                  size="md"
                  block
                  icon="globe"
                >
                  Sign In with Google
                </Button>
              </div>
            </template>

            <!-- Step 2B: New Email -> Inline Quick Account Creation -->
            <template v-else-if="emailStep === 'register'">
              <div class="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
                <div class="flex items-center gap-2 min-w-0">
                  <LucideIcon name="sparkles" class="w-4 h-4 text-primary shrink-0" />
                  <div class="min-w-0">
                    <p class="font-bold text-foreground truncate">New account for this email</p>
                    <p class="text-[11px] text-muted-foreground truncate">{{ emailInput }}</p>
                  </div>
                </div>
                <button
                  type="button"
                  class="text-xs font-semibold text-primary hover:underline shrink-0 cursor-pointer"
                  @click="resetEmailFlow"
                >
                  Change
                </button>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="space-y-1.5">
                  <Label required>Your Name</Label>
                  <Input
                    v-model="emailRegisterName"
                    placeholder="e.g. Arun Kumar"
                    icon="user"
                    class="w-full"
                    required
                  />
                </div>
                <div class="space-y-1.5">
                  <Label required>Create Password</Label>
                  <Input
                    v-model="emailPassword"
                    :type="showEmailPassword ? 'text' : 'password'"
                    autocomplete="new-password"
                    placeholder="Min 6 characters"
                    icon="lock"
                    class="w-full"
                    required
                  >
                    <template #trailing>
                      <button
                        type="button"
                        class="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        :aria-label="showEmailPassword ? 'Hide password' : 'Show password'"
                        @click="showEmailPassword = !showEmailPassword"
                      >
                        <LucideIcon :name="showEmailPassword ? 'eye-off' : 'eye'" class="h-4 w-4" />
                      </button>
                    </template>
                  </Input>
                </div>
              </div>
            </template>
          </div>

          <!-- =================================================================== -->
          <!-- GUEST FALLBACK MODE (Optional Quick Name Entry)                     -->
          <!-- =================================================================== -->
          <div v-else-if="!isRecognizedLoggedInUser" class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <Label required>Your Name (Quick Guest)</Label>
              <button
                v-if="!isTestingAsAnotherFriend"
                type="button"
                class="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                @click="
                  joinMode = 'email';
                  resetEmailFlow();
                "
              >
                Use Email instead
              </button>
            </div>
            <Input
              v-model="guestName"
              placeholder="Enter your name (e.g. Arun)"
              icon="user"
              class="w-full"
              required
            />
            <div
              v-if="looksLikeEmail(guestName)"
              class="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs space-y-2"
            >
              <p class="text-foreground font-medium">
                That looks like an email address — use Email Sign In / Register instead so your outings stay linked to your account.
              </p>
              <Button
                type="button"
                size="xs"
                variant="default"
                icon="mail"
                @click="
                  emailInput = guestName.trim().toLowerCase();
                  guestName = '';
                  joinMode = 'email';
                  handleCheckEmail();
                "
              >
                Continue with {{ guestName.trim().toLowerCase() }}
              </Button>
            </div>

            <!-- Registered Account Conflict Banner -->
            <div
              v-if="registeredConflict"
              class="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3.5 text-xs space-y-2.5"
            >
              <div class="flex items-start gap-2">
                <LucideIcon name="shield-alert" class="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div class="space-y-1">
                  <p class="font-bold text-foreground">
                    Registered account found for {{ registeredConflict.matchedName }}
                  </p>
                  <p class="text-muted-foreground leading-relaxed">
                    An account
                    <template v-if="registeredConflict.maskedEmail">
                      (<strong class="text-foreground">{{ registeredConflict.maskedEmail }}</strong>)
                    </template>
                    already exists under this name. Sign in with your email so this outing opens in your saved profile.
                  </p>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="default"
                  icon="mail"
                  class="font-bold"
                  @click="
                    joinMode = 'email';
                    resetEmailFlow();
                  "
                >
                  Sign In with Email
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  class="font-medium"
                  :loading="isJoining"
                  @click="handleJoinOuting(true)"
                >
                  I'm someone else — Join as Guest
                </Button>
              </div>
            </div>
          </div>

          <!-- RSVP, UPI & Final Submit (Hidden on Email Step 1 & Step 2A Sign In so existing users explicitly confirm/decline after signing in) -->
          <template
            v-if="!isEmailFirstMode || emailStep === 'register'"
          >
          <!-- Interactive RSVP Choice Cards -->
          <div class="space-y-2">
            <Label class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Are you joining this {{ isTrip ? 'trip' : 'outing' }}?
            </Label>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                class="rounded-xl border p-2.5 text-center transition-all cursor-pointer space-y-0.5"
                :class="
                  rsvpStatus === 'going'
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'border-border bg-card hover:bg-accent text-muted-foreground hover:text-foreground'
                "
                @click="rsvpStatus = 'going'"
              >
                <div class="text-xs font-bold">✓ Going</div>
                <div class="text-[10px] opacity-80">Count me in!</div>
              </button>
              <button
                type="button"
                class="rounded-xl border p-2.5 text-center transition-all cursor-pointer space-y-0.5"
                :class="
                  rsvpStatus === 'maybe'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30'
                    : 'border-border bg-card hover:bg-accent text-muted-foreground hover:text-foreground'
                "
                @click="rsvpStatus = 'maybe'"
              >
                <div class="text-xs font-bold">? Maybe</div>
                <div class="text-[10px] opacity-80">Will confirm</div>
              </button>
              <button
                type="button"
                class="rounded-xl border p-2.5 text-center transition-all cursor-pointer space-y-0.5"
                :class="
                  rsvpStatus === 'not_going'
                    ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/30'
                    : 'border-border bg-card hover:bg-accent text-muted-foreground hover:text-foreground'
                "
                @click="rsvpStatus = 'not_going'"
              >
                <div class="text-xs font-bold">✕ Not Going</div>
                <div class="text-[10px] opacity-80">Can't make it</div>
              </button>
            </div>
          </div>

          <!-- Progressive Collapsible UPI ID for Settlements (Shown only for Going or Maybe) -->
          <div v-if="rsvpStatus !== 'not_going'" class="space-y-1.5">
            <button
              v-if="!showUpiInput && !upiId"
              type="button"
              class="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary transition-colors cursor-pointer"
              @click="showUpiInput = true"
            >
              <LucideIcon name="plus-circle" class="w-3.5 h-3.5 text-primary" />
              <span>Add my UPI ID for receiving split refunds (optional)</span>
            </button>

            <div v-else class="space-y-1.5 rounded-xl border border-border bg-secondary/25 p-3">
              <div class="flex items-center justify-between">
                <Label class="text-xs">Your UPI ID (Optional — for receiving split refunds)</Label>
                <button
                  type="button"
                  class="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  @click="
                    showUpiInput = false;
                    upiId = '';
                  "
                >
                  Hide
                </button>
              </div>
              <Input
                v-model="upiId"
                placeholder="e.g. yourname@okaxis"
                icon="smartphone"
                class="w-full"
              />
            </div>
          </div>

          <!-- Not Going Explanation Note (Shown when Not Going is selected) -->
          <div
            v-else
            class="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/8 p-3 text-xs text-rose-700 dark:text-rose-300"
          >
            <LucideIcon name="info" class="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <p class="leading-relaxed">
              We'll let <strong>{{ inviteData.outing.organizerName }}</strong> know you can't make it.
            </p>
          </div>

          <!-- Dynamic Submit Button Based on RSVP Choice -->
          <div class="pt-2">
            <Button
              type="submit"
              :variant="submitActionMeta.variant"
              size="lg"
              block
              :icon="submitActionMeta.icon"
              class="font-semibold"
              :class="submitActionMeta.extraClass"
              :loading="isJoining"
            >
              {{ submitActionMeta.label }}
            </Button>
          </div>
          </template>
        </form>
      </CardContent>
    </Card>
  </div>
</template>
