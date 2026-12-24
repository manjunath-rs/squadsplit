<script setup lang="ts">
const authStore = useAuthStore()
const outingStore = useOutingStore()
const route = useRoute()
const router = useRouter()
const toast = useToast()

const isCreating = ref(false)
const quickCreatorName = ref('')
const newFriendInput = ref('')
const friendSearchQuery = ref('')

// Optional Custom Title Override state
const isCustomTitle = ref(false)
const customTitleInput = ref('')
const customTitleInputWrapper = ref<HTMLElement | null>(null)

// Conditional "Add New Place" input visibility (hidden by default when user has recent places)
const isAddingNewPlace = ref(false)
const newPlaceInputWrapper = ref<HTMLElement | null>(null)

// Conditional custom date picker visibility for Dinner & Cafe
const isCustomDinnerDate = ref(false)
const customDinnerDateWrapper = ref<HTMLElement | null>(null)

// Conditional custom time picker visibility for Dinner & Cafe
const isCustomDinnerTime = ref(false)
const customDinnerTimeWrapper = ref<HTMLElement | null>(null)

// Conditional "Add Friends by Name" input visibility (hidden by default when frequent friends exist)
const isAddingNewFriend = ref(false)
const newFriendInputWrapper = ref<HTMLElement | null>(null)
const squadSectionRef = ref<HTMLElement | null>(null)
const isNoFriendsPromptOpen = ref(false)
const hasConfirmedSoloStart = ref(false)

// Optional Initial Travel Expense for Trip & Vacation
const initialTravelAmountRupees = ref<string>('')
const customTravelExpenseTitle = ref<string>('')

function formatDateInput(date: Date): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

const DEFAULT_DINNER_TIME = '19:00'

type OutingCategory = 'restaurant' | 'trip' | 'party' | 'outing'

const form = reactive({
  category: 'restaurant' as OutingCategory,
  travelMode: 'car' as 'car' | 'bus' | 'train' | 'flight' | 'bike',
  location: '',
  eventDate: formatDateInput(new Date()),
  eventTime: DEFAULT_DINNER_TIME,
  endDate: '',
  currency: 'INR' as const,
  initialMembers: [] as string[],
})

const travelModes = [
  {
    value: 'car',
    label: 'Car / Cab',
    icon: 'car',
    defaultBillLabel: 'Car Fuel & Toll',
    placeholder: 'e.g. Fuel, Fastag toll, or rental cab',
  },
  {
    value: 'bus',
    label: 'Bus',
    icon: 'bus',
    defaultBillLabel: 'Bus Tickets',
    placeholder: 'e.g. Volvo / Sleeper bus tickets',
  },
  {
    value: 'train',
    label: 'Train',
    icon: 'train-front',
    defaultBillLabel: 'Train Tickets',
    placeholder: 'e.g. IRCTC train booking',
  },
  {
    value: 'flight',
    label: 'Flight',
    icon: 'plane',
    defaultBillLabel: 'Flight Tickets',
    placeholder: 'e.g. Flight booking & airport cab',
  },
  {
    value: 'bike',
    label: 'Bike',
    icon: 'bike',
    defaultBillLabel: 'Bike Fuel & Rental',
    placeholder: 'e.g. Petrol or bike rental',
  },
] as const

const activeTravelModeMeta = computed(
  () => travelModes.find((m) => m.value === form.travelMode) ?? travelModes[0],
)

const defaultTravelExpenseTitle = computed(() => {
  const base = activeTravelModeMeta.value.defaultBillLabel
  const dest = form.location.trim()
  return dest ? `${base} (${dest})` : base
})

const effectiveTravelExpenseTitle = computed(() => {
  return customTravelExpenseTitle.value.trim() || defaultTravelExpenseTitle.value
})

const initialTravelExpensePaise = computed(() => {
  if (form.category !== 'trip') return null
  const num = Number(initialTravelAmountRupees.value)
  if (!Number.isFinite(num) || num <= 0) return null
  return Math.round(num * 100)
})

const perPersonTravelExpenseFormatted = computed(() => {
  if (!initialTravelExpensePaise.value) return null
  const perPerson = Math.round(initialTravelExpensePaise.value / Math.max(1, totalSquadCount.value))
  return formatMoney(perPerson, form.currency)
})

const showCustomDinnerTimeInput = computed(
  () =>
    isCustomDinnerTime.value ||
    (Boolean(form.eventTime) && form.eventTime !== DEFAULT_DINNER_TIME),
)

async function openCustomDinnerTimeInput() {
  isCustomDinnerTime.value = true
  await nextTick()
  customDinnerTimeWrapper.value?.querySelector('input')?.focus()
}

function resetDinnerTimeToDefault() {
  form.eventTime = DEFAULT_DINNER_TIME
  isCustomDinnerTime.value = false
}

function clearDinnerDate() {
  form.eventDate = ''
  isCustomDinnerDate.value = false
}

const upcomingDinnerDays = computed(() => {
  const now = new Date()
  return Array.from({ length: 7 }, (_, offset) => {
    const d = new Date(now)
    d.setDate(now.getDate() + offset)
    const value = formatDateInput(d)
    const dayNum = d.getDate()
    const monthShort = d.toLocaleDateString('en-IN', { month: 'short' })
    const weekdayShort = d.toLocaleDateString('en-IN', { weekday: 'short' })
    return {
      value,
      topLabel: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : weekdayShort,
      subLabel: `${dayNum} ${monthShort}`,
    }
  })
})

const isEventDateInUpcomingDays = computed(() =>
  upcomingDinnerDays.value.some((d) => d.value === form.eventDate),
)

const showCustomDinnerDateInput = computed(
  () =>
    isCustomDinnerDate.value ||
    (Boolean(form.eventDate) && !isEventDateInUpcomingDays.value),
)

function selectUpcomingDinnerDay(dateValue: string) {
  if (!isCustomDinnerDate.value && form.eventDate === dateValue) {
    form.eventDate = ''
  } else {
    form.eventDate = dateValue
  }
  isCustomDinnerDate.value = false
}

async function openCustomDinnerDateInput() {
  isCustomDinnerDate.value = true
  await nextTick()
  customDinnerDateWrapper.value?.querySelector('input')?.focus()
}

function closeCustomDinnerDateInput() {
  if (!isEventDateInUpcomingDays.value) {
    form.eventDate = ''
  }
  isCustomDinnerDate.value = false
}

// Keep To Date >= From Date automatically
watch(
  () => form.eventDate,
  (newFrom) => {
    if (newFrom && form.endDate && form.endDate < newFrom) {
      form.endDate = newFrom
    }
  },
)

// Adjust defaults when switching between single-day outings and multi-day trips
watch(
  () => form.category,
  (newCat, oldCat) => {
    if (newCat !== 'trip') {
      form.endDate = ''
    } else if (form.eventDate && !form.endDate) {
      const start = new Date(`${form.eventDate}T00:00:00`)
      if (!Number.isNaN(start.getTime())) {
        const nextDay = new Date(start)
        nextDay.setDate(start.getDate() + 1)
        form.endDate = formatDateInput(nextDay)
      }
    }

    if (oldCat && oldCat !== newCat) {
      const prevRecent = outingStore.recentPlacesByCategory[oldCat] ?? []
      const nextRecent = outingStore.recentPlacesByCategory[newCat] ?? []
      if (prevRecent.some((p) => matchesPlace(p, form.location))) {
        form.location = ''
        isAddingNewPlace.value = false
      } else if (form.location.trim()) {
        isAddingNewPlace.value = !nextRecent.some((p) => matchesPlace(p, form.location))
      } else {
        isAddingNewPlace.value = false
      }
    }
  },
)

onMounted(async () => {
  if (
    route.query.type === 'trip' ||
    route.query.type === 'restaurant' ||
    route.query.type === 'party' ||
    route.query.type === 'outing'
  ) {
    form.category = route.query.type
  }
  if (typeof route.query.place === 'string' && route.query.place.trim()) {
    form.location = route.query.place.trim()
  }

  const singleFriend = typeof route.query.friend === 'string' ? route.query.friend.trim() : ''
  const multiFriends = typeof route.query.friends === 'string' ? route.query.friends : ''

  const incoming = [
    ...(singleFriend ? [singleFriend] : []),
    ...multiFriends
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  ]

  for (const name of incoming) {
    if (!form.initialMembers.includes(name)) {
      form.initialMembers.push(name)
    }
  }

  if (authStore.loggedIn) {
    await outingStore.fetchMyOutings()
  }

  if (
    form.location.trim() &&
    !recentPlaceSuggestions.value.some((p) => matchesPlace(p, form.location))
  ) {
    isAddingNewPlace.value = true
  }
})

watch(
  () => authStore.loggedIn,
  async (logged) => {
    if (logged) {
      await outingStore.fetchMyOutings()
      if (
        form.location.trim() &&
        !recentPlaceSuggestions.value.some((p) => matchesPlace(p, form.location))
      ) {
        isAddingNewPlace.value = true
      }
    }
  },
)

const categories = [
  {
    value: 'restaurant' as const,
    label: 'Dinner & Cafe',
    subtitle: 'Restaurants, bars & coffee runs',
    icon: 'utensils',
    placeLabel: 'Restaurant / Cafe Name',
    placePlaceholder: 'e.g. Truffles, Toit, Third Wave Coffee',
    addNewPlaceLabel: 'Add new restaurant',
    dateSectionLabel: 'Dinner / Cafe Date & Time',
  },
  {
    value: 'trip' as const,
    label: 'Trip & Vacation',
    subtitle: 'Road trips, stays & getaways',
    icon: 'compass',
    placeLabel: 'Destination / Place Name',
    placePlaceholder: 'e.g. Goa, Coorg, Pondicherry, Manali',
    addNewPlaceLabel: 'Add new destination',
    dateSectionLabel: 'Trip Dates (From & To)',
  },
  {
    value: 'party' as const,
    label: 'Party & Celebrations',
    subtitle: 'Birthdays, house parties & nights out',
    icon: 'party-popper',
    placeLabel: 'Venue / Party Location',
    placePlaceholder: 'e.g. Koramangala Rooftop, Home, Club',
    addNewPlaceLabel: 'Add new venue',
    dateSectionLabel: 'Party Date & Time',
  },
  {
    value: 'outing' as const,
    label: 'General Outing',
    subtitle: 'Movies, sports, concerts & casual hangouts',
    icon: 'map-pin',
    placeLabel: 'Event / Activity Location',
    placePlaceholder: 'e.g. PVR Orion, Bowling Alley, Stadium',
    addNewPlaceLabel: 'Add new location',
    dateSectionLabel: 'Outing Date & Time',
  },
] as const

const quickTemplates = [
  {
    id: 'friday-dinner',
    label: 'Friday Dinner',
    icon: 'utensils',
    category: 'restaurant' as const,
    location: 'Truffles',
    datePreset: 'friday' as const,
    eventTime: '20:30',
  },
  {
    id: 'weekend-trip',
    label: 'Weekend Road Trip',
    icon: 'compass',
    category: 'trip' as const,
    location: 'Coorg',
    datePreset: 'weekend' as const,
    eventTime: '',
  },
  {
    id: 'house-party',
    label: 'Saturday House Party',
    icon: 'party-popper',
    category: 'party' as const,
    location: 'Indiranagar',
    datePreset: 'saturday' as const,
    eventTime: '20:00',
  },
  {
    id: 'movie-hangout',
    label: 'Movie & Hangout',
    icon: 'map-pin',
    category: 'outing' as const,
    location: 'PVR Orion',
    datePreset: 'sunday' as const,
    eventTime: '17:30',
  },
]

const activeCategoryMeta = computed(
  () => categories.find((c) => c.value === form.category) ?? categories[0],
)

const recentPlaceSuggestions = computed(
  () => outingStore.recentPlacesByCategory[form.category] ?? [],
)

const hasRecentPlaces = computed(() => recentPlaceSuggestions.value.length > 0)
const showPlaceInput = computed(() => !hasRecentPlaces.value || isAddingNewPlace.value)

function matchesPlace(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

function isRecentPlaceSelected(place: string): boolean {
  return !isAddingNewPlace.value && matchesPlace(form.location, place)
}

function selectRecentPlace(place: string) {
  if (isRecentPlaceSelected(place)) {
    form.location = ''
  } else {
    form.location = place
  }
  isAddingNewPlace.value = false
}

async function openNewPlaceInput() {
  if (recentPlaceSuggestions.value.some((p) => matchesPlace(p, form.location))) {
    form.location = ''
  }
  isAddingNewPlace.value = true
  await nextTick()
  newPlaceInputWrapper.value?.querySelector('input')?.focus()
}

function cancelNewPlaceInput() {
  form.location = ''
  isAddingNewPlace.value = false
}

const organizerDisplayName = computed(() => {
  if (authStore.loggedIn && authStore.user?.name) {
    return authStore.user.name
  }
  return quickCreatorName.value.trim() || 'You (Organizer)'
})

const totalSquadCount = computed(() => 1 + form.initialMembers.length)

const hasFrequentFriends = computed(() => outingStore.frequentFriends.length > 0)
const showAddFriendInput = computed(() => !hasFrequentFriends.value || isAddingNewFriend.value)

async function openNewFriendInput() {
  isAddingNewFriend.value = true
  await nextTick()
  newFriendInputWrapper.value?.querySelector('input')?.focus()
}

function closeNewFriendInput() {
  newFriendInput.value = ''
  isAddingNewFriend.value = false
}

const filteredFrequentFriends = computed(() => {
  const q = friendSearchQuery.value.trim().toLowerCase()
  if (!q) return outingStore.frequentFriends
  return outingStore.frequentFriends.filter((f) =>
    f.displayName.toLowerCase().includes(q),
  )
})

// Derive meal label from time of day for Option A title generation
const mealTypeLabel = computed(() => {
  if (!form.eventTime || !form.eventTime.includes(':')) return 'Dinner'
  const [hStr, mStr] = form.eventTime.split(':')
  const totalMinutes = Number(hStr) * 60 + Number(mStr || 0)
  if (totalMinutes < 12 * 60) return 'Brunch'
  if (totalMinutes < 16 * 60) return 'Lunch'
  if (totalMinutes < 18 * 60 + 30) return 'Cafe'
  return 'Dinner'
})

// Format short date & month (e.g. "24 Nov" or "28–30 Nov")
const shortDateMonthLabel = computed(() => {
  if (!form.eventDate) return ''
  const start = new Date(`${form.eventDate}T00:00:00`)
  if (Number.isNaN(start.getTime())) return ''

  const startDay = start.getDate()
  const startMonth = start.toLocaleDateString('en-IN', { month: 'short' })

  if (form.category !== 'trip' || !form.endDate || form.endDate === form.eventDate) {
    return `${startDay} ${startMonth}`
  }

  const end = new Date(`${form.endDate}T00:00:00`)
  if (Number.isNaN(end.getTime())) return `${startDay} ${startMonth}`

  const endDay = end.getDate()
  const endMonth = end.toLocaleDateString('en-IN', { month: 'short' })

  if (startMonth === endMonth) {
    return `${startDay}–${endDay} ${startMonth}`
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth}`
})

// Auto-Generated Outing Title:
// e.g. "Dinner at Truffles • 24 Nov", "Goa Trip • 28–30 Nov", "Party at Indiranagar • 26 Dec"
const autoGeneratedTitle = computed(() => {
  const place = form.location.trim()
  const datePart = shortDateMonthLabel.value
  const weekday =
    form.eventDate && !Number.isNaN(new Date(`${form.eventDate}T00:00:00`).getTime())
      ? new Date(`${form.eventDate}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long' })
      : 'Group'

  if (form.category === 'restaurant') {
    const meal = mealTypeLabel.value
    if (place && datePart) return `${meal} at ${place} • ${datePart}`
    if (place) return `${meal} at ${place}`
    if (datePart) return `${weekday} ${meal} • ${datePart}`
    return `Group ${meal} Outing`
  }

  if (form.category === 'party') {
    if (place && datePart) return `Party at ${place} • ${datePart}`
    if (place) return `Party at ${place}`
    if (datePart) return `${weekday} Party • ${datePart}`
    return 'Squad Party'
  }

  if (form.category === 'outing') {
    if (place && datePart) return `Outing at ${place} • ${datePart}`
    if (place) return `Outing at ${place}`
    if (datePart) return `${weekday} Outing • ${datePart}`
    return 'Group Outing'
  }

  // Trip & Vacation
  if (place && datePart) return `${place} Trip • ${datePart}`
  if (place) return `${place} Trip`
  if (datePart) return `Weekend Trip • ${datePart}`
  return 'Group Vacation Trip'
})

// Effective title used for preview and submission
const effectiveTitle = computed(() => {
  if (isCustomTitle.value && customTitleInput.value.trim().length >= 2) {
    return customTitleInput.value.trim()
  }
  return autoGeneratedTitle.value
})

async function enableCustomTitleEdit() {
  if (!isCustomTitle.value) {
    customTitleInput.value = autoGeneratedTitle.value
    isCustomTitle.value = true
    await nextTick()
    customTitleInputWrapper.value?.querySelector('input')?.focus()
  }
}

function resetToAutoTitle() {
  isCustomTitle.value = false
  customTitleInput.value = ''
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

function applyDatePreset(
  preset: 'today' | 'tomorrow' | 'friday' | 'saturday' | 'sunday' | 'weekend' | 'long_weekend',
) {
  const now = new Date()
  if (preset === 'today') {
    const d = formatDateInput(now)
    form.eventDate = d
    form.endDate = d
  } else if (preset === 'tomorrow') {
    const tom = new Date(now)
    tom.setDate(now.getDate() + 1)
    const d = formatDateInput(tom)
    form.eventDate = d
    form.endDate = d
  } else if (preset === 'friday') {
    const fri = getUpcomingDayDate(5)
    form.eventDate = fri
    form.endDate = fri
  } else if (preset === 'saturday') {
    const sat = getUpcomingDayDate(6)
    form.eventDate = sat
    form.endDate = sat
  } else if (preset === 'sunday') {
    const sun = getUpcomingDayDate(0)
    form.eventDate = sun
    form.endDate = sun
  } else if (preset === 'weekend') {
    const satStr = getUpcomingDayDate(6)
    const satDate = new Date(`${satStr}T00:00:00`)
    const sunDate = new Date(satDate)
    sunDate.setDate(satDate.getDate() + 1)
    form.eventDate = satStr
    form.endDate = formatDateInput(sunDate)
  } else if (preset === 'long_weekend') {
    const friStr = getUpcomingDayDate(5)
    const friDate = new Date(`${friStr}T00:00:00`)
    const sunDate = new Date(friDate)
    sunDate.setDate(friDate.getDate() + 2)
    form.eventDate = friStr
    form.endDate = formatDateInput(sunDate)
  }
}

function clearDates() {
  form.eventDate = ''
  form.eventTime = ''
  form.endDate = ''
  isCustomDinnerDate.value = false
  isCustomDinnerTime.value = false
}

function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return ''
  const [hStr, mStr] = time24.split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time24
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 || 12
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`
}

const tripDurationLabel = computed(() => {
  if (form.category === 'restaurant') {
    return form.eventTime ? `${mealTypeLabel.value} • ${formatTime12h(form.eventTime)}` : null
  }
  if (form.category === 'party' || form.category === 'outing') {
    return form.eventTime ? formatTime12h(form.eventTime) : null
  }
  if (!form.eventDate) return null
  if (!form.endDate || form.endDate === form.eventDate) {
    return '1 Day Trip'
  }
  const start = new Date(`${form.eventDate}T00:00:00`)
  const end = new Date(`${form.endDate}T00:00:00`)
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  if (diffDays <= 0) return '1 Day Trip'
  const totalDays = diffDays + 1
  return `${totalDays} Days • ${diffDays} ${diffDays === 1 ? 'Night' : 'Nights'}`
})

function applyQuickTemplate(tpl: (typeof quickTemplates)[number]) {
  form.category = tpl.category
  form.location = tpl.location
  const matchingRecent = outingStore.recentPlacesByCategory[tpl.category] ?? []
  isAddingNewPlace.value = !matchingRecent.some((p) => matchesPlace(p, tpl.location))
  applyDatePreset(tpl.datePreset)
  isCustomDinnerDate.value = false
  isCustomDinnerTime.value = false
  if (tpl.eventTime) {
    form.eventTime = tpl.eventTime
  }
  resetToAutoTitle()
}

function toggleFrequentFriend(name: string) {
  const idx = form.initialMembers.indexOf(name)
  if (idx !== -1) {
    form.initialMembers.splice(idx, 1)
  } else {
    form.initialMembers.push(name)
  }
}

function selectAllFrequentFriends() {
  for (const friend of outingStore.frequentFriends) {
    if (!form.initialMembers.includes(friend.displayName)) {
      form.initialMembers.push(friend.displayName)
    }
  }
}

function selectStarredFrequentFriends() {
  for (const friend of outingStore.starredFriends) {
    if (!form.initialMembers.includes(friend.displayName)) {
      form.initialMembers.push(friend.displayName)
    }
  }
}

function addInitialFriend() {
  const raw = newFriendInput.value.trim()
  if (!raw) return

  // Support comma-separated list of names (e.g. "Rahul, Priya, Aman")
  const names = raw
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n.length >= 2)

  if (names.length === 0) {
    toast.add({
      title: 'Name too short',
      description: 'Each friend name must be at least 2 characters.',
      variant: 'warning',
    })
    return
  }

  for (const name of names) {
    const exists = form.initialMembers.some(
      (existing) => existing.toLowerCase() === name.toLowerCase(),
    )
    if (!exists) {
      form.initialMembers.push(name)
    }
  }

  newFriendInput.value = ''
}

function removeInitialFriend(idx: number) {
  form.initialMembers.splice(idx, 1)
}

function formatMoney(paise: number | undefined | null, currency = 'INR') {
  const amount = (paise || 0) / 100
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount)
}

const formattedPreviewDate = computed(() => {
  if (!form.eventDate) return 'Date TBD'
  const start = new Date(`${form.eventDate}T00:00:00`)
  if (Number.isNaN(start.getTime())) return form.eventDate

  if (form.category !== 'trip') {
    const dateFull = start.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
    return form.eventTime ? `${dateFull} at ${formatTime12h(form.eventTime)}` : dateFull
  }

  const startStr = start.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

  if (!form.endDate || form.endDate === form.eventDate) {
    return start.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }

  const end = new Date(`${form.endDate}T00:00:00`)
  if (Number.isNaN(end.getTime())) return startStr
  const endStr = end.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return `${startStr} – ${endStr}`
})

async function handleAddFriendFromPrompt() {
  hasConfirmedSoloStart.value = true
  isNoFriendsPromptOpen.value = false
  await nextTick()
  squadSectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  if (!hasFrequentFriends.value) {
    newFriendInputWrapper.value?.querySelector('input')?.focus()
  }
}

async function handleContinueWithoutFriends() {
  hasConfirmedSoloStart.value = true
  isNoFriendsPromptOpen.value = false
  await handleSubmit(true)
}

async function handleSubmit(skipNoFriendsPrompt = false) {
  try {
    const finalTitle = effectiveTitle.value.trim()
    if (!finalTitle || finalTitle.length < 2) {
      toast.add({
        title: 'Outing Title Required',
        description: 'Please enter a valid restaurant/destination or custom title.',
        variant: 'warning',
      })
      return
    }

    if (!authStore.loggedIn) {
      const creatorName = quickCreatorName.value?.trim() || ''
      if (creatorName.length < 2) {
        toast.add({
          title: 'Enter Your Name',
          description: 'Please enter your name so your friends know who organized this outing.',
          variant: 'warning',
        })
        return
      }
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(creatorName)) {
        toast.add({
          title: 'Use Sign In for Email Accounts',
          description: 'Please enter your display name instead of an email, or sign in first.',
          variant: 'warning',
        })
        authStore.openUpgradeModal()
        return
      }
    }

    // If user typed a friend name in the input box and forgot to hit "+ Add", include it automatically
    if (newFriendInput.value.trim().length >= 2) {
      addInitialFriend()
    }

    if (form.category === 'trip' && form.eventDate && form.endDate && form.endDate < form.eventDate) {
      toast.add({
        title: 'Invalid Date Range',
        description: 'To Date cannot be earlier than From Date.',
        variant: 'warning',
      })
      return
    }

    // Ask once if the organizer hasn't added any friends yet
    if (
      !skipNoFriendsPrompt &&
      !hasConfirmedSoloStart.value &&
      form.initialMembers.length === 0
    ) {
      isNoFriendsPromptOpen.value = true
      return
    }

    isCreating.value = true

    if (!authStore.loggedIn) {
      const creatorName = quickCreatorName.value?.trim() || ''
      await authStore.signInAsGuest({ name: creatorName })
    }

    const startTimeStr =
      form.category !== 'trip' && form.eventTime ? `${form.eventTime}:00` : '12:00:00'

    const frequentFriendByName = new Map(
      outingStore.frequentFriends.map((f) => [f.displayName.trim().toLowerCase(), f]),
    )
    const initialMemberDetails = form.initialMembers.map((name) => {
      const matched = frequentFriendByName.get(name.trim().toLowerCase())
      return {
        displayName: name.trim(),
        userId: matched?.userId || null,
        upiId: matched?.upiId || null,
      }
    })

    const created = await outingStore.createOuting({
      title: finalTitle,
      category: form.category,
      travelMode: form.category === 'trip' ? form.travelMode : null,
      location: form.location.trim() || undefined,
      eventDate: form.eventDate ? new Date(`${form.eventDate}T${startTimeStr}`).toISOString() : null,
      endDate:
        form.category === 'trip' && form.endDate
          ? new Date(`${form.endDate}T12:00:00`).toISOString()
          : null,
      currency: 'INR',
      estimatedBudget: null,
      initialTravelExpenseAmount: initialTravelExpensePaise.value,
      initialTravelExpenseTitle: initialTravelExpensePaise.value
        ? effectiveTravelExpenseTitle.value
        : null,
      joinPolicy: 'require_approval',
      createRsvpPoll: false,
      initialMembers: form.initialMembers,
      initialMemberDetails,
    })

    toast.add({
      title: 'Outing Plan Created!',
      description: `"${created.title}" is ready to share with your squad.`,
      variant: 'success',
    })

    await router.push(`/outings/${created.id}?created=1`)
  } catch (err: any) {
    toast.add({
      title: 'Failed to create outing',
      description: err?.data?.statusMessage || err?.message || 'Please check your inputs.',
      variant: 'destructive',
    })
  } finally {
    isCreating.value = false
  }
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
    <!-- Top Header & Quick-Fill Templates Bar -->
    <div class="flex flex-col gap-4 pb-5 border-b border-border">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <Button
          to="/"
          variant="ghost"
          size="sm"
          icon="arrow-left"
          class="text-muted-foreground hover:text-foreground -ml-2"
        >
          Back to Dashboard
        </Button>

        <Badge variant="secondary" class="text-xs font-medium flex items-center gap-1.5">
          <LucideIcon name="sparkles" class="w-3.5 h-3.5 text-primary" />
          <span>Auto-Titled from Place &amp; Date</span>
        </Badge>
      </div>

      <div class="space-y-3.5">
        <div class="space-y-1">
          <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Plan a New Outing
          </h1>
          <p class="text-sm text-muted-foreground">
            Choose an outing type, pick a place and date, and add your squad to start splitting bills.
          </p>
        </div>

        <!-- 1-Tap Quick Templates Bar -->
        <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2.5">
          <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground shrink-0">
            <LucideIcon name="zap" class="w-3.5 h-3.5 text-primary shrink-0" />
            <span>Quick fill</span>
          </span>
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="tpl in quickTemplates"
              :key="tpl.id"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card hover:border-primary/50 hover:bg-primary/5 px-3 py-1.5 text-xs font-semibold text-foreground shadow-2xs transition-all cursor-pointer whitespace-nowrap"
              @click="applyQuickTemplate(tpl)"
            >
              <LucideIcon :name="tpl.icon" class="w-3.5 h-3.5 text-primary shrink-0" />
              <span>{{ tpl.label }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Main 2-Column Layout -->
    <form
      class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      @submit.prevent="handleSubmit()"
    >
      <!-- Left Column (7 cols): 2 Clean Step-by-Step Cards -->
      <div class="lg:col-span-7 space-y-5">
        <!-- STEP 1: Outing Type, Place, Date & Auto-Generated Title -->
        <Card>
          <CardHeader class="pb-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span class="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  1
                </span>
                <CardTitle class="text-base font-bold">Where &amp; When?</CardTitle>
              </div>
              <Badge v-if="authStore.loggedIn && authStore.user" variant="secondary" class="text-[11px]">
                Organizer: {{ authStore.user.name }}
              </Badge>
            </div>
            <CardDescription>
              Choose your outing type, enter the place and date, and your outing title will be crafted automatically.
            </CardDescription>
          </CardHeader>

          <CardContent class="space-y-4">
            <!-- Guest Organizer Name (only shown when not logged in) -->
            <div
              v-if="!authStore.loggedIn"
              class="rounded-xl border border-primary/25 bg-primary/5 p-3.5 space-y-2"
            >
              <div class="flex items-center justify-between">
                <Label required class="text-primary font-semibold flex items-center gap-1.5">
                  <LucideIcon name="user-check" class="w-3.5 h-3.5" />
                  Your Name (Organizer)
                </Label>
                <span class="text-[11px] text-muted-foreground">No password needed</span>
              </div>
              <Input
                v-model="quickCreatorName"
                placeholder="Enter your name (e.g. Arjun)"
                icon="user"
                class="w-full bg-card"
                required
              />
            </div>

            <!-- 1. Category Dropdown Selector (Supports All 4 Outing Types) -->
            <div class="space-y-1.5">
              <Label>Outing Type</Label>
              <Select v-model="form.category">
                <SelectTrigger class="h-auto py-2.5 px-3" aria-label="Select outing type">
                  <div class="flex items-center gap-3 min-w-0 text-left">
                    <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-2xs">
                      <LucideIcon :name="activeCategoryMeta.icon" class="w-4 h-4" />
                    </div>
                    <div class="min-w-0">
                      <p class="text-xs font-bold text-foreground leading-tight">
                        {{ activeCategoryMeta.label }}
                      </p>
                      <p class="text-[11px] text-muted-foreground truncate mt-0.5">
                        {{ activeCategoryMeta.subtitle }}
                      </p>
                    </div>
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="cat in categories"
                    :key="cat.value"
                    :value="cat.value"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <div
                        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        :class="
                          form.category === cat.value
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-muted-foreground'
                        "
                      >
                        <LucideIcon :name="cat.icon" class="w-4 h-4" />
                      </div>
                      <div class="min-w-0">
                        <p class="text-xs font-bold text-foreground leading-tight">
                          {{ cat.label }}
                        </p>
                        <p class="text-[11px] text-muted-foreground truncate mt-0.5">
                          {{ cat.subtitle }}
                        </p>
                      </div>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <!-- 2. Restaurant / Cafe Name OR Trip Destination Selector -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <Label>{{ activeCategoryMeta.placeLabel }}</Label>
                <span class="text-[11px] text-muted-foreground">
                  {{ form.location.trim() ? 'Included in title' : 'Optional' }}
                </span>
              </div>

              <!-- Recently Visited Label + Place Chips + Inline "+ Add new" Button (Same Line) -->
              <div v-if="hasRecentPlaces" class="flex flex-wrap items-center gap-1.5">
                <span class="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground shrink-0 mr-0.5">
                  <LucideIcon name="history" class="w-3 h-3" />
                  <span>Recently visited:</span>
                </span>
                <button
                  v-for="place in recentPlaceSuggestions"
                  :key="place"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer"
                  :class="
                    isRecentPlaceSelected(place)
                      ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/25 shadow-2xs'
                      : 'border-border bg-secondary/60 text-foreground hover:border-primary/50 hover:text-primary'
                  "
                  @click="selectRecentPlace(place)"
                >
                  <LucideIcon
                    :name="isRecentPlaceSelected(place) ? 'check' : 'map-pin'"
                    class="w-3.5 h-3.5 shrink-0"
                  />
                  <span>{{ place }}</span>
                </button>

                <button
                  v-if="!isAddingNewPlace"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-primary/50 bg-primary/5 hover:bg-primary/10 hover:border-primary px-2.5 py-1 text-xs font-semibold text-primary transition-colors cursor-pointer"
                  @click="openNewPlaceInput"
                >
                  <LucideIcon name="plus" class="w-3.5 h-3.5 shrink-0" />
                  <span>{{ activeCategoryMeta.addNewPlaceLabel }}</span>
                </button>
              </div>

              <!-- New Place Text Input (Shown automatically when no recent places exist, or on "+ Add new") -->
              <div v-if="showPlaceInput" ref="newPlaceInputWrapper" class="flex items-center gap-2">
                <Input
                  v-model="form.location"
                  :placeholder="activeCategoryMeta.placePlaceholder"
                  icon="map-pin"
                  size="lg"
                  class="w-full font-medium"
                />
                <Button
                  v-if="hasRecentPlaces && isAddingNewPlace"
                  type="button"
                  variant="ghost"
                  size="sm"
                  class="shrink-0 text-xs text-muted-foreground hover:text-foreground"
                  @click="cancelNewPlaceInput"
                >
                  Cancel
                </Button>
              </div>
            </div>

            <!-- 3. Date & Time Section (Single Date + Time for Single-Day Outings, From/To Date for Trips) -->
            <div class="pt-2 border-t border-border space-y-2.5">
              <!-- OPTION A: Single-Day Outings (Dinner & Cafe, Party, General Outing) -->
              <template v-if="form.category !== 'trip'">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <Label>{{ activeCategoryMeta.dateSectionLabel }}</Label>
                    <Badge v-if="tripDurationLabel" variant="secondary" class="text-[11px] font-semibold">
                      {{ tripDurationLabel }}
                    </Badge>
                  </div>

                  <button
                    v-if="form.eventDate"
                    type="button"
                    class="text-[11px] text-primary hover:underline cursor-pointer"
                    @click="clearDinnerDate"
                  >
                    Clear date
                  </button>
                  <span v-else class="text-[11px] text-muted-foreground">Date optional</span>
                </div>

                <!-- Upcoming 7 Days + Inline Pick Date & Custom Time Buttons -->
                <div class="space-y-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <button
                      v-for="day in upcomingDinnerDays"
                      :key="day.value"
                      type="button"
                      class="flex flex-col items-center justify-center min-w-[66px] rounded-lg border px-2.5 py-1.5 text-center transition-all cursor-pointer"
                      :class="
                        !isCustomDinnerDate && form.eventDate === day.value
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/25 shadow-2xs'
                          : 'border-border bg-secondary/60 text-foreground hover:border-primary/50 hover:text-primary'
                      "
                      @click="selectUpcomingDinnerDay(day.value)"
                    >
                      <span class="text-[11px] font-semibold leading-tight">{{ day.topLabel }}</span>
                      <span class="text-[10px] opacity-80 leading-tight mt-0.5">{{ day.subLabel }}</span>
                    </button>

                    <button
                      v-if="!showCustomDinnerDateInput"
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-primary/50 bg-primary/5 hover:bg-primary/10 hover:border-primary px-3 py-2 text-xs font-semibold text-primary transition-colors cursor-pointer"
                      @click="openCustomDinnerDateInput"
                    >
                      <LucideIcon name="calendar" class="w-3.5 h-3.5 shrink-0" />
                      <span>Pick date</span>
                    </button>

                    <button
                      v-if="!showCustomDinnerTimeInput"
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-primary/50 bg-primary/5 hover:bg-primary/10 hover:border-primary px-3 py-2 text-xs font-semibold text-primary transition-colors cursor-pointer"
                      @click="openCustomDinnerTimeInput"
                    >
                      <LucideIcon name="clock" class="w-3.5 h-3.5 shrink-0" />
                      <span>Custom time</span>
                    </button>
                  </div>

                  <!-- On-Demand Custom Date and/or Custom Time Inputs -->
                  <div
                    v-if="showCustomDinnerDateInput || showCustomDinnerTimeInput"
                    class="grid gap-2.5 pt-1"
                    :class="
                      showCustomDinnerDateInput && showCustomDinnerTimeInput
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-1'
                    "
                  >
                    <div v-if="showCustomDinnerDateInput" ref="customDinnerDateWrapper" class="space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-medium text-muted-foreground">Custom date</span>
                        <button
                          type="button"
                          class="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                          @click="closeCustomDinnerDateInput"
                        >
                          Cancel
                        </button>
                      </div>
                      <Input
                        v-model="form.eventDate"
                        type="date"
                        icon="calendar"
                        class="w-full"
                      />
                    </div>

                    <div v-if="showCustomDinnerTimeInput" ref="customDinnerTimeWrapper" class="space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-medium text-muted-foreground">Custom time</span>
                        <button
                          type="button"
                          class="text-[11px] text-primary hover:underline cursor-pointer"
                          @click="resetDinnerTimeToDefault"
                        >
                          {{ form.eventTime === DEFAULT_DINNER_TIME ? 'Cancel' : 'Reset to 7:00 PM' }}
                        </button>
                      </div>
                      <Input
                        v-model="form.eventTime"
                        type="time"
                        icon="clock"
                        class="w-full"
                      />
                    </div>
                  </div>
                </div>
              </template>

              <!-- OPTION B: Trip & Vacation -> From Date & To Date Range -->
              <template v-else>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <Label>Trip Dates (From &amp; To)</Label>
                    <Badge v-if="tripDurationLabel" variant="secondary" class="text-[11px] font-semibold">
                      {{ tripDurationLabel }}
                    </Badge>
                  </div>

                  <button
                    v-if="form.eventDate || form.endDate"
                    type="button"
                    class="text-[11px] text-primary hover:underline cursor-pointer"
                    @click="clearDates"
                  >
                    Clear dates
                  </button>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="space-y-1">
                    <span class="text-[11px] font-medium text-muted-foreground">From Date (Start)</span>
                    <Input
                      v-model="form.eventDate"
                      type="date"
                      icon="calendar"
                      class="w-full"
                    />
                  </div>

                  <div class="space-y-1">
                    <span class="text-[11px] font-medium text-muted-foreground">To Date (End)</span>
                    <Input
                      v-model="form.endDate"
                      type="date"
                      icon="calendar-check"
                      :min="form.eventDate || undefined"
                      class="w-full"
                    />
                  </div>
                </div>

                <!-- Quick Date & Multi-Day Range Chips -->
                <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span class="text-[11px] text-muted-foreground">Quick select:</span>
                  <button
                    type="button"
                    class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                    @click="applyDatePreset('weekend')"
                  >
                    Weekend (Sat–Sun)
                  </button>
                  <button
                    type="button"
                    class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                    @click="applyDatePreset('long_weekend')"
                  >
                    Long Weekend (Fri–Sun)
                  </button>
                  <button
                    type="button"
                    class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                    @click="applyDatePreset('today')"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                    @click="applyDatePreset('tomorrow')"
                  >
                    Tomorrow
                  </button>
                  <button
                    type="button"
                    class="rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors cursor-pointer"
                    @click="applyDatePreset('friday')"
                  >
                    This Fri
                  </button>
                </div>

                <!-- How Are We Traveling? (Travel Mode + Optional Travel Expense) -->
                <div class="pt-3 border-t border-border space-y-3">
                  <div class="flex items-center justify-between">
                    <Label class="flex items-center gap-1.5">
                      <LucideIcon :name="activeTravelModeMeta.icon" class="w-3.5 h-3.5 text-primary" />
                      <span>How Are We Traveling?</span>
                    </Label>
                    <span class="text-[11px] text-muted-foreground">Select mode</span>
                  </div>

                  <!-- 5 Travel Mode Pills (Car, Bus, Train, Flight, Bike) -->
                  <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <button
                      v-for="mode in travelModes"
                      :key="mode.value"
                      type="button"
                      class="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer"
                      :class="
                        form.travelMode === mode.value
                          ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                          : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent/50'
                      "
                      @click="form.travelMode = mode.value"
                    >
                      <LucideIcon :name="mode.icon" class="w-3.5 h-3.5 shrink-0" />
                      <span>{{ mode.label }}</span>
                    </button>
                  </div>

                  <!-- Optional: Add This Travel Mode Cost directly to Expenses Now -->
                  <div class="rounded-xl border border-border bg-secondary/35 p-3 space-y-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <LucideIcon name="receipt" class="w-3.5 h-3.5 text-primary" />
                        <span>Add {{ activeTravelModeMeta.label }} Cost to Expenses (Optional)</span>
                      </span>
                      <span
                        v-if="perPersonTravelExpenseFormatted"
                        class="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400"
                      >
                        Auto-splits {{ perPersonTravelExpenseFormatted }} / person ({{ totalSquadCount }})
                      </span>
                      <span v-else class="text-[11px] text-muted-foreground">
                        Auto-logged as first bill
                      </span>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <Input
                        v-model="initialTravelAmountRupees"
                        type="number"
                        min="0"
                        step="50"
                        :placeholder="`${activeTravelModeMeta.defaultBillLabel} amount in ₹ (e.g. 2400)`"
                        icon="indian-rupee"
                        size="sm"
                        class="w-full bg-card font-semibold"
                      />
                      <Input
                        v-model="customTravelExpenseTitle"
                        :placeholder="`Expense title: ${defaultTravelExpenseTitle}`"
                        :icon="activeTravelModeMeta.icon"
                        size="sm"
                        class="w-full bg-card"
                      />
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </CardContent>
        </Card>

        <!-- STEP 2: Build Your Squad (Add Friends Now or Invite via Link) -->
        <div ref="squadSectionRef">
        <Card>
          <CardHeader class="pb-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <span class="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                  2
                </span>
                <CardTitle class="text-base font-bold">Build Your Squad</CardTitle>
              </div>
              <Badge variant="default" class="text-xs">
                {{ totalSquadCount }} {{ totalSquadCount === 1 ? 'Member' : 'Members' }}
              </Badge>
            </div>
            <CardDescription>
              Pre-add friends by name so you can split bills immediately. They can claim their name via the invite link later!
            </CardDescription>
          </CardHeader>

          <CardContent class="space-y-4">
            <!-- Quick-Select Frequent Friends (if user has met friends before) -->
            <div
              v-if="outingStore.frequentFriends.length > 0"
              class="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-3"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <LucideIcon name="users" class="w-4 h-4 text-primary" />
                  <span class="text-xs font-bold text-foreground">
                    Tap to Add Frequent Friends ({{ outingStore.frequentFriends.length }})
                  </span>
                </div>

                <div class="flex items-center gap-2">
                  <button
                    v-if="outingStore.starredFriends.length > 0"
                    type="button"
                    class="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    @click="selectStarredFrequentFriends"
                  >
                    ★ Select Frequent ({{ outingStore.starredFriends.length }})
                  </button>
                  <button
                    type="button"
                    class="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    @click="selectAllFrequentFriends"
                  >
                    + Select All
                  </button>
                </div>
              </div>

              <!-- Search filter if user has many frequent friends -->
              <div v-if="outingStore.frequentFriends.length > 6">
                <Input
                  v-model="friendSearchQuery"
                  placeholder="Filter frequent friends..."
                  icon="search"
                  size="sm"
                  class="w-full"
                />
              </div>

              <div class="flex flex-wrap gap-2">
                <button
                  v-for="friend in filteredFrequentFriends"
                  :key="friend.key"
                  type="button"
                  class="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer"
                  :class="
                    form.initialMembers.includes(friend.displayName)
                      ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                      : 'border-border bg-card text-foreground hover:border-primary/50 hover:bg-accent'
                  "
                  @click="toggleFrequentFriend(friend.displayName)"
                >
                  <span
                    class="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold"
                    :class="
                      form.initialMembers.includes(friend.displayName)
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-primary/10 text-primary'
                    "
                  >
                    <LucideIcon
                      v-if="form.initialMembers.includes(friend.displayName)"
                      name="check"
                      class="w-2.5 h-2.5"
                    />
                    <span v-else>{{ friend.displayName.slice(0, 1).toUpperCase() }}</span>
                  </span>
                  <span>{{ friend.displayName }}</span>
                  <LucideIcon
                    v-if="friend.isStarred"
                    name="star"
                    class="w-3 h-3 fill-amber-400 text-amber-400 shrink-0"
                  />
                  <span class="text-[10px] opacity-75">{{ friend.outingsCount }}x</span>
                </button>

                <button
                  v-if="!isAddingNewFriend"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/50 bg-primary/5 hover:bg-primary/10 hover:border-primary px-3 py-1.5 text-xs font-semibold text-primary transition-colors cursor-pointer"
                  @click="openNewFriendInput"
                >
                  <LucideIcon name="user-plus" class="w-3.5 h-3.5 shrink-0" />
                  <span>Add new friend</span>
                </button>
              </div>
            </div>

            <!-- Manual Friend Name Input (Auto-shown when no frequent friends exist, or on "+ Add new friend") -->
            <div v-if="showAddFriendInput" ref="newFriendInputWrapper" class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <Label>Add Friends by Name</Label>
                <button
                  v-if="hasFrequentFriends && isAddingNewFriend"
                  type="button"
                  class="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  @click="closeNewFriendInput"
                >
                  {{ newFriendInput.trim() ? 'Cancel' : 'Hide' }}
                </button>
              </div>
              <div class="flex gap-2">
                <Input
                  v-model="newFriendInput"
                  placeholder="Type a name or comma-separated list (e.g. Rahul, Priya, Aman)"
                  icon="user-plus"
                  class="flex-1"
                  @keydown.enter.prevent="addInitialFriend"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  icon="plus"
                  class="shrink-0 font-semibold"
                  @click="addInitialFriend"
                >
                  Add
                </Button>
              </div>
              <p class="text-[11px] text-muted-foreground">
                Tip: Press <kbd class="rounded border border-border bg-secondary px-1 py-0.5 text-[10px]">Enter</kbd> or separate multiple names with commas to add your whole group at once.
              </p>
            </div>

            <!-- Current Squad Roster List -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <Label>Squad Roster ({{ totalSquadCount }})</Label>
                <button
                  v-if="form.initialMembers.length > 0"
                  type="button"
                  class="text-[11px] text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                  @click="form.initialMembers = []"
                >
                  Clear added friends
                </button>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <!-- Organizer Card -->
                <div class="flex items-center justify-between gap-2.5 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                      {{ organizerDisplayName.slice(0, 1).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <p class="text-xs font-bold text-foreground truncate">
                        {{ organizerDisplayName }}
                      </p>
                      <p class="text-[10px] text-primary font-medium">Organizer • Going</p>
                    </div>
                  </div>
                  <Badge variant="default" class="text-[10px] px-1.5 py-0">You</Badge>
                </div>

                <!-- Added Friends Cards -->
                <div
                  v-for="(friend, idx) in form.initialMembers"
                  :key="friend"
                  class="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground text-xs font-bold">
                      {{ friend.slice(0, 1).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <p class="text-xs font-semibold text-foreground truncate">{{ friend }}</p>
                      <p class="text-[10px] text-muted-foreground">Ready for split • Claimable</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors cursor-pointer"
                    title="Remove friend"
                    @click="removeInitialFriend(idx)"
                  >
                    <LucideIcon name="x" class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        </div>
      </div>

      <!-- Right Column (5 cols): Sticky Live Invite Preview & Launch Action -->
      <div class="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
        <Card class="overflow-hidden border-primary/30 shadow-sm">
          <!-- Top Accent Banner -->
          <div class="bg-primary/10 border-b border-primary/20 px-5 py-3 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <LucideIcon name="eye" class="w-4 h-4 text-primary" />
              <span class="text-xs font-bold text-primary uppercase tracking-wider">
                Live Outing Preview
              </span>
            </div>
            <Badge variant="default" class="capitalize text-[11px]">
              {{ activeCategoryMeta.label }}
            </Badge>
          </div>

          <CardContent class="p-5 space-y-5">
            <!-- Outing Title & Inline Custom Title Editor -->
            <div class="space-y-2.5">
              <div class="flex items-start gap-3">
                <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-2xs">
                  <LucideIcon :name="activeCategoryMeta.icon" class="w-5 h-5" />
                </div>
                <div class="min-w-0 flex-1">
                  <div v-if="!isCustomTitle" class="flex items-start justify-between gap-2">
                    <h3 class="text-lg font-bold text-foreground leading-snug break-words">
                      {{ effectiveTitle }}
                    </h3>
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 shrink-0 rounded-md border border-border bg-secondary/60 hover:border-primary hover:text-primary px-2 py-1 text-[11px] font-semibold text-muted-foreground transition-colors cursor-pointer"
                      title="Customize outing title"
                      @click="enableCustomTitleEdit"
                    >
                      <LucideIcon name="pencil" class="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div v-else ref="customTitleInputWrapper" class="space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-[11px] font-semibold text-primary">Custom Title</span>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        @click="resetToAutoTitle"
                      >
                        <LucideIcon name="rotate-ccw" class="w-3 h-3" />
                        <span>Use Auto Title</span>
                      </button>
                    </div>
                    <Input
                      v-model="customTitleInput"
                      placeholder="Enter custom outing title..."
                      icon="pencil"
                      size="sm"
                      class="w-full font-semibold"
                    />
                    <p class="text-[11px] text-muted-foreground">
                      Auto:
                      <button
                        type="button"
                        class="text-primary hover:underline cursor-pointer"
                        @click="customTitleInput = autoGeneratedTitle"
                      >
                        {{ autoGeneratedTitle }}
                      </button>
                    </p>
                  </div>

                  <p class="text-xs text-muted-foreground mt-1">
                    Organized by <span class="font-semibold text-foreground">{{ organizerDisplayName }}</span>
                  </p>
                </div>
              </div>
            </div>

            <!-- Key Metadata Grid -->
            <div class="grid grid-cols-2 gap-2.5 text-xs">
              <div class="rounded-lg border border-border bg-secondary/30 p-2.5 space-y-0.5">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-[11px] text-muted-foreground flex items-center gap-1">
                    <LucideIcon name="calendar" class="w-3 h-3 text-primary" />
                    When
                  </span>
                  <span v-if="tripDurationLabel" class="text-[10px] font-medium text-primary">
                    {{ tripDurationLabel }}
                  </span>
                </div>
                <p class="font-semibold text-foreground truncate" :title="formattedPreviewDate">
                  {{ formattedPreviewDate }}
                </p>
              </div>

              <div class="rounded-lg border border-border bg-secondary/30 p-2.5 space-y-0.5">
                <span class="text-[11px] text-muted-foreground flex items-center gap-1">
                  <LucideIcon name="map-pin" class="w-3 h-3 text-primary" />
                  Where
                </span>
                <p class="font-semibold text-foreground truncate">
                  {{ form.location.trim() || 'Place TBD' }}
                </p>
              </div>
            </div>

            <!-- Trip Travel Mode & Initial Travel Expense Preview -->
            <div
              v-if="form.category === 'trip'"
              class="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-1.5 text-xs"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-semibold text-foreground flex items-center gap-1.5">
                  <LucideIcon :name="activeTravelModeMeta.icon" class="w-3.5 h-3.5 text-primary" />
                  Traveling by {{ activeTravelModeMeta.label }}
                </span>
                <Badge variant="outline" class="text-[10px] border-primary/30 text-primary bg-background/80">
                  {{ activeTravelModeMeta.defaultBillLabel }}
                </Badge>
              </div>
              <div
                v-if="initialTravelExpensePaise && initialTravelExpensePaise > 0"
                class="flex items-center justify-between pt-1.5 border-t border-primary/15 text-[11px]"
              >
                <span class="text-muted-foreground flex items-center gap-1">
                  <LucideIcon name="receipt" class="w-3 h-3 text-emerald-500" />
                  {{ effectiveTravelExpenseTitle }} (Auto-logged)
                </span>
                <span class="font-bold text-emerald-600 dark:text-emerald-400">
                  {{ formatMoney(initialTravelExpensePaise, form.currency) }} ({{ perPersonTravelExpenseFormatted }}/pp)
                </span>
              </div>
            </div>

            <!-- Squad Summary -->
            <div class="space-y-2.5 pt-1 border-t border-border">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold text-foreground flex items-center gap-1.5">
                  <LucideIcon name="users" class="w-3.5 h-3.5 text-primary" />
                  Squad ({{ totalSquadCount }})
                </span>
                <span class="text-[11px] text-muted-foreground">
                  {{ form.initialMembers.length > 0 ? `${form.initialMembers.length} pre-added` : 'Invite via link after creating' }}
                </span>
              </div>

              <div class="flex flex-wrap gap-1.5">
                <Badge variant="default" class="text-[11px]">
                  {{ organizerDisplayName }} (You)
                </Badge>
                <Badge
                  v-for="friend in form.initialMembers"
                  :key="friend"
                  variant="secondary"
                  class="text-[11px]"
                >
                  {{ friend }}
                </Badge>
              </div>
            </div>

            <!-- Submit Button -->
            <div class="pt-2 space-y-2">
              <Button
                type="submit"
                variant="default"
                size="lg"
                block
                icon="rocket"
                class="font-bold shadow-sm"
                :loading="isCreating"
              >
                Create Outing &amp; Start Splitting
              </Button>
              <p class="text-[11px] text-center text-muted-foreground">
                You can edit details, add more friends, or log expenses anytime.
              </p>
            </div>
          </CardContent>
        </Card>

        <!-- Helpful Info Card -->
        <Card class="p-4 bg-secondary/30 border-dashed space-y-2 text-xs">
          <p class="font-bold text-foreground flex items-center gap-1.5">
            <LucideIcon name="sparkles" class="w-3.5 h-3.5 text-primary" />
            Why pre-add friends now?
          </p>
          <p class="text-muted-foreground leading-relaxed">
            Pre-added friends get placeholder slots so you can start splitting restaurant, cab, or ticket bills right away — even before they open your WhatsApp invite link to claim their name!
          </p>
        </Card>
      </div>
    </form>

    <!-- One-Time Prompt When Creating Without Friends Added -->
    <Dialog v-model:open="isNoFriendsPromptOpen">
      <DialogContent class="sm:max-w-md space-y-3">
        <DialogHeader>
          <div class="flex items-center gap-2.5">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <LucideIcon name="users" class="w-5 h-5" />
            </div>
            <div>
              <DialogTitle class="text-base font-bold tracking-tight">
                Start with at least 1 friend?
              </DialogTitle>
              <DialogDescription class="text-xs">
                Right now only you ({{ organizerDisplayName }}) are in this plan.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <p class="text-xs text-muted-foreground leading-relaxed">
          Adding at least 1 friend now lets you notify them immediately and split bills right away. Or you can continue as-is and share the invite link after creating the plan.
        </p>

        <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            class="font-semibold"
            :loading="isCreating"
            @click="handleContinueWithoutFriends"
          >
            Continue Without Friends
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            icon="user-plus"
            class="font-bold"
            @click="handleAddFriendFromPrompt"
          >
            Add a Friend
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
