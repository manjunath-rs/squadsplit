<script setup lang="ts">
import type { SplitMemberDraft } from '../../composables/useSplitCalculator'
import type { ExpenseRecord } from '../../stores/outing'

const props = defineProps<{
  outingId: string
  expenseToEdit?: ExpenseRecord | null
}>()

const isOpen = defineModel<boolean>('open', { default: false })
const isEditMode = computed(() => Boolean(props.expenseToEdit))

const outingStore = useOutingStore()
const toast = useToast()
const { computeMemberSplits } = useSplitCalculator()

const composerRootRef = ref<HTMLElement | null>(null)
const amountInputRef = ref<HTMLInputElement | null>(null)

const isSaving = ref(false)
const isMultiPayer = ref(false)
const activeExpandPanel = ref<'payer' | 'split' | null>(null)
const showDateAndNotes = ref(false)

const form = reactive({
  title: '',
  category: 'food' as 'food' | 'travel' | 'stay' | 'drinks' | 'tickets' | 'misc',
  travelMode: 'car' as 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'cab',
  amountRupees: '' as number | string,
  splitType: 'equal' as 'equal' | 'exact' | 'percentage' | 'shares',
  singlePayerId: '',
  expenseDate: new Date().toISOString().slice(0, 10),
  notes: '',
})

const multiPayerAmounts = reactive<Record<string, number>>({})
const memberSplitDrafts = ref<SplitMemberDraft[]>([])

const categories = [
  {
    value: 'food',
    label: 'Food',
    icon: 'utensils',
    suggestions: ['Dinner', 'Lunch', 'Breakfast & Coffee', 'Snacks & Cafe'],
  },
  {
    value: 'drinks',
    label: 'Drinks',
    icon: 'wine',
    suggestions: ['Drinks & Bar', 'Brewery & Pub', 'Party Drinks', 'Beverages'],
  },
  {
    value: 'travel',
    label: 'Travel',
    icon: 'car',
    suggestions: ['Local Cab / Auto', 'Car Fuel / Petrol', 'Fastag Toll & Parking'],
  },
  {
    value: 'stay',
    label: 'Stay',
    icon: 'bed-double',
    suggestions: ['Hotel Stay', 'Resort Booking', 'Airbnb / Villa', 'Homestay'],
  },
  {
    value: 'tickets',
    label: 'Tickets',
    icon: 'ticket',
    suggestions: ['Entry Tickets', 'Activity / Adventure', 'Movie / Show', 'Event Passes'],
  },
  {
    value: 'misc',
    label: 'Misc',
    icon: 'receipt',
    suggestions: ['Groceries & Water', 'Tips & Service', 'Supplies', 'Other Expense'],
  },
] as const

const travelModePresets = [
  {
    value: 'car',
    label: 'Car',
    icon: 'car',
    suggestions: ['Car Fuel / Petrol', 'Fastag Toll & Parking', 'Rental Car / Cab'],
  },
  {
    value: 'bus',
    label: 'Bus',
    icon: 'bus',
    suggestions: ['Bus Tickets', 'Sleeper Bus Booking', 'Bus Boarding Transfer'],
  },
  {
    value: 'train',
    label: 'Train',
    icon: 'train-front',
    suggestions: ['Train Tickets (IRCTC)', 'Station Cab Transfer', 'Train Onboard Meals'],
  },
  {
    value: 'flight',
    label: 'Flight',
    icon: 'plane',
    suggestions: ['Flight Tickets', 'Airport Cab Transfer', 'Extra Baggage Fee'],
  },
  {
    value: 'bike',
    label: 'Bike',
    icon: 'bike',
    suggestions: ['Bike Fuel / Petrol', 'Bike / Scooter Rental', 'Bike Parking'],
  },
  {
    value: 'cab',
    label: 'Local Cab',
    icon: 'navigation',
    suggestions: ['Local Cab / Auto', 'Sightseeing Taxi', 'Uber / Ola Ride'],
  },
] as const

const allKnownSuggestions = computed(() => {
  const catSuggestions = categories.flatMap((c) => [...c.suggestions])
  const travelSuggestions = travelModePresets.flatMap((t) => [...t.suggestions])
  return new Set<string>([...catSuggestions, ...travelSuggestions])
})

const activeTravelPreset = computed(
  () =>
    travelModePresets.find((t) => t.value === form.travelMode) ||
    travelModePresets[0],
)

const activeQuickSuggestions = computed(() => {
  if (form.category === 'travel') {
    return activeTravelPreset.value.suggestions
  }
  const cat = categories.find((c) => c.value === form.category)
  return cat ? cat.suggestions : categories[0].suggestions
})

function selectCategory(catValue: 'food' | 'travel' | 'stay' | 'drinks' | 'tickets' | 'misc') {
  form.category = catValue
  if (catValue === 'travel') {
    selectTravelModeInModal(form.travelMode, false)
  } else {
    if (form.title && allKnownSuggestions.value.has(form.title.trim())) {
      form.title = ''
    }
  }
}

function selectTravelModeInModal(
  mode: 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'cab',
  autoFillTitle = true,
) {
  form.travelMode = mode
  if (!autoFillTitle) return
  const preset = travelModePresets.find((t) => t.value === mode)
  if (preset) {
    if (!form.title.trim() || allKnownSuggestions.value.has(form.title.trim())) {
      form.title = preset.suggestions[0]
    }
  }
}

const splitTypeOptions = [
  { value: 'equal', label: 'Equal (=)', desc: 'Same share for each selected friend' },
  { value: 'exact', label: 'Exact (₹)', desc: 'Enter exact rupee amount per friend' },
  { value: 'percentage', label: 'Percent (%)', desc: 'Split by percentage (must total 100%)' },
  { value: 'shares', label: 'Shares (1x)', desc: 'Split by weight (e.g. 2x for couples)' },
] as const

function initializeDrafts() {
  const activeMembers = outingStore.joinedMembers
  if (!activeMembers.length) return

  activeExpandPanel.value = null
  showDateAndNotes.value = false

  const defaultOutingMode =
    (outingStore.currentOuting?.travelMode as
      | 'car'
      | 'bus'
      | 'train'
      | 'flight'
      | 'bike'
      | undefined) ||
    'car'

  form.travelMode = defaultOutingMode

  for (const key of Object.keys(multiPayerAmounts)) {
    multiPayerAmounts[key] = 0
  }
  for (const m of activeMembers) {
    multiPayerAmounts[m.id] = 0
  }

  const editing = props.expenseToEdit
  if (editing) {
    form.title = editing.title
    form.category = editing.category
    form.amountRupees = Number((editing.totalAmount / 100).toFixed(2))
    form.splitType = editing.splitType
    form.expenseDate = editing.expenseDate
      ? new Date(editing.expenseDate).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10)
    form.notes = editing.notes || ''

    if (editing.payers.length > 1) {
      isMultiPayer.value = true
      form.singlePayerId =
        editing.payers[0]?.memberId || outingStore.myMember?.id || activeMembers[0]?.id || ''
      for (const p of editing.payers) {
        multiPayerAmounts[p.memberId] = Number((p.amountPaid / 100).toFixed(2))
      }
    } else {
      isMultiPayer.value = false
      form.singlePayerId =
        editing.payers[0]?.memberId || outingStore.myMember?.id || activeMembers[0]?.id || ''
    }

    const splitByMember = new Map(editing.splits.map((s) => [s.memberId, s]))
    memberSplitDrafts.value = activeMembers.map((m) => {
      const existingSplit = splitByMember.get(m.id)
      const included = Boolean(existingSplit && existingSplit.amountOwed > 0)
      const exactRupees = existingSplit
        ? Number((existingSplit.amountOwed / 100).toFixed(2))
        : 0
      const percentage =
        editing.splitType === 'percentage' && existingSplit?.splitValue != null
          ? existingSplit.splitValue
          : existingSplit && editing.totalAmount > 0
            ? Number(((existingSplit.amountOwed / editing.totalAmount) * 100).toFixed(2))
            : 0
      const shares =
        editing.splitType === 'shares' && existingSplit?.splitValue != null
          ? existingSplit.splitValue
          : 1

      return {
        memberId: m.id,
        displayName: m.displayName,
        included,
        exactRupees,
        percentage,
        shares,
      }
    })
    return
  }

  // Fresh create draft
  isMultiPayer.value = false
  form.title = ''
  form.amountRupees = ''
  form.notes = ''
  form.category = 'food'
  form.splitType = 'equal'
  form.expenseDate = new Date().toISOString().slice(0, 10)

  form.singlePayerId =
    outingStore.myMember?.id || activeMembers[0]?.id || ''

  // Default split participants to everyone marked 'going' (or all members if none marked going)
  const anyGoing = activeMembers.some((m) => m.rsvpStatus === 'going')

  memberSplitDrafts.value = activeMembers.map((m) => ({
    memberId: m.id,
    displayName: m.displayName,
    included: anyGoing ? m.rsvpStatus === 'going' : true,
    exactRupees: 0,
    percentage: Math.round(100 / activeMembers.length),
    shares: 1,
  }))
}

watch(
  [() => isOpen.value, () => props.expenseToEdit?.id],
  async ([opened]) => {
    if (opened) {
      initializeDrafts()
      await nextTick()
      composerRootRef.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      setTimeout(() => {
        amountInputRef.value?.focus()
      }, 150)
    } else {
      activeExpandPanel.value = null
      showDateAndNotes.value = false
    }
  },
  { immediate: true },
)

const totalPaise = computed(() => {
  const num = Number(form.amountRupees)
  if (!num || num <= 0) return 0
  return Math.round(num * 100)
})

const computedSplits = computed(() =>
  computeMemberSplits(totalPaise.value, form.splitType, memberSplitDrafts.value),
)

const splitPreviewMap = computed(() => {
  const map = new Map<string, number>()
  for (const item of computedSplits.value) {
    map.set(item.memberId, item.amountOwed)
  }
  return map
})

const includedMembersCount = computed(
  () => memberSplitDrafts.value.filter((d) => d.included).length,
)

const perPersonEqualPaise = computed(() => {
  if (!totalPaise.value || includedMembersCount.value === 0) return 0
  return Math.round(totalPaise.value / includedMembersCount.value)
})

const multiPayerSumPaise = computed(() => {
  return Object.values(multiPayerAmounts).reduce(
    (sum, val) => sum + Math.max(0, Math.round((Number(val) || 0) * 100)),
    0,
  )
})

const multiPayerRemainingPaise = computed(() => totalPaise.value - multiPayerSumPaise.value)

const exactSplitSumPaise = computed(() => {
  return computedSplits.value.reduce((sum, s) => sum + s.amountOwed, 0)
})

const percentageSum = computed(() => {
  return memberSplitDrafts.value
    .filter((d) => d.included)
    .reduce((sum, d) => sum + (Number(d.percentage) || 0), 0)
})

const singlePayerDisplayName = computed(() => {
  const m = outingStore.joinedMembers.find((item) => item.id === form.singlePayerId)
  if (!m) return 'Select Payer'
  return m.id === outingStore.myMember?.id ? `You (${m.displayName})` : m.displayName
})

const payerSummaryTitle = computed(() => {
  if (!isMultiPayer.value) {
    return singlePayerDisplayName.value
  }
  const activeCount = Object.values(multiPayerAmounts).filter((v) => Number(v) > 0).length
  return activeCount > 0 ? `${activeCount} People Paid` : 'Multiple Payers'
})

const payerSummarySubtitle = computed(() => {
  if (!isMultiPayer.value) {
    return totalPaise.value > 0
      ? `Paid full ${formatRupeesFromPaise(totalPaise.value)}`
      : 'Paying full bill'
  }
  if (totalPaise.value <= 0) return 'Enter each person’s contribution'
  if (multiPayerSumPaise.value === totalPaise.value) {
    return `Matches ${formatRupeesFromPaise(totalPaise.value)}`
  }
  return `${formatRupeesFromPaise(multiPayerSumPaise.value)} of ${formatRupeesFromPaise(totalPaise.value)}`
})

const splitSummaryTitle = computed(() => {
  const totalMembers = memberSplitDrafts.value.length
  const count = includedMembersCount.value
  const labelMap: Record<string, string> = {
    equal: count === totalMembers ? `Equally (All ${count})` : `Equally (${count} of ${totalMembers})`,
    exact: `Exact Amounts (${count})`,
    percentage: `By Percentage (${count})`,
    shares: `By Shares (${count})`,
  }
  return labelMap[form.splitType] || 'Equal Split'
})

const splitSummarySubtitle = computed(() => {
  if (includedMembersCount.value === 0) return 'Select at least 1 member'
  if (form.splitType === 'equal') {
    return totalPaise.value > 0
      ? `${formatRupeesFromPaise(perPersonEqualPaise.value)} / person`
      : 'Divided equally'
  }
  if (form.splitType === 'exact') {
    if (totalPaise.value <= 0) return 'Custom ₹ per member'
    return exactSplitSumPaise.value === totalPaise.value
      ? `Matches ${formatRupeesFromPaise(totalPaise.value)}`
      : `${formatRupeesFromPaise(exactSplitSumPaise.value)} / ${formatRupeesFromPaise(totalPaise.value)}`
  }
  if (form.splitType === 'percentage') {
    return `Total: ${percentageSum.value}% of 100%`
  }
  return 'Weighted share units'
})

const formattedExpenseDateChip = computed(() => {
  const today = new Date().toISOString().slice(0, 10)
  if (!form.expenseDate || form.expenseDate === today) return 'Today'
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
    }).format(new Date(form.expenseDate))
  } catch {
    return form.expenseDate
  }
})

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || '?'
  )
}

function fillRemainingPayerAmount(memberId: string) {
  if (totalPaise.value <= 0) return
  const othersPaise = Object.entries(multiPayerAmounts)
    .filter(([id]) => id !== memberId)
    .reduce((sum, [, val]) => sum + Math.max(0, Math.round((Number(val) || 0) * 100)), 0)
  const remainingPaise = Math.max(0, totalPaise.value - othersPaise)
  multiPayerAmounts[memberId] = Number((remainingPaise / 100).toFixed(2))
}

function adjustMemberShares(draft: SplitMemberDraft, delta: number) {
  const next = Math.max(0.5, (Number(draft.shares) || 1) + delta)
  draft.shares = next
}

function selectAllParticipants(selectGoingOnly = false) {
  for (const d of memberSplitDrafts.value) {
    if (selectGoingOnly) {
      const m = outingStore.joinedMembers.find((item) => item.id === d.memberId)
      d.included = m?.rsvpStatus === 'going'
    } else {
      d.included = true
    }
  }
}

function formatRupeesFromPaise(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: outingStore.currentOuting?.currency || 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100)
}

function handleCancel() {
  activeExpandPanel.value = null
  showDateAndNotes.value = false
  isOpen.value = false
}

async function handleSaveExpense() {
  if (totalPaise.value <= 0) {
    toast.add({
      title: 'Enter Amount',
      description: 'Please enter a valid expense amount greater than 0.',
      variant: 'warning',
    })
    amountInputRef.value?.focus()
    return
  }

  if (!form.title.trim()) {
    toast.add({
      title: 'Enter Expense Title',
      description: 'Tap a quick suggestion chip or type what this expense was for.',
      variant: 'warning',
    })
    return
  }

  // Build payers array
  const payers = isMultiPayer.value
    ? Object.entries(multiPayerAmounts)
        .map(([memberId, rupees]) => ({
          memberId,
          amountPaid: Math.round((Number(rupees) || 0) * 100),
        }))
        .filter((p) => p.amountPaid > 0)
    : [
        {
          memberId: form.singlePayerId,
          amountPaid: totalPaise.value,
        },
      ]

  const payersSum = payers.reduce((sum, p) => sum + p.amountPaid, 0)
  if (payersSum !== totalPaise.value) {
    activeExpandPanel.value = 'payer'
    toast.add({
      title: 'Payer Amounts Mismatch',
      description: `Payers total (${formatRupeesFromPaise(payersSum)}) must equal the bill total (${formatRupeesFromPaise(totalPaise.value)}).`,
      variant: 'destructive',
    })
    return
  }

  const splits = computedSplits.value.filter((s) => s.amountOwed > 0)
  const splitsSum = splits.reduce((sum, s) => sum + s.amountOwed, 0)

  if (splits.length === 0 || splitsSum !== totalPaise.value) {
    activeExpandPanel.value = 'split'
    toast.add({
      title: 'Split Amounts Mismatch',
      description: `Split shares (${formatRupeesFromPaise(splitsSum)}) must equal the bill total (${formatRupeesFromPaise(totalPaise.value)}).`,
      variant: 'destructive',
    })
    return
  }

  try {
    isSaving.value = true
    const payload = {
      title: form.title.trim(),
      category: form.category,
      totalAmount: totalPaise.value,
      splitType: form.splitType,
      expenseDate: form.expenseDate ? new Date(form.expenseDate).toISOString() : null,
      notes: form.notes,
      payers,
      splits,
    }

    const wasEditMode = Boolean(isEditMode.value && props.expenseToEdit)
    const saved =
      wasEditMode && props.expenseToEdit
        ? await outingStore.updateExpense(props.outingId, props.expenseToEdit.id, payload)
        : await outingStore.createExpense(props.outingId, payload)

    // Reset form
    form.title = ''
    form.amountRupees = ''
    form.notes = ''
    isMultiPayer.value = false
    activeExpandPanel.value = null
    showDateAndNotes.value = false
    isOpen.value = false

    toast.add({
      title: wasEditMode ? 'Expense Updated!' : 'Expense Logged!',
      description: `${wasEditMode ? 'Updated' : 'Added'} "${saved.title}" (${formatRupeesFromPaise(saved.totalAmount)}).`,
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not save expense',
      description: err?.data?.statusMessage || err?.message || 'Check your split amounts.',
      variant: 'destructive',
    })
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <!-- Smooth CSS Grid Height-Collapse Wrapper (1fr when open, 0fr when closed — zero layout snap) -->
  <div
    ref="composerRootRef"
    class="grid w-full max-w-full transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
    :class="
      isOpen
        ? 'grid-rows-[1fr] opacity-100'
        : 'grid-rows-[0fr] opacity-0 pointer-events-none'
    "
    :aria-hidden="!isOpen"
  >
    <div class="overflow-hidden min-h-0 w-full max-w-full">
      <div class="pb-6">
        <div
          class="w-full max-w-full overflow-hidden rounded-3xl border-2 border-primary/35 bg-card p-3.5 sm:p-6 shadow-lg dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] space-y-4 sm:space-y-5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="isOpen ? 'translate-y-0 scale-100' : '-translate-y-2 scale-[0.985]'"
        >
          <!-- Composer Card Header -->
          <div class="flex items-start sm:items-center justify-between gap-2.5 border-b border-border/70 pb-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary shadow-2xs">
                <LucideIcon :name="isEditMode ? 'pencil' : 'receipt-indian-rupee'" class="w-5 h-5" />
              </div>
              <div class="min-w-0">
                <h3 class="text-base sm:text-lg font-bold text-foreground leading-tight truncate">
                  {{ isEditMode ? 'Edit Shared Expense' : 'New Shared Expense' }}
                </h3>
                <p class="text-[11px] sm:text-xs text-muted-foreground truncate">
                  {{
                    isEditMode
                      ? 'Update bill amount, payers, or split shares.'
                      : 'Enter amount, pick a quick title, and log in seconds.'
                  }}
                </p>
              </div>
            </div>

            <!-- Tactile Rounded Close Button -->
            <button
              type="button"
              title="Close expense form"
              aria-label="Close expense form"
              :tabindex="isOpen ? 0 : -1"
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-secondary/60 text-muted-foreground hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive active:scale-95 transition-all cursor-pointer"
              @click="handleCancel"
            >
              <LucideIcon name="x" class="w-4 h-4" />
            </button>
          </div>

          <form class="space-y-4 w-full max-w-full" @submit.prevent="handleSaveExpense">
            <!-- 1. Compact Category Strip -->
            <div class="space-y-2">
              <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
                <button
                  v-for="cat in categories"
                  :key="cat.value"
                  type="button"
                  :tabindex="isOpen ? 0 : -1"
                  class="min-w-0 flex items-center justify-center gap-1.5 rounded-xl border py-2 px-2 text-xs font-semibold transition-all cursor-pointer select-none overflow-hidden"
                  :class="
                    form.category === cat.value
                      ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                      : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground hover:bg-accent/60'
                  "
                  @click="selectCategory(cat.value)"
                >
                  <LucideIcon :name="cat.icon" class="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span class="truncate">{{ cat.label }}</span>
                </button>
              </div>

              <!-- Travel Mode Sub-Strip (Smooth Height Collapse when Category === 'travel') -->
              <div
                class="grid transition-[grid-template-rows,opacity] duration-250 ease-out"
                :class="
                  form.category === 'travel'
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                "
              >
                <div class="overflow-hidden min-h-0">
                  <div class="pt-0.5">
                    <div class="flex flex-wrap items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/5 p-2.5">
                      <span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                        Travel Mode:
                      </span>
                      <button
                        v-for="mode in travelModePresets"
                        :key="mode.value"
                        type="button"
                        :tabindex="isOpen && form.category === 'travel' ? 0 : -1"
                        class="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition cursor-pointer"
                        :class="
                          form.travelMode === mode.value
                            ? 'border-primary bg-primary/15 text-primary'
                            : 'border-border bg-background/80 text-muted-foreground hover:text-foreground'
                        "
                        @click="selectTravelModeInModal(mode.value, true)"
                      >
                        <LucideIcon :name="mode.icon" class="w-3.5 h-3.5" />
                        <span>{{ mode.label }}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 2. Side-by-Side on Desktop / Stacked on Mobile: [Hero Bill Amount] + [Title & Quick Suggestion Chips] -->
            <div class="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
              <!-- Left (5 cols on Desktop): Hero Bill Amount Box -->
              <div class="min-w-0 md:col-span-5 flex flex-col justify-between rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/[0.08] via-primary/[0.03] to-transparent p-3.5 sm:p-4 overflow-hidden">
                <div class="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                  <label class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Total Bill Amount *
                  </label>
                  <span
                    v-if="totalPaise > 0 && includedMembersCount > 0 && form.splitType === 'equal'"
                    class="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary max-w-full truncate"
                  >
                    <LucideIcon name="users" class="w-3 h-3 shrink-0" />
                    <span class="truncate">{{ formatRupeesFromPaise(perPersonEqualPaise) }} / each</span>
                  </span>
                </div>

                <div class="relative flex items-center py-0.5 min-w-0">
                  <span class="text-2xl sm:text-3xl font-black text-primary select-none mr-2 shrink-0">
                    ₹
                  </span>
                  <input
                    ref="amountInputRef"
                    v-model.number="form.amountRupees"
                    type="number"
                    inputmode="decimal"
                    step="0.01"
                    min="1"
                    placeholder="0"
                    :tabindex="isOpen ? 0 : -1"
                    required
                    class="min-w-0 w-full bg-transparent text-2xl sm:text-3xl font-black tracking-tight text-foreground placeholder:text-muted-foreground/35 focus:outline-none"
                  />
                </div>
              </div>

              <!-- Right (7 cols on Desktop): Expense Title + 1-Tap Quick Suggestion Chips -->
              <div class="min-w-0 md:col-span-7 flex flex-col justify-between rounded-2xl border border-border bg-secondary/20 p-3.5 sm:p-4 space-y-2.5 overflow-hidden">
                <div class="space-y-1.5 min-w-0">
                  <label class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    What was this expense for? *
                  </label>
                  <Input
                    v-model="form.title"
                    placeholder="e.g. Dinner at Truffles, Local Cab"
                    icon="tag"
                    class="w-full font-medium bg-background"
                    required
                  />
                </div>

                <!-- 1-Tap Quick Title Chips for Current Category -->
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mr-0.5">
                    1-Tap Title:
                  </span>
                  <button
                    v-for="chip in activeQuickSuggestions"
                    :key="chip"
                    type="button"
                    :tabindex="isOpen ? 0 : -1"
                    class="rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all cursor-pointer max-w-full truncate"
                    :class="
                      form.title === chip
                        ? 'border-primary bg-primary/15 text-primary font-bold shadow-2xs'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-primary/40'
                    "
                    @click="form.title = chip"
                  >
                    {{ chip }}
                  </button>
                </div>
              </div>
            </div>

            <!-- 3. Smart Express Summary Bar: [Paid By] & [Split Method] (Strictly Responsive, No Horizontal Overflow) -->
            <div class="space-y-2.5 w-full max-w-full">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 w-full">
                <!-- Card A: Who Paid Trigger -->
                <button
                  type="button"
                  :tabindex="isOpen ? 0 : -1"
                  class="min-w-0 w-full overflow-hidden flex items-center justify-between gap-2.5 rounded-2xl border p-3 sm:p-3.5 text-left transition-all cursor-pointer"
                  :class="[
                    activeExpandPanel === 'payer'
                      ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/30'
                      : 'border-border bg-secondary/20 hover:border-primary/40 hover:bg-accent/40',
                    isMultiPayer && totalPaise > 0 && multiPayerSumPaise !== totalPaise
                      ? 'border-amber-500/60 bg-amber-500/5'
                      : '',
                  ]"
                  @click="activeExpandPanel = activeExpandPanel === 'payer' ? null : 'payer'"
                >
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div class="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                      <LucideIcon name="wallet" class="w-4 h-4" />
                    </div>
                    <div class="min-w-0 flex-1">
                      <div class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
                        Paid By
                      </div>
                      <div class="text-xs sm:text-sm font-bold text-foreground truncate">
                        {{ payerSummaryTitle }}
                      </div>
                      <div
                        class="text-[11px] sm:text-xs truncate"
                        :class="
                          isMultiPayer && totalPaise > 0 && multiPayerSumPaise !== totalPaise
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : 'text-muted-foreground'
                        "
                      >
                        {{ payerSummarySubtitle }}
                      </div>
                    </div>
                  </div>

                  <span class="inline-flex items-center gap-0.5 rounded-lg bg-primary/10 px-2 py-1 text-[11px] font-bold text-primary shrink-0">
                    <span>{{ activeExpandPanel === 'payer' ? 'Done' : 'Change' }}</span>
                    <LucideIcon
                      :name="activeExpandPanel === 'payer' ? 'chevron-up' : 'chevron-down'"
                      class="w-3.5 h-3.5 shrink-0"
                    />
                  </span>
                </button>

                <!-- Card B: Split Method Trigger -->
                <button
                  type="button"
                  :tabindex="isOpen ? 0 : -1"
                  class="min-w-0 w-full overflow-hidden flex items-center justify-between gap-2.5 rounded-2xl border p-3 sm:p-3.5 text-left transition-all cursor-pointer"
                  :class="[
                    activeExpandPanel === 'split'
                      ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/30'
                      : 'border-border bg-secondary/20 hover:border-primary/40 hover:bg-accent/40',
                    form.splitType === 'exact' && totalPaise > 0 && exactSplitSumPaise !== totalPaise
                      ? 'border-destructive/60 bg-destructive/5'
                      : '',
                  ]"
                  @click="activeExpandPanel = activeExpandPanel === 'split' ? null : 'split'"
                >
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div class="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                      <LucideIcon name="split" class="w-4 h-4" />
                    </div>
                    <div class="min-w-0 flex-1">
                      <div class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
                        Split Method
                      </div>
                      <div class="text-xs sm:text-sm font-bold text-foreground truncate">
                        {{ splitSummaryTitle }}
                      </div>
                      <div
                        class="text-[11px] sm:text-xs truncate"
                        :class="
                          form.splitType === 'exact' && totalPaise > 0 && exactSplitSumPaise !== totalPaise
                            ? 'text-destructive font-semibold'
                            : 'text-primary font-semibold'
                        "
                      >
                        {{ splitSummarySubtitle }}
                      </div>
                    </div>
                  </div>

                  <span class="inline-flex items-center gap-0.5 rounded-lg bg-primary/10 px-2 py-1 text-[11px] font-bold text-primary shrink-0">
                    <span>{{ activeExpandPanel === 'split' ? 'Done' : 'Customize' }}</span>
                    <LucideIcon
                      :name="activeExpandPanel === 'split' ? 'chevron-up' : 'chevron-down'"
                      class="w-3.5 h-3.5 shrink-0"
                    />
                  </span>
                </button>
              </div>

              <!-- EXPANDABLE PANEL A: WHO PAID? (Smooth Height Collapse) -->
              <div
                class="grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
                :class="
                  activeExpandPanel === 'payer'
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                "
              >
                <div class="overflow-hidden min-h-0">
                  <div class="pt-1">
                    <div class="w-full max-w-full overflow-hidden rounded-2xl border border-primary/30 bg-secondary/20 p-3 sm:p-4 space-y-3">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="text-xs font-bold text-foreground">
                          Select who paid the bill:
                        </span>

                        <!-- Single vs Multi-Payer Segmented Switch -->
                        <div class="inline-flex rounded-xl bg-secondary p-1 text-xs font-semibold">
                          <button
                            type="button"
                            class="rounded-lg px-2.5 py-1 transition cursor-pointer"
                            :class="
                              !isMultiPayer
                                ? 'bg-background text-foreground shadow-2xs font-bold'
                                : 'text-muted-foreground hover:text-foreground'
                            "
                            @click="isMultiPayer = false"
                          >
                            Single Payer
                          </button>
                          <button
                            type="button"
                            class="rounded-lg px-2.5 py-1 transition cursor-pointer"
                            :class="
                              isMultiPayer
                                ? 'bg-background text-foreground shadow-2xs font-bold'
                                : 'text-muted-foreground hover:text-foreground'
                            "
                            @click="isMultiPayer = true"
                          >
                            Multiple Payers
                          </button>
                        </div>
                      </div>

                      <!-- Single Payer Avatar Chips Grid -->
                      <div v-if="!isMultiPayer" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        <button
                          v-for="m in outingStore.joinedMembers"
                          :key="m.id"
                          type="button"
                          class="min-w-0 w-full overflow-hidden flex items-center gap-2.5 rounded-xl border p-2.5 text-left text-xs transition-all cursor-pointer"
                          :class="
                            form.singlePayerId === m.id
                              ? 'border-primary bg-primary/12 text-foreground font-bold shadow-2xs'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-primary/35'
                          "
                          @click="
                            form.singlePayerId = m.id;
                            activeExpandPanel = null;
                          "
                        >
                          <div
                            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold"
                            :class="
                              form.singlePayerId === m.id
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-secondary text-foreground'
                            "
                          >
                            {{ getInitials(m.displayName) }}
                          </div>
                          <div class="min-w-0 flex-1 truncate">
                            {{ m.displayName }}
                            <span v-if="m.id === outingStore.myMember?.id" class="text-primary">(You)</span>
                          </div>
                          <LucideIcon
                            v-if="form.singlePayerId === m.id"
                            name="check-circle-2"
                            class="w-4 h-4 text-primary shrink-0"
                          />
                        </button>
                      </div>

                      <!-- Multi-Payer Contribution List -->
                      <div v-else class="space-y-2">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div
                            v-for="m in outingStore.joinedMembers"
                            :key="m.id"
                            class="min-w-0 w-full overflow-hidden flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-2.5 py-2 text-xs"
                          >
                            <div class="flex items-center gap-2 min-w-0 flex-1">
                              <div class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-bold">
                                {{ getInitials(m.displayName) }}
                              </div>
                              <span class="font-semibold truncate">
                                {{ m.displayName }}
                                <span v-if="m.id === outingStore.myMember?.id" class="text-primary">(You)</span>
                              </span>
                            </div>

                            <div class="flex items-center gap-1.5 shrink-0">
                              <button
                                v-if="totalPaise > 0 && multiPayerRemainingPaise > 0"
                                type="button"
                                class="rounded-md bg-primary/10 px-1.5 py-1 text-[10px] font-bold text-primary hover:bg-primary/20 cursor-pointer"
                                title="Fill remaining amount"
                                @click="fillRemainingPayerAmount(m.id)"
                              >
                                +Rest
                              </button>
                              <Input
                                v-model.number="multiPayerAmounts[m.id]"
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="₹0"
                                size="xs"
                                class="w-20 sm:w-24 text-right font-semibold"
                              />
                            </div>
                          </div>
                        </div>

                        <div class="flex items-center justify-between pt-2 border-t border-border text-xs">
                          <span class="text-muted-foreground">Total Paid Entered:</span>
                          <span
                            class="font-bold"
                            :class="
                              multiPayerSumPaise === totalPaise ? 'text-emerald-500' : 'text-amber-500'
                            "
                          >
                            {{ formatRupeesFromPaise(multiPayerSumPaise) }} /
                            {{ formatRupeesFromPaise(totalPaise) }}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- EXPANDABLE PANEL B: HOW TO SPLIT? (Smooth Height Collapse) -->
              <div
                class="grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
                :class="
                  activeExpandPanel === 'split'
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                "
              >
                <div class="overflow-hidden min-h-0">
                  <div class="pt-1">
                    <div class="w-full max-w-full overflow-hidden rounded-2xl border border-primary/30 bg-secondary/20 p-3 sm:p-4 space-y-3">
                      <!-- Split Mode Switcher -->
                      <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-secondary p-1 text-xs font-semibold">
                        <button
                          v-for="mode in splitTypeOptions"
                          :key="mode.value"
                          type="button"
                          class="min-w-0 rounded-lg py-1.5 px-2 transition cursor-pointer truncate"
                          :class="
                            form.splitType === mode.value
                              ? 'bg-background shadow-2xs text-primary font-bold'
                              : 'text-muted-foreground hover:text-foreground'
                          "
                          @click="form.splitType = mode.value"
                        >
                          {{ mode.label }}
                        </button>
                      </div>

                      <!-- Helper Bar: Active mode description + Quick Select All / Going -->
                      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span class="text-muted-foreground">
                          {{ splitTypeOptions.find((o) => o.value === form.splitType)?.desc }}
                        </span>
                        <div class="flex items-center gap-2 font-semibold">
                          <button
                            type="button"
                            class="text-primary hover:underline cursor-pointer"
                            @click="selectAllParticipants(false)"
                          >
                            Select All
                          </button>
                          <span class="text-muted-foreground">•</span>
                          <button
                            type="button"
                            class="text-primary hover:underline cursor-pointer"
                            @click="selectAllParticipants(true)"
                          >
                            Only 'Going'
                          </button>
                        </div>
                      </div>

                      <!-- MODE 1: Equal Split — Tappable Member Avatar Cards -->
                      <div
                        v-if="form.splitType === 'equal'"
                        class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2"
                      >
                        <button
                          v-for="draft in memberSplitDrafts"
                          :key="draft.memberId"
                          type="button"
                          class="min-w-0 w-full overflow-hidden flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all cursor-pointer select-none"
                          :class="
                            draft.included
                              ? 'border-primary/50 bg-primary/10 text-foreground shadow-2xs'
                              : 'border-border bg-background/50 text-muted-foreground opacity-65 hover:opacity-100'
                          "
                          @click="draft.included = !draft.included"
                        >
                          <div class="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold transition-colors"
                              :class="
                                draft.included
                                  ? 'bg-primary text-primary-foreground'
                                  : 'bg-secondary text-muted-foreground'
                              "
                            >
                              <LucideIcon v-if="draft.included" name="check" class="w-3.5 h-3.5" />
                              <span v-else>{{ getInitials(draft.displayName) }}</span>
                            </div>
                            <div class="min-w-0 flex-1">
                              <div class="text-xs font-bold truncate" :class="!draft.included && 'line-through'">
                                {{ draft.displayName }}
                              </div>
                              <div class="text-[11px] font-semibold truncate" :class="draft.included ? 'text-primary' : 'text-muted-foreground'">
                                {{
                                  draft.included
                                    ? formatRupeesFromPaise(splitPreviewMap.get(draft.memberId) || 0)
                                    : 'Excluded'
                                }}
                              </div>
                            </div>
                          </div>
                        </button>
                      </div>

                      <!-- MODES 2-4: Exact / Percentage / Shares Rows -->
                      <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div
                          v-for="draft in memberSplitDrafts"
                          :key="draft.memberId"
                          class="min-w-0 w-full overflow-hidden flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors"
                          :class="
                            draft.included
                              ? 'border-border bg-background'
                              : 'border-border/40 bg-background/30 opacity-60'
                          "
                        >
                          <!-- Toggle Member Inclusion -->
                          <button
                            type="button"
                            class="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            @click="draft.included = !draft.included"
                          >
                            <div
                              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                              :class="
                                draft.included
                                  ? 'bg-primary text-primary-foreground'
                                  : 'bg-secondary text-muted-foreground'
                              "
                            >
                              <LucideIcon v-if="draft.included" name="check" class="w-3 h-3" />
                              <span v-else>{{ getInitials(draft.displayName) }}</span>
                            </div>
                            <span class="truncate font-semibold" :class="!draft.included && 'line-through text-muted-foreground'">
                              {{ draft.displayName }}
                            </span>
                          </button>

                          <!-- Custom Input Controls -->
                          <div v-if="draft.included" class="flex items-center gap-1.5 shrink-0">
                            <Input
                              v-if="form.splitType === 'exact'"
                              v-model.number="draft.exactRupees"
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="₹0"
                              size="xs"
                              class="w-20 text-right font-semibold"
                            />

                            <Input
                              v-else-if="form.splitType === 'percentage'"
                              v-model.number="draft.percentage"
                              type="number"
                              step="1"
                              min="0"
                              max="100"
                              placeholder="%"
                              size="xs"
                              class="w-16 text-right font-semibold"
                            />

                            <!-- Shares Stepper (- / 1x / +) -->
                            <div
                              v-else-if="form.splitType === 'shares'"
                              class="inline-flex items-center rounded-lg border border-border bg-secondary/50 p-0.5"
                            >
                              <button
                                type="button"
                                class="px-1.5 py-0.5 text-xs font-bold hover:text-primary cursor-pointer"
                                @click="adjustMemberShares(draft, -0.5)"
                              >
                                -
                              </button>
                              <span class="px-1 text-xs font-bold min-w-8 text-center">
                                {{ draft.shares }}x
                              </span>
                              <button
                                type="button"
                                class="px-1.5 py-0.5 text-xs font-bold hover:text-primary cursor-pointer"
                                @click="adjustMemberShares(draft, 0.5)"
                              >
                                +
                              </button>
                            </div>

                            <!-- Computed Rupee Share Preview -->
                            <span class="font-mono font-bold text-right text-[11px] sm:text-xs text-foreground">
                              {{
                                formatRupeesFromPaise(
                                  splitPreviewMap.get(draft.memberId) || 0,
                                )
                              }}
                            </span>
                          </div>
                        </div>
                      </div>

                      <!-- Validation Footer for Exact / Percentage -->
                      <div
                        v-if="form.splitType === 'exact'"
                        class="flex justify-between pt-2 border-t border-border text-xs"
                      >
                        <span class="text-muted-foreground">Split Total:</span>
                        <span
                          class="font-bold"
                          :class="
                            exactSplitSumPaise === totalPaise ? 'text-emerald-500' : 'text-destructive'
                          "
                        >
                          {{ formatRupeesFromPaise(exactSplitSumPaise) }} /
                          {{ formatRupeesFromPaise(totalPaise) }}
                        </span>
                      </div>

                      <div
                        v-else-if="form.splitType === 'percentage'"
                        class="flex justify-between pt-2 border-t border-border text-xs"
                      >
                        <span class="text-muted-foreground">Total Percentage:</span>
                        <span
                          class="font-bold"
                          :class="
                            Math.round(percentageSum) === 100 ? 'text-emerald-500' : 'text-destructive'
                          "
                        >
                          {{ percentageSum }}% / 100%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 4. Smooth Height-Collapse Date & Optional Note Fields -->
            <div
              class="grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
              :class="
                showDateAndNotes
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              "
            >
              <div class="overflow-hidden min-h-0">
                <div class="pt-0.5">
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-border bg-secondary/20 p-3.5">
                    <div class="space-y-1">
                      <Label class="text-xs">Expense Date</Label>
                      <Input v-model="form.expenseDate" type="date" size="sm" class="w-full bg-background" />
                    </div>
                    <div class="space-y-1">
                      <Label class="text-xs">Note (Optional)</Label>
                      <Input
                        v-model="form.notes"
                        placeholder="e.g. Includes tip & parking"
                        size="sm"
                        class="w-full bg-background"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 5. Bottom Action Bar: [Date/Note Chip] + Balanced [Discard / Save Expense] Controls -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t border-border/60">
              <button
                type="button"
                :tabindex="isOpen ? 0 : -1"
                class="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer self-start max-w-full overflow-hidden"
                :class="
                  showDateAndNotes
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground'
                "
                @click="showDateAndNotes = !showDateAndNotes"
              >
                <LucideIcon name="calendar" class="w-3.5 h-3.5 text-primary shrink-0" />
                <span class="shrink-0">{{ formattedExpenseDateChip }}</span>
                <span class="text-muted-foreground shrink-0">•</span>
                <LucideIcon name="sticky-note" class="w-3.5 h-3.5 text-primary shrink-0" />
                <span class="truncate">
                  {{ form.notes ? form.notes : '+ Add Date / Note' }}
                </span>
              </button>

              <div class="grid grid-cols-3 sm:flex items-center justify-end gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  :disabled="isSaving"
                  :tabindex="isOpen ? 0 : -1"
                  class="col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary/50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-muted-foreground hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                  @click="handleCancel"
                >
                  <LucideIcon name="x" class="w-4 h-4 shrink-0" />
                  <span>{{ isEditMode ? 'Cancel' : 'Discard' }}</span>
                </button>

                <Button
                  type="submit"
                  variant="default"
                  size="md"
                  icon="check"
                  class="col-span-2 font-bold shadow-sm"
                  :loading="isSaving"
                >
                  {{
                    totalPaise > 0
                      ? `${isEditMode ? 'Update Expense' : 'Save Expense'} • ${formatRupeesFromPaise(totalPaise)}`
                      : isEditMode
                        ? 'Update Expense'
                        : 'Save Expense'
                  }}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
</template>
