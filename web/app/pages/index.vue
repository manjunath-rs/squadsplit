<script setup lang="ts">
import { isOutingPlanExpired } from '~~/shared/utils/outingExpiration'

const authStore = useAuthStore()
const outingStore = useOutingStore()
const notificationsStore = useNotificationsStore()
const route = useRoute()
const router = useRouter()
const toast = useToast()

const joinCodeInput = ref('')
const selectedCategoryFilter = ref<'all' | 'restaurant' | 'trip'>('all')
const selectedOwnershipFilter = ref<'all' | 'created' | 'joined'>(
  route.query.filter === 'created' ? 'created' : 'all',
)
const showOnlyActiveOutings = ref(false)
const outingsSectionRef = ref<HTMLElement | null>(null)
const selectedDashboardFriends = ref<string[]>([])

watch(
  () => route.query.filter,
  (val) => {
    if (val === 'created') {
      selectedOwnershipFilter.value = 'created'
    } else if (val === 'joined') {
      selectedOwnershipFilter.value = 'joined'
    } else if (val === 'all') {
      selectedOwnershipFilter.value = 'all'
    }
  },
)

function isCreatedByMe(item: { organizerId?: string; myMembership?: { role?: string } | null }): boolean {
  return (
    (Boolean(authStore.user?.id) && item.organizerId === authStore.user?.id) ||
    item.myMembership?.role === 'organizer'
  )
}

function handleSelectAllOutingsWidget() {
  selectedCategoryFilter.value = 'all'
  selectedOwnershipFilter.value = 'all'
  showOnlyActiveOutings.value = false
  outingsSectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function handleToggleActiveOutingsWidget() {
  showOnlyActiveOutings.value = !showOnlyActiveOutings.value
  outingsSectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function isDashboardFriendSelected(name: string): boolean {
  return selectedDashboardFriends.value.includes(name)
}

function toggleDashboardFriend(name: string) {
  const idx = selectedDashboardFriends.value.indexOf(name)
  if (idx !== -1) {
    selectedDashboardFriends.value.splice(idx, 1)
  } else {
    selectedDashboardFriends.value.push(name)
  }
}

function selectAllDashboardFriends() {
  selectedDashboardFriends.value = outingStore.starredFriends.map((f) => f.displayName)
}

async function handleUnstarFromDashboard(friend: { key: string; displayName: string }) {
  selectedDashboardFriends.value = selectedDashboardFriends.value.filter(
    (name) => name !== friend.displayName,
  )
  await outingStore.toggleStarFriend(friend.key)
}

function planOutingWithDashboardFriends() {
  if (!selectedDashboardFriends.value.length) return
  router.push({
    path: '/outings/new',
    query: {
      friends: selectedDashboardFriends.value.join(','),
    },
  })
}

// Quick Guest Start on Non-Logged-In Home Page
const quickGuestName = ref('')
const isStartingGuest = ref(false)

// Interactive Live Demo Playground on Non-Logged-In Home Page
const activeDemoScenario = ref<'restaurant' | 'trip'>('restaurant')
const extraDemoBillAdded = ref(false)

const demoScenarios = computed(() => {
  if (activeDemoScenario.value === 'restaurant') {
    const baseBills = [
      { id: 1, title: 'Burgers, Pasta & Starters', payer: 'Arjun', amount: 280000, icon: 'utensils' },
      { id: 2, title: 'Craft Beers & Mocktails', payer: 'Priya', amount: 160000, icon: 'wine' },
    ]
    if (extraDemoBillAdded.value) {
      baseBills.push({ id: 3, title: 'Uber XL Cab Home', payer: 'Rahul', amount: 80000, icon: 'car' })
    }
    const total = baseBills.reduce((s, b) => s + b.amount, 0)
    const perPerson = total / 4
    return {
      title: 'Dinner at Truffles • 24 Nov',
      category: 'Dinner & Cafe',
      categoryKey: 'restaurant' as const,
      place: 'Truffles',
      dateLabel: 'Fri, 24 Nov • 8:30 PM',
      members: ['Arjun', 'Priya', 'Rahul', 'Aman'],
      bills: baseBills,
      total,
      perPerson,
      extraButtonLabel: '+ Add Sample Cab Bill (₹800 by Rahul)',
      transfers: extraDemoBillAdded.value
        ? [
            { from: 'Aman', to: 'Arjun', amount: 130000 },
            { from: 'Rahul', to: 'Arjun', amount: 20000 },
            { from: 'Rahul', to: 'Priya', amount: 30000 },
          ]
        : [
            { from: 'Rahul', to: 'Arjun', amount: 110000 },
            { from: 'Aman', to: 'Arjun', amount: 60000 },
            { from: 'Aman', to: 'Priya', amount: 50000 },
          ],
    }
  }

  const baseBills = [
    { id: 1, title: 'Beach Resort Villa (2 Nights)', payer: 'Arjun', amount: 1200000, icon: 'bed-double' },
    { id: 2, title: 'SUV Fuel & Toll Fastag', payer: 'Rahul', amount: 400000, icon: 'car' },
    { id: 3, title: 'Beach Shack Seafood Dinner', payer: 'Priya', amount: 400000, icon: 'utensils' },
  ]
  if (extraDemoBillAdded.value) {
    baseBills.push({ id: 4, title: 'Water Sports & Scooters', payer: 'Aman', amount: 240000, icon: 'compass' })
  }
  const total = baseBills.reduce((s, b) => s + b.amount, 0)
  const perPerson = total / 4
  return {
    title: 'Goa Trip • 28–30 Nov',
    category: 'Trip & Vacation',
    categoryKey: 'trip' as const,
    place: 'Goa',
    dateLabel: '28 Nov – 30 Nov (3 Days • 2 Nights)',
    members: ['Arjun', 'Priya', 'Rahul', 'Aman'],
    bills: baseBills,
    total,
    perPerson,
    extraButtonLabel: '+ Add Water Sports Bill (₹2,400 by Aman)',
    transfers: extraDemoBillAdded.value
      ? [
          { from: 'Aman', to: 'Arjun', amount: 320000 },
          { from: 'Rahul', to: 'Arjun', amount: 160000 },
          { from: 'Priya', to: 'Arjun', amount: 160000 },
        ]
      : [
          { from: 'Aman', to: 'Arjun', amount: 500000 },
          { from: 'Rahul', to: 'Arjun', amount: 100000 },
          { from: 'Priya', to: 'Arjun', amount: 100000 },
        ],
  }
})

async function handleQuickGuestStart(targetCategory?: 'restaurant' | 'trip', place?: string) {
  const name = quickGuestName.value.trim()
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)) {
    toast.add({
      title: 'Use Sign In for Email Accounts',
      description: 'Please enter your name for Quick Guest, or sign in with your email.',
      variant: 'warning',
    })
    authStore.openUpgradeModal()
    return
  }
  if (name.length >= 2) {
    try {
      isStartingGuest.value = true
      await authStore.signInAsGuest({ name })
      toast.add({
        title: `Welcome, ${name}!`,
        description: 'Guest session active. Let’s plan your outing.',
        variant: 'success',
      })
    } catch {
      // Proceed to /outings/new where user can also enter name
    } finally {
      isStartingGuest.value = false
    }
  }

  await router.push({
    path: '/outings/new',
    query: {
      ...(targetCategory ? { type: targetCategory } : {}),
      ...(place ? { place } : {}),
    },
  })
}

const outingToDelete = ref<{ id: string; title: string } | null>(null)
const isDeleteConfirmOpen = ref(false)
const isDeletingOuting = ref(false)

function promptDeleteOuting(item: { id: string; title: string }) {
  outingToDelete.value = { id: item.id, title: item.title }
  isDeleteConfirmOpen.value = true
}

async function handleConfirmDeleteFromDashboard() {
  if (!outingToDelete.value) return
  const target = outingToDelete.value
  try {
    isDeletingOuting.value = true
    await outingStore.deleteOuting(target.id)
    isDeleteConfirmOpen.value = false
    outingToDelete.value = null
    toast.add({
      title: 'Outing Deleted',
      description: `"${target.title}" has been permanently removed.`,
      variant: 'success',
    })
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

onMounted(async () => {
  if (authStore.loggedIn) {
    await outingStore.fetchMyOutings()
  }
})

watch(
  () => authStore.loggedIn,
  async (isLogged) => {
    if (isLogged) {
      await outingStore.fetchMyOutings()
    } else {
      outingStore.outings = []
    }
  },
)

function handleJoinWithCode() {
  const cleaned = joinCodeInput.value.trim()
  if (!cleaned) return
  const code = cleaned.includes('/join/')
    ? cleaned.split('/join/').pop()?.split('?')[0]
    : cleaned
  if (code) {
    router.push(`/join/${code}`)
  }
}

function formatMoney(paise: number | undefined | null, currency = 'INR') {
  const amount = (paise || 0) / 100
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount)
}

function isOutingDateExpired(item: {
  eventDate?: string | null
  endDate?: string | null
  category?: string
  status?: string
  totalSpent?: number
}): boolean {
  return isOutingPlanExpired(item, {
    hasExpenses: Boolean(item.totalSpent && item.totalSpent > 0),
  })
}

function formatCardDate(item: {
  eventDate?: string | null
  endDate?: string | null
  category?: string
}): string | null {
  if (!item.eventDate) return null
  const start = new Date(item.eventDate)
  if (Number.isNaN(start.getTime())) return null

  const startStr = start.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })

  if (item.category === 'restaurant' || !item.endDate) {
    const timeStr = start.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    return item.category === 'restaurant' ? `${startStr}, ${timeStr}` : startStr
  }

  const end = new Date(item.endDate)
  if (Number.isNaN(end.getTime())) return startStr
  const endStr = end.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })
  return startStr === endStr ? startStr : `${startStr} – ${endStr}`
}

const categoryIconMap: Record<string, string> = {
  trip: 'compass',
  restaurant: 'utensils',
  party: 'party-popper',
  outing: 'map-pin',
}

const categoryIconAccentMap: Record<string, string> = {
  restaurant: 'bg-amber-500/12 text-amber-600 dark:text-amber-400 group-hover:bg-amber-500 group-hover:text-white',
  trip: 'bg-sky-500/12 text-sky-600 dark:text-sky-400 group-hover:bg-sky-500 group-hover:text-white',
  party: 'bg-violet-500/12 text-violet-600 dark:text-violet-400 group-hover:bg-violet-500 group-hover:text-white',
  outing: 'bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground',
}

const categoryLabelMap: Record<string, string> = {
  restaurant: 'Dinner & Cafe',
  trip: 'Trip & Vacation',
  party: 'Party & Celebrations',
  outing: 'General Outing',
}

const categoryFilterOptions = [
  { value: 'all', label: 'All Types', icon: 'layers', iconClass: 'text-primary' },
  { value: 'restaurant', label: 'Dinner & Cafe', icon: 'utensils', iconClass: 'text-amber-600 dark:text-amber-400' },
  { value: 'trip', label: 'Trip & Vacation', icon: 'compass', iconClass: 'text-sky-600 dark:text-sky-400' },
] as const

const activeCategoryFilterOption = computed(
  () =>
    categoryFilterOptions.find((opt) => opt.value === selectedCategoryFilter.value) ??
    categoryFilterOptions[0],
)

function getCategoryLabel(category?: string | null): string {
  if (!category) return 'Outing'
  return categoryLabelMap[category] || category
}

const createdByMeCount = computed(() => {
  return outingStore.outings.filter((o) => isCreatedByMe(o)).length
})

const invitedPlansCount = computed(() => {
  return outingStore.outings.filter((o) => !isCreatedByMe(o)).length
})

const filteredOutings = computed(() => {
  return outingStore.outings.filter((o) => {
    const matchesCategory =
      selectedCategoryFilter.value === 'all' || o.category === selectedCategoryFilter.value
    const matchesOwnership =
      selectedOwnershipFilter.value === 'all' ||
      (selectedOwnershipFilter.value === 'created' ? isCreatedByMe(o) : !isCreatedByMe(o))
    const matchesStatus =
      !showOnlyActiveOutings.value || o.status === 'active' || o.status === 'planning'
    return matchesCategory && matchesOwnership && matchesStatus
  })
})

const totalTrackedSpend = computed(() => {
  return outingStore.outings.reduce((sum, o) => sum + (o.totalSpent || 0), 0)
})

const respondingInviteId = ref<string | null>(null)

const pendingInvitations = computed(() => {
  return outingStore.outings.filter(
    (o) =>
      !isCreatedByMe(o) &&
      o.myMembership?.joinStatus === 'joined' &&
      o.myMembership?.rsvpStatus === 'pending' &&
      !isOutingDateExpired(o),
  )
})

async function handleRespondToDashboardInvite(
  item: (typeof outingStore.outings)[number],
  status: 'going' | 'maybe' | 'not_going',
) {
  const memberId = item.myMembership?.id
  if (!memberId) return

  try {
    respondingInviteId.value = item.id
    await apiFetch(`/api/outings/${item.id}/members/${memberId}`, {
      method: 'PATCH',
      body: { rsvpStatus: status },
    })

    await Promise.all([
      outingStore.fetchMyOutings(),
      notificationsStore.fetchNotifications(true),
    ])

    const msgMap = {
      going: `You accepted the invite to "${item.title}"!`,
      maybe: `Marked Maybe for "${item.title}".`,
      not_going: `Declined the invite to "${item.title}".`,
    }
    toast.add({
      title: status === 'going' ? 'Invitation Accepted!' : status === 'maybe' ? 'Marked as Maybe' : 'Invitation Declined',
      description: msgMap[status],
      variant: status === 'not_going' ? 'default' : 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not update invitation',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    respondingInviteId.value = null
  }
}

const activeOutingsCount = computed(() => {
  return outingStore.outings.filter((o) => o.status === 'active' || o.status === 'planning').length
})
</script>

<template>
  <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
    <!-- ======================================================================= -->
    <!-- A. NON-LOGGED-IN HOME PAGE: Interactive Hero, Quick Launchers & Live Demo -->
    <!-- ======================================================================= -->
    <template v-if="!authStore.loggedIn">
      <!-- 1. Hero Grid: Left (Value Prop + Instant Guest Start + 2 Category Launchers) | Right (Interactive Live Bill Split Demo) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <!-- Left Hero Column (7 cols) -->
        <div class="lg:col-span-7 space-y-6">
          <div class="space-y-3">
            <div class="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 text-xs font-semibold text-primary">
              <LucideIcon name="sparkles" class="w-3.5 h-3.5" />
              <span>Zero Sign-Up Needed • Built for Group Dinners &amp; Trips</span>
            </div>

            <h1 class="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground leading-[1.15]">
              Plan Dinners &amp; Trips.
              <span class="text-primary">Split Bills with Zero Math.</span>
            </h1>

            <p class="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
              Start an outing plan in seconds with just your name. Pre-add your squad before they even open your WhatsApp invite link, log restaurant or trip bills, and settle up in minimum UPI transfers.
            </p>
          </div>

          <!-- Instant Guest Quick-Start Card -->
          <Card class="p-4 sm:p-5 border-primary/30 bg-primary/[0.03] shadow-xs space-y-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-foreground flex items-center gap-1.5">
                <LucideIcon name="rocket" class="w-4 h-4 text-primary" />
                Start Instantly — No Password Required
              </span>
              <button
                type="button"
                class="text-xs font-semibold text-primary hover:underline cursor-pointer"
                @click="authStore.openUpgradeModal()"
              >
                Already have an account? Sign In
              </button>
            </div>

            <form
              class="flex flex-col sm:flex-row gap-2.5"
              @submit.prevent="handleQuickGuestStart()"
            >
              <Input
                v-model="quickGuestName"
                placeholder="Enter your name (e.g. Arjun)..."
                icon="user"
                size="lg"
                class="flex-1 bg-card"
              />
              <Button
                type="submit"
                variant="default"
                size="lg"
                icon="arrow-right"
                class="font-bold shrink-0"
                :loading="isStartingGuest"
              >
                Plan New Outing
              </Button>
            </form>
          </Card>

          <!-- 2 Interactive Category Quick-Launch Cards: Dinner & Cafe vs Trip & Vacation -->
          <div class="space-y-2.5">
            <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Or Pick What You're Planning Today
            </p>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <!-- Card 1: Dinner & Cafe -->
              <Card
                class="p-5 hover:border-amber-500/60 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between gap-4"
                @click="handleQuickGuestStart('restaurant')"
              >
                <div class="space-y-3">
                  <div class="flex items-center justify-between">
                    <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 group-hover:bg-amber-500 group-hover:text-white transition-colors">
                      <LucideIcon name="utensils" class="w-5 h-5" />
                    </div>
                    <Badge variant="secondary" class="text-[11px]">Single Date &amp; Time</Badge>
                  </div>

                  <div>
                    <h3 class="text-base font-bold text-foreground group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                      Dinner &amp; Cafe Outing
                    </h3>
                    <p class="text-xs text-muted-foreground mt-1 leading-relaxed">
                      Auto-titled by restaurant &amp; date (e.g. <em>Dinner at Truffles • 24 Nov</em>). Split food, drinks &amp; cab bills.
                    </p>
                  </div>

                  <!-- Quick Restaurant Chips -->
                  <div class="flex flex-wrap gap-1.5 pt-1" @click.stop>
                    <button
                      v-for="spot in ['Truffles', 'Toit', 'Third Wave']"
                      :key="spot"
                      type="button"
                      class="rounded-full border border-border bg-secondary/70 hover:border-amber-500/60 hover:text-amber-700 dark:hover:text-amber-400 px-2.5 py-0.5 text-[11px] font-medium text-foreground transition-colors cursor-pointer"
                      @click="handleQuickGuestStart('restaurant', spot)"
                    >
                      + {{ spot }}
                    </button>
                  </div>
                </div>

                <div class="pt-3 border-t border-border flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-400">
                  <span>Plan Dinner / Cafe</span>
                  <LucideIcon name="arrow-right" class="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Card>

              <!-- Card 2: Trip & Vacation -->
              <Card
                class="p-5 hover:border-sky-500/60 hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between gap-4"
                @click="handleQuickGuestStart('trip')"
              >
                <div class="space-y-3">
                  <div class="flex items-center justify-between">
                    <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 group-hover:bg-sky-500 group-hover:text-white transition-colors">
                      <LucideIcon name="compass" class="w-5 h-5" />
                    </div>
                    <Badge variant="secondary" class="text-[11px]">From &amp; To Dates</Badge>
                  </div>

                  <div>
                    <h3 class="text-base font-bold text-foreground group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors">
                      Trip &amp; Vacation Plan
                    </h3>
                    <p class="text-xs text-muted-foreground mt-1 leading-relaxed">
                      Multi-day trip tracker (e.g. <em>Goa Trip • 28–30 Nov</em>). Log stays, fuel, tickets &amp; simplify group debts.
                    </p>
                  </div>

                  <!-- Quick Destination Chips -->
                  <div class="flex flex-wrap gap-1.5 pt-1" @click.stop>
                    <button
                      v-for="dest in ['Goa', 'Coorg', 'Pondicherry']"
                      :key="dest"
                      type="button"
                      class="rounded-full border border-border bg-secondary/70 hover:border-sky-500/60 hover:text-sky-700 dark:hover:text-sky-400 px-2.5 py-0.5 text-[11px] font-medium text-foreground transition-colors cursor-pointer"
                      @click="handleQuickGuestStart('trip', dest)"
                    >
                      + {{ dest }}
                    </button>
                  </div>
                </div>

                <div class="pt-3 border-t border-border flex items-center justify-between text-xs font-bold text-sky-700 dark:text-sky-400">
                  <span>Plan Road Trip / Stay</span>
                  <LucideIcon name="arrow-right" class="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Card>
            </div>
          </div>
        </div>

        <!-- Right Hero Column (5 cols): Interactive Live Bill-Split & Debt-Simplification Demo -->
        <div class="lg:col-span-5">
          <Card class="overflow-hidden border-primary/30 shadow-md">
            <!-- Top Demo Switcher Header -->
            <div class="bg-logo-panel-texture border-b border-brand/20 px-4 py-3 flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <span class="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span class="text-xs font-bold text-foreground">Interactive Split Preview</span>
              </div>

              <div class="inline-flex items-center rounded-lg bg-card border border-border p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  class="rounded-md px-2.5 py-1 transition cursor-pointer"
                  :class="
                    activeDemoScenario === 'restaurant'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  "
                  @click="activeDemoScenario = 'restaurant'; extraDemoBillAdded = false"
                >
                  Dinner Demo
                </button>
                <button
                  type="button"
                  class="rounded-md px-2.5 py-1 transition cursor-pointer"
                  :class="
                    activeDemoScenario === 'trip'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  "
                  @click="activeDemoScenario = 'trip'; extraDemoBillAdded = false"
                >
                  Trip Demo
                </button>
              </div>
            </div>

            <CardContent class="p-5 space-y-4">
              <!-- Demo Outing Header -->
              <div class="flex items-start justify-between gap-3 pb-3 border-b border-border">
                <div>
                  <Badge variant="default" class="text-[10px] mb-1">
                    {{ demoScenarios.category }}
                  </Badge>
                  <h3 class="text-base font-bold text-foreground">
                    {{ demoScenarios.title }}
                  </h3>
                  <p class="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                    <LucideIcon name="calendar" class="w-3 h-3 text-primary" />
                    {{ demoScenarios.dateLabel }}
                  </p>
                </div>

                <div class="text-right">
                  <p class="text-[11px] text-muted-foreground">Total Spend</p>
                  <p class="text-lg font-extrabold text-foreground">
                    {{ formatMoney(demoScenarios.total) }}
                  </p>
                  <p class="text-[10px] text-primary font-semibold">
                    {{ formatMoney(demoScenarios.perPerson) }} / person
                  </p>
                </div>
              </div>

              <!-- Logged Bills in Demo -->
              <div class="space-y-2">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-bold text-foreground">Logged Group Bills ({{ demoScenarios.bills.length }})</span>
                  <button
                    v-if="!extraDemoBillAdded"
                    type="button"
                    class="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    @click="extraDemoBillAdded = true"
                  >
                    {{ demoScenarios.extraButtonLabel }}
                  </button>
                  <button
                    v-else
                    type="button"
                    class="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    @click="extraDemoBillAdded = false"
                  >
                    Reset extra bill
                  </button>
                </div>

                <div class="space-y-1.5">
                  <div
                    v-for="bill in demoScenarios.bills"
                    :key="bill.id"
                    class="flex items-center justify-between rounded-lg border border-border bg-secondary/30 px-3 py-2 text-xs"
                  >
                    <div class="flex items-center gap-2 min-w-0">
                      <LucideIcon :name="bill.icon" class="w-3.5 h-3.5 text-primary shrink-0" />
                      <div class="truncate">
                        <p class="font-semibold text-foreground truncate">{{ bill.title }}</p>
                        <p class="text-[10px] text-muted-foreground">Paid by {{ bill.payer }} • Equal split (4)</p>
                      </div>
                    </div>
                    <span class="font-bold text-foreground shrink-0">
                      {{ formatMoney(bill.amount) }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Smart Simplified Settlements Output -->
              <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3.5 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <LucideIcon name="zap" class="w-3.5 h-3.5" />
                    Simplified Minimum Transfers
                  </span>
                  <Badge variant="success" class="text-[10px] px-1.5 py-0">
                    Auto-Calculated
                  </Badge>
                </div>

                <div class="space-y-1.5">
                  <div
                    v-for="(tr, idx) in demoScenarios.transfers"
                    :key="idx"
                    class="flex items-center justify-between rounded-lg bg-card/90 border border-border/80 px-3 py-1.5 text-xs"
                  >
                    <div class="flex items-center gap-1.5">
                      <span class="font-semibold text-foreground">{{ tr.from }}</span>
                      <LucideIcon name="arrow-right" class="w-3 h-3 text-muted-foreground" />
                      <span class="font-semibold text-foreground">{{ tr.to }}</span>
                    </div>
                    <span class="font-bold text-emerald-600 dark:text-emerald-400">
                      {{ formatMoney(tr.amount) }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Try This Template CTA -->
              <Button
                type="button"
                variant="default"
                size="md"
                block
                icon="sparkles"
                class="font-bold"
                @click="handleQuickGuestStart(demoScenarios.categoryKey, demoScenarios.place)"
              >
                Use This "{{ demoScenarios.category }}" Template
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <!-- 2. Join with Invite Code Banner + 3 Feature Highlights -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pt-2 border-t border-border">
        <!-- Join Friend's Outing Card (4 cols) -->
        <Card class="lg:col-span-4 flex flex-col justify-between">
          <CardHeader>
            <CardTitle class="text-sm font-bold flex items-center gap-2">
              <LucideIcon name="qr-code" class="w-4 h-4 text-primary" />
              Have a Friend's Invite Link or Code?
            </CardTitle>
            <CardDescription>
              Paste the invite link or 8-character code shared on WhatsApp to claim your name and view bills.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form class="space-y-2.5" @submit.prevent="handleJoinWithCode">
              <Input
                v-model="joinCodeInput"
                placeholder="Paste invite code or link..."
                icon="link"
                class="w-full"
              />
              <Button
                type="submit"
                variant="secondary"
                block
                size="sm"
                icon="arrow-right"
                class="font-semibold"
              >
                Open Outing Invite
              </Button>
            </form>
          </CardContent>
        </Card>

        <!-- 3 Feature Highlights Grid (8 cols) -->
        <div class="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card class="p-5 space-y-2.5">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <LucideIcon name="user-plus" class="w-5 h-5" />
            </div>
            <h3 class="text-sm font-bold text-foreground">
              Split Before Friends Join
            </h3>
            <p class="text-xs text-muted-foreground leading-relaxed">
              Pre-add your friends by name at the restaurant table and split bills immediately. They can claim their name via your invite link later.
            </p>
          </Card>

          <Card class="p-5 space-y-2.5">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <LucideIcon name="scale" class="w-5 h-5" />
            </div>
            <h3 class="text-sm font-bold text-foreground">
              Zero Circular Debts
            </h3>
            <p class="text-xs text-muted-foreground leading-relaxed">
              If Rahul owes Priya and Priya owes Arjun, SquadSplit cancels out the middleman into a single direct UPI transfer.
            </p>
          </Card>

          <Card class="p-5 space-y-2.5">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <LucideIcon name="calendar-clock" class="w-5 h-5" />
            </div>
            <h3 class="text-sm font-bold text-foreground">
              Auto-Titled &amp; Reschedulable
            </h3>
            <p class="text-xs text-muted-foreground leading-relaxed">
              Outings auto-title from your restaurant &amp; date, and expired plan dates highlight automatically with 1-tap rescheduling.
            </p>
          </Card>
        </div>
      </div>
    </template>

    <!-- ======================================================================= -->
    <!-- B. LOGGED-IN USER DASHBOARD: My Outings, KPIs, Expired Alerts & Tools   -->
    <!-- ======================================================================= -->
    <template v-else>
      <!-- 0. Guest User Upgrade Callout Banner (Shown only when signed in as a Quick Guest) -->
      <div
        v-if="authStore.isGuest && authStore.user"
        class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3"
      >
        <div class="flex items-start sm:items-center gap-3">
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white">
            <LucideIcon name="user-check" class="w-4 h-4" />
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <p class="text-sm font-bold text-foreground">
                You're using a Quick Guest session ({{ authStore.user.name }})
              </p>
              <Badge variant="warning" class="text-[10px] px-1.5 py-0">Guest</Badge>
            </div>
            <p class="text-xs text-muted-foreground mt-0.5">
              Register with your email to permanently save your outings, expenses, and friends across all devices.
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant="default"
          icon="user-check"
          class="font-semibold shrink-0"
          @click="authStore.openUpgradeModal()"
        >
          Register / Save Account
        </Button>
      </div>

      <div class="flex flex-col gap-6">
        <!-- 1. KPI Summary Widgets: Positioned below outings on mobile (order-2) in a compact 2x2 grid, and top row on desktop (md:order-1) -->
        <div class="order-2 md:order-1 space-y-2">
          <div class="flex items-center justify-between md:hidden px-0.5">
            <span class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Quick Activity Summary
            </span>
            <span class="text-[11px] text-muted-foreground">Tap to filter or view</span>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <!-- Widget 1: My Outings (Shows All Outings) -->
            <Card
              class="p-3 sm:p-4 flex items-center justify-between gap-2 bg-card transition-all cursor-pointer"
              :class="
                !showOnlyActiveOutings && selectedCategoryFilter === 'all' && selectedOwnershipFilter === 'all'
                  ? 'border-primary/40'
                  : 'hover:border-primary/40'
              "
              @click="handleSelectAllOutingsWidget"
            >
              <div class="space-y-0.5 min-w-0">
                <p class="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
                  My Outings
                </p>
                <p class="text-lg sm:text-2xl font-bold text-foreground leading-tight">
                  {{ outingStore.outings.length }}
                </p>
                <p class="text-[10px] text-muted-foreground sm:hidden">All plans</p>
              </div>
              <div class="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <LucideIcon name="calendar-days" class="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
            </Card>

            <!-- Widget 2: Active & Planning (Toggles Active Filter) -->
            <Card
              class="p-3 sm:p-4 flex items-center justify-between gap-2 transition-all cursor-pointer"
              :class="
                showOnlyActiveOutings
                  ? 'border-emerald-500 bg-emerald-500/[0.06] ring-1 ring-emerald-500/30'
                  : 'hover:border-emerald-500/40'
              "
              @click="handleToggleActiveOutingsWidget"
            >
              <div class="space-y-0.5 min-w-0">
                <p class="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
                  Active &amp; Planning
                </p>
                <div class="flex items-center gap-1.5">
                  <p class="text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 leading-tight">
                    {{ activeOutingsCount }}
                  </p>
                  <Badge
                    v-if="showOnlyActiveOutings"
                    variant="success"
                    class="text-[9px] px-1.5 py-0"
                  >
                    Filtered
                  </Badge>
                </div>
                <p class="text-[10px] text-muted-foreground sm:hidden">
                  {{ showOnlyActiveOutings ? 'Showing active' : 'Tap to filter' }}
                </p>
              </div>
              <div class="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <LucideIcon name="compass" class="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
            </Card>

            <!-- Widget 3: Total Tracked Spend (Read-Only Summary) -->
            <Card class="p-3 sm:p-4 flex items-center justify-between gap-2 bg-card">
              <div class="space-y-0.5 min-w-0">
                <p class="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
                  Total Tracked Spend
                </p>
                <p class="text-lg sm:text-2xl font-bold text-foreground leading-tight truncate">
                  {{ formatMoney(totalTrackedSpend) }}
                </p>
                <p class="text-[10px] text-muted-foreground sm:hidden">Across all bills</p>
              </div>
              <div class="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <LucideIcon name="indian-rupee" class="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
            </Card>

            <!-- Widget 4: Friends (Navigates to /friends) -->
            <Card
              class="p-3 sm:p-4 flex items-center justify-between gap-2 hover:border-primary/50 transition-colors cursor-pointer group"
              @click="router.push('/friends')"
            >
              <div class="space-y-0.5 min-w-0">
                <p class="text-[11px] sm:text-xs font-medium text-muted-foreground truncate flex items-center gap-1">
                  <span>Friends</span>
                  <span class="hidden sm:inline">(★ Frequent)</span>
                </p>
                <p class="text-lg sm:text-2xl font-bold text-foreground leading-tight">
                  {{ outingStore.frequentFriends.length }}
                  <span
                    v-if="outingStore.starredFriends.length > 0"
                    class="text-xs sm:text-sm font-semibold text-amber-500"
                  >
                    ({{ outingStore.starredFriends.length }} ★)
                  </span>
                </p>
                <p class="text-[10px] font-semibold text-primary flex items-center gap-0.5">
                  <span>Manage</span>
                  <LucideIcon name="arrow-right" class="w-2.5 h-2.5 group-hover:translate-x-0.5 transition-transform" />
                </p>
              </div>
              <div class="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
                <LucideIcon name="users" class="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
            </Card>
          </div>
        </div>

        <!-- 2. Main 2-Column Workspace: Shown first on mobile (order-1) so Outings & Create Plan are immediately visible -->
        <div
          ref="outingsSectionRef"
          class="order-1 md:order-2 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <!-- Left Main Column (8 cols): Outings & Plans -->
          <div class="lg:col-span-8 space-y-4">
            <!-- Pending Outing Invitations Banner (Direct Accept / Maybe / Decline on Dashboard) -->
            <div
              v-if="pendingInvitations.length > 0"
              class="rounded-2xl border border-primary/40 bg-primary/[0.06] p-4 space-y-3 shadow-2xs"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                    <LucideIcon name="party-popper" class="w-4 h-4" />
                  </div>
                  <div>
                    <h2 class="text-sm font-bold text-foreground leading-tight">
                      Pending Outing {{ pendingInvitations.length === 1 ? 'Invitation' : 'Invitations' }} ({{ pendingInvitations.length }})
                    </h2>
                    <p class="text-[11px] text-muted-foreground">
                      Accept or decline below so your friends know you're joining.
                    </p>
                  </div>
                </div>
              </div>

              <div class="space-y-2.5">
                <div
                  v-for="inv in pendingInvitations"
                  :key="inv.id"
                  class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 shadow-2xs"
                >
                  <div
                    class="min-w-0 flex-1 cursor-pointer group"
                    @click="router.push(`/outings/${inv.id}`)"
                  >
                    <div class="flex items-center gap-2">
                      <p class="text-sm font-bold text-foreground group-hover:text-primary transition-colors truncate">
                        {{ inv.title }}
                      </p>
                      <Badge variant="secondary" class="text-[10px] shrink-0">
                        {{ getCategoryLabel(inv.category) }}
                      </Badge>
                    </div>
                    <p class="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span v-if="formatCardDate(inv)" class="inline-flex items-center gap-1">
                        <LucideIcon name="calendar" class="w-3 h-3 text-primary" />
                        {{ formatCardDate(inv) }}
                      </span>
                      <span v-if="inv.location" class="inline-flex items-center gap-1 truncate">
                        <LucideIcon name="map-pin" class="w-3 h-3 text-primary" />
                        {{ inv.location }}
                      </span>
                    </p>
                  </div>

                  <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      size="xs"
                      variant="default"
                      icon="check"
                      class="font-bold"
                      :loading="respondingInviteId === inv.id"
                      @click="handleRespondToDashboardInvite(inv, 'going')"
                    >
                      Accept Invite
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      class="font-semibold"
                      :disabled="respondingInviteId === inv.id"
                      @click="handleRespondToDashboardInvite(inv, 'maybe')"
                    >
                      Maybe
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      class="text-muted-foreground hover:text-destructive"
                      :disabled="respondingInviteId === inv.id"
                      @click="handleRespondToDashboardInvite(inv, 'not_going')"
                    >
                      Decline
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <div class="space-y-3">
              <!-- Row 1: Section Title -->
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <h1 class="text-lg font-bold text-foreground">Your Outings &amp; Group Plans</h1>
                <Badge variant="secondary" class="text-xs">{{ filteredOutings.length }}</Badge>
                <Badge
                  v-if="showOnlyActiveOutings"
                  variant="success"
                  class="text-[11px] cursor-pointer"
                  @click="showOnlyActiveOutings = false"
                >
                  Active Only ✕
                </Badge>
              </div>

              <!-- Row 2: Balanced Filter Toolbar (Ownership left, Category right on desktop; stacked cleanly on mobile) -->
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <!-- Ownership Filter Tabs (All / My Plans / Invited) -->
                <div class="grid grid-cols-3 sm:inline-flex w-full sm:w-auto items-center rounded-lg bg-secondary p-1 text-xs font-medium">
                  <button
                    type="button"
                    class="rounded-md px-2.5 py-1.5 text-center whitespace-nowrap transition cursor-pointer"
                    :class="selectedOwnershipFilter === 'all' ? 'bg-card text-foreground shadow-2xs font-semibold' : 'text-muted-foreground hover:text-foreground'"
                    @click="selectedOwnershipFilter = 'all'"
                  >
                    All ({{ outingStore.outings.length }})
                  </button>
                  <button
                    type="button"
                    class="rounded-md px-2.5 py-1.5 text-center whitespace-nowrap transition cursor-pointer inline-flex items-center justify-center gap-1"
                    :class="selectedOwnershipFilter === 'created' ? 'bg-card text-foreground shadow-2xs font-semibold' : 'text-muted-foreground hover:text-foreground'"
                    @click="selectedOwnershipFilter = 'created'"
                  >
                    <LucideIcon name="crown" class="w-3 h-3 text-amber-500 shrink-0" />
                    <span>My Plans ({{ createdByMeCount }})</span>
                  </button>
                  <button
                    type="button"
                    class="rounded-md px-2.5 py-1.5 text-center whitespace-nowrap transition cursor-pointer"
                    :class="selectedOwnershipFilter === 'joined' ? 'bg-card text-foreground shadow-2xs font-semibold' : 'text-muted-foreground hover:text-foreground'"
                    @click="selectedOwnershipFilter = 'joined'"
                  >
                    Invited ({{ invitedPlansCount }})
                  </button>
                </div>

                <!-- Category Filter Dropdown -->
                <div class="w-full sm:w-52">
                  <Select v-model="selectedCategoryFilter">
                    <SelectTrigger class="h-9 rounded-lg px-2.5 text-xs font-medium" aria-label="Filter outings by type">
                      <div class="flex items-center gap-2 min-w-0">
                        <LucideIcon :name="activeCategoryFilterOption.icon" class="w-3.5 h-3.5 shrink-0" :class="activeCategoryFilterOption.iconClass" />
                        <span class="truncate font-semibold text-foreground">{{ activeCategoryFilterOption.label }}</span>
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem
                        v-for="opt in categoryFilterOptions"
                        :key="opt.value"
                        :value="opt.value"
                      >
                        <div class="flex items-center gap-2 text-xs font-medium">
                          <LucideIcon :name="opt.icon" class="w-3.5 h-3.5 shrink-0" :class="opt.iconClass" />
                          <span>{{ opt.label }}</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

          <!-- Loading Skeleton -->
          <div v-if="outingStore.isLoading" class="grid sm:grid-cols-2 gap-4">
            <Card v-for="i in 4" :key="i" class="h-40 animate-pulse p-5 space-y-3">
              <div class="h-5 w-1/3 bg-secondary rounded"></div>
              <div class="h-4 w-2/3 bg-secondary rounded"></div>
              <div class="h-4 w-1/2 bg-secondary rounded"></div>
            </Card>
          </div>

          <!-- Empty State -->
          <Card
            v-else-if="filteredOutings.length === 0"
            class="p-8 sm:p-10 text-center space-y-4 border-dashed"
          >
            <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <LucideIcon name="calendar-days" class="w-6 h-6" />
            </div>
            <div class="space-y-1 max-w-md mx-auto">
              <h3 class="text-base font-bold text-foreground">
                {{
                  selectedOwnershipFilter === 'created'
                    ? 'No plans created by you yet'
                    : selectedOwnershipFilter === 'joined'
                      ? 'No invited plans found'
                      : selectedCategoryFilter === 'all'
                        ? 'No outings yet'
                        : `No ${getCategoryLabel(selectedCategoryFilter).toLowerCase()} plans found`
                }}
              </h3>
              <p class="text-xs text-muted-foreground leading-relaxed">
                Create a new outing plan for your next dinner, cafe meetup, or weekend trip to invite friends and split bills effortlessly.
              </p>
            </div>
            <div class="pt-1 flex justify-center gap-2">
              <Button to="/outings/new" variant="default" size="md" icon="plus">
                Create Your First Outing
              </Button>
            </div>
          </Card>

          <!-- Outings Grid -->
          <div v-else class="grid sm:grid-cols-2 gap-4">
            <div
              v-for="item in filteredOutings"
              :key="item.id"
              class="group block cursor-pointer"
              @click="router.push(`/outings/${item.id}`)"
            >
              <Card
                class="h-full p-5 hover:shadow-md transition-all flex flex-col justify-between gap-4"
                :class="
                  isOutingDateExpired(item)
                    ? 'border-amber-500/60 bg-amber-500/[0.02] hover:border-amber-500'
                    : 'hover:border-primary/60'
                "
              >
                <div class="space-y-2.5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                      <div
                        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors"
                        :class="
                          isOutingDateExpired(item)
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 group-hover:bg-amber-500 group-hover:text-white'
                            : (categoryIconAccentMap[item.category] || categoryIconAccentMap.outing)
                        "
                      >
                        <LucideIcon :name="categoryIconMap[item.category] || 'map-pin'" class="w-4 h-4" />
                      </div>
                      <div>
                        <h3 class="font-bold text-sm text-foreground group-hover:text-primary transition-colors line-clamp-1">
                          {{ item.title }}
                        </h3>
                        <p class="text-xs text-muted-foreground flex items-center gap-1">
                          <span>{{ getCategoryLabel(item.category) }}</span>
                          <span v-if="item.location" class="truncate max-w-[130px]">• {{ item.location }}</span>
                        </p>
                      </div>
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0">
                      <Badge
                        v-if="item.myMembership?.rsvpStatus === 'pending' && !isOutingDateExpired(item)"
                        variant="default"
                        class="text-[10px] font-bold animate-pulse"
                      >
                        Invited • RSVP
                      </Badge>
                      <Badge
                        :variant="
                          isOutingDateExpired(item)
                            ? 'warning'
                            : item.status === 'active'
                              ? 'success'
                              : item.status === 'planning'
                                ? 'default'
                                : item.status === 'settling'
                                  ? 'warning'
                                  : 'secondary'
                        "
                        class="capitalize text-[11px]"
                      >
                        {{ isOutingDateExpired(item) ? 'Date Expired' : item.status }}
                      </Badge>
                    </div>
                  </div>

                  <!-- Planned Date & Expired Highlight Pill with Update Date / Delete Actions -->
                  <div v-if="formatCardDate(item)" class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span
                      class="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold"
                      :class="
                        isOutingDateExpired(item)
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                          : 'bg-secondary text-muted-foreground'
                      "
                    >
                      <LucideIcon
                        :name="isOutingDateExpired(item) ? 'alert-triangle' : 'calendar'"
                        class="w-3 h-3"
                      />
                      <span>{{ formatCardDate(item) }}</span>
                    </span>

                    <div
                      v-if="isOutingDateExpired(item)"
                      class="flex items-center gap-2"
                      @click.stop
                    >
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 transition-colors cursor-pointer"
                        @click.stop.prevent="router.push(`/outings/${item.id}?reschedule=1`)"
                      >
                        <LucideIcon name="calendar-clock" class="w-3 h-3" />
                        <span>Update Date</span>
                      </button>

                      <button
                        type="button"
                        class="inline-flex items-center gap-1 rounded-md bg-destructive/10 hover:bg-destructive/20 border border-destructive/30 px-2 py-0.5 text-[11px] font-bold text-destructive transition-colors cursor-pointer"
                        @click.stop.prevent="promptDeleteOuting(item)"
                      >
                        <LucideIcon name="trash-2" class="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  <p v-if="item.description" class="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                    {{ item.description }}
                  </p>

                  <!-- Inline Quick Accept / Decline Controls on Pending Invited Cards -->
                  <div
                    v-if="!isCreatedByMe(item) && item.myMembership?.rsvpStatus === 'pending' && !isOutingDateExpired(item)"
                    class="flex flex-wrap items-center gap-1.5 pt-1"
                    @click.stop
                  >
                    <Button
                      size="xs"
                      variant="default"
                      icon="check"
                      class="font-bold"
                      :loading="respondingInviteId === item.id"
                      @click.stop.prevent="handleRespondToDashboardInvite(item, 'going')"
                    >
                      Accept
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      class="font-semibold"
                      :disabled="respondingInviteId === item.id"
                      @click.stop.prevent="handleRespondToDashboardInvite(item, 'maybe')"
                    >
                      Maybe
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      class="text-muted-foreground hover:text-destructive"
                      :disabled="respondingInviteId === item.id"
                      @click.stop.prevent="handleRespondToDashboardInvite(item, 'not_going')"
                    >
                      Decline
                    </Button>
                  </div>
                </div>

                <div class="pt-3 border-t border-border flex items-center justify-between text-xs">
                  <span class="text-muted-foreground flex items-center gap-1.5 font-medium">
                    <LucideIcon name="users" class="w-3.5 h-3.5 text-primary" />
                    {{ item.memberCount || 1 }} {{ item.memberCount === 1 ? 'member' : 'members' }}
                  </span>

                  <div class="flex items-center gap-2">
                    <span class="font-bold text-foreground">
                      {{ formatMoney(item.totalSpent, item.currency) }}
                    </span>
                    <LucideIcon name="arrow-right" class="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>

        <!-- Right Sidebar Column (4 cols): My Squad & Frequent Friends + Quick Join -->
        <div class="lg:col-span-4 space-y-4">
          <!-- Card 1: Interactive My Squad & Friends (Displays Only Starred Frequent Friends) -->
          <Card>
            <CardHeader class="pb-3">
              <div class="flex items-center justify-between gap-2">
                <CardTitle class="text-sm font-bold flex items-center gap-2">
                  <LucideIcon name="star" class="w-4 h-4 fill-amber-400 text-amber-500" />
                  <span>My Squad &amp; Friends</span>
                  <Badge variant="secondary" class="text-[11px] px-1.5 py-0">
                    {{ outingStore.starredFriends.length }}
                  </Badge>
                </CardTitle>

                <NuxtLink
                  to="/friends"
                  class="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  <span>All Friends ({{ outingStore.frequentFriends.length }})</span>
                  <LucideIcon name="arrow-right" class="w-3 h-3" />
                </NuxtLink>
              </div>
              <CardDescription>
                Your starred Frequent Friends. Tap to select a group and start a new dinner or trip together.
              </CardDescription>
            </CardHeader>

            <CardContent class="space-y-3">
              <!-- Empty State when 0 Frequent Friends are Starred -->
              <div
                v-if="outingStore.starredFriends.length === 0"
                class="rounded-xl border border-dashed border-border bg-secondary/30 p-4 text-center space-y-2.5"
              >
                <div class="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
                  <LucideIcon name="star" class="w-4 h-4" />
                </div>
                <div class="space-y-1">
                  <p class="text-xs font-bold text-foreground">No starred Frequent Friends yet</p>
                  <p class="text-[11px] text-muted-foreground leading-relaxed">
                    {{
                      outingStore.frequentFriends.length > 0
                        ? 'Open the Friends tab and tap the ★ Star button on your regular crew to pin them here for 1-tap outing planning.'
                        : 'Add friends to an outing and star (★) your regular crew in the Friends tab to pin them here.'
                    }}
                  </p>
                </div>
                <div v-if="outingStore.frequentFriends.length > 0" class="pt-0.5">
                  <Button
                    to="/friends"
                    variant="outline"
                    size="xs"
                    icon="star"
                    class="font-semibold"
                  >
                    Star Friends ({{ outingStore.frequentFriends.length }} available)
                  </Button>
                </div>
              </div>

              <!-- Interactive Starred Frequent Friends List -->
              <template v-else>
                <div class="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    {{
                      selectedDashboardFriends.length > 0
                        ? `${selectedDashboardFriends.length} selected`
                        : 'Select frequent friends to plan together'
                    }}
                  </span>
                  <div class="flex items-center gap-2">
                    <button
                      v-if="selectedDashboardFriends.length > 0"
                      type="button"
                      class="text-muted-foreground hover:text-foreground cursor-pointer"
                      @click="selectedDashboardFriends = []"
                    >
                      Clear
                    </button>
                    <button
                      v-if="selectedDashboardFriends.length < outingStore.starredFriends.length"
                      type="button"
                      class="font-semibold text-primary hover:underline cursor-pointer"
                      @click="selectAllDashboardFriends"
                    >
                      + Select All ({{ outingStore.starredFriends.length }})
                    </button>
                  </div>
                </div>

                <div class="max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
                  <div
                    v-for="friend in outingStore.starredFriends"
                    :key="friend.key"
                    class="flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-all cursor-pointer"
                    :class="
                      isDashboardFriendSelected(friend.displayName)
                        ? 'border-primary bg-primary/8 ring-1 ring-primary/25'
                        : 'border-border bg-card hover:border-primary/40 hover:bg-accent/40'
                    "
                    @click="toggleDashboardFriend(friend.displayName)"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div
                        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold border transition-colors"
                        :class="
                          isDashboardFriendSelected(friend.displayName)
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                        "
                      >
                        <LucideIcon
                          v-if="isDashboardFriendSelected(friend.displayName)"
                          name="check"
                          class="w-3.5 h-3.5"
                        />
                        <span v-else>{{ friend.displayName.slice(0, 1).toUpperCase() }}</span>
                      </div>

                      <div class="min-w-0">
                        <div class="flex items-center gap-1">
                          <p class="text-xs font-bold text-foreground truncate">
                            {{ friend.displayName }}
                          </p>
                          <LucideIcon
                            name="star"
                            class="w-3 h-3 fill-amber-400 text-amber-500 shrink-0"
                          />
                        </div>
                        <p class="text-[10px] text-muted-foreground truncate">
                          {{ friend.outingsCount }} {{ friend.outingsCount === 1 ? 'outing' : 'outings' }}
                          <template v-if="friend.recentOutings[0]">
                            • {{ friend.recentOutings[0].title }}
                          </template>
                        </p>
                      </div>
                    </div>

                    <div class="flex items-center gap-1 shrink-0" @click.stop>
                      <button
                        type="button"
                        class="rounded-md p-1 text-amber-500 hover:bg-amber-500/10 transition-colors cursor-pointer"
                        title="Remove from Frequent Friends"
                        @click.stop="handleUnstarFromDashboard(friend)"
                      >
                        <LucideIcon
                          name="star"
                          class="w-3.5 h-3.5 fill-amber-400 text-amber-500"
                        />
                      </button>

                      <Button
                        :to="`/outings/new?friends=${encodeURIComponent(friend.displayName)}`"
                        size="xs"
                        variant="ghost"
                        class="shrink-0 text-[11px] text-primary hover:bg-primary/10"
                      >
                        + Plan
                      </Button>
                    </div>
                  </div>
                </div>

                <!-- Action Button when Friends are Selected -->
                <div v-if="selectedDashboardFriends.length > 0" class="pt-1">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    block
                    icon="sparkles"
                    class="font-bold"
                    @click="planOutingWithDashboardFriends"
                  >
                    Plan Outing with Selected ({{ selectedDashboardFriends.length }})
                  </Button>
                </div>
              </template>
            </CardContent>
          </Card>

          <!-- Card 2: Join with Invite Code -->
          <Card>
            <CardHeader>
              <CardTitle class="text-sm font-bold flex items-center gap-2">
                <LucideIcon name="qr-code" class="w-4 h-4 text-primary" />
                Join a Friend's Outing
              </CardTitle>
              <CardDescription>
                Paste an invite link or code shared on WhatsApp to join and split bills.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form class="space-y-2.5" @submit.prevent="handleJoinWithCode">
                <Input
                  v-model="joinCodeInput"
                  placeholder="Invite code or link"
                  icon="link"
                  class="w-full"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  block
                  size="sm"
                  icon="arrow-right"
                >
                  Open Outing Invite
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
        </div>
      </div>

      <!-- Delete Outing Confirmation Dialog -->
      <Dialog v-model:open="isDeleteConfirmOpen">
        <DialogContent class="sm:max-w-md">
          <DialogHeader>
            <DialogTitle class="flex items-center gap-2 text-destructive">
              <LucideIcon name="alert-triangle" class="w-5 h-5" />
              <span>Delete Outing?</span>
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete
              <strong class="text-foreground">"{{ outingToDelete?.title }}"</strong>?
              This will remove the outing plan, member list, and any logged expenses. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <div class="flex justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              :disabled="isDeletingOuting"
              @click="isDeleteConfirmOpen = false"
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
              @click="handleConfirmDeleteFromDashboard"
            >
              Yes, Delete Outing
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </template>
  </div>
</template>
