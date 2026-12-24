import { defineStore } from 'pinia'
import type {
  CreateOutingInput,
  UpdateOutingInput,
  AddManualMemberInput,
  UpdateMemberInput,
} from '~~/shared/schemas/outing'
import type { CreatePollInput, UpdatePollInput } from '~~/shared/schemas/poll'
import type { CreateExpenseInput } from '~~/shared/schemas/expense'
import type { CreateSettlementInput } from '~~/shared/schemas/settlement'

export interface OutingMemberItem {
  id: string
  outingId: string
  userId?: string | null
  displayName: string
  upiId?: string | null
  role: 'organizer' | 'member'
  joinStatus: 'unclaimed' | 'pending_approval' | 'joined' | 'rejected'
  rsvpStatus: 'pending' | 'going' | 'maybe' | 'not_going'
  joinedAt: string
}

export interface PollVoteItem {
  id: string
  pollId: string
  optionId: string
  memberId: string
}

export interface PollOptionItem {
  id: string
  pollId: string
  label: string
  metadataJson?: string | null
  votes: PollVoteItem[]
}

export interface PollItem {
  id: string
  outingId: string
  createdByMemberId: string
  title: string
  pollType: 'rsvp' | 'venue' | 'date' | 'custom'
  allowMultiple: boolean
  isClosed: boolean
  createdAt: string
  options: PollOptionItem[]
}

export interface ExpensePayerRecord {
  id: string
  expenseId: string
  memberId: string
  amountPaid: number
}

export interface ExpenseSplitRecord {
  id: string
  expenseId: string
  memberId: string
  amountOwed: number
  splitValue?: number | null
}

export interface ExpenseRecord {
  id: string
  outingId: string
  createdByMemberId: string
  title: string
  category: 'food' | 'travel' | 'stay' | 'drinks' | 'tickets' | 'misc'
  totalAmount: number
  splitType: 'equal' | 'exact' | 'percentage' | 'shares'
  receiptUrl?: string | null
  notes?: string | null
  expenseDate: string
  createdAt: string
  payers: ExpensePayerRecord[]
  splits: ExpenseSplitRecord[]
}

export interface MemberBalanceItem {
  memberId: string
  displayName: string
  upiId?: string | null
  totalPaid: number
  totalShare: number
  settledPaid: number
  settledReceived: number
  netBalance: number
}

export interface SuggestedSettlementItem {
  fromMemberId: string
  fromMemberName: string
  toMemberId: string
  toMemberName: string
  toMemberUpiId?: string | null
  amount: number
}

export interface SettlementRecord {
  id: string
  outingId: string
  fromMemberId: string
  toMemberId: string
  amount: number
  paymentMethod: 'upi' | 'cash' | 'bank' | 'other'
  status?: 'pending_confirmation' | 'confirmed' | 'rejected'
  note?: string | null
  settledAt: string
}

export interface OutingDetail {
  id: string
  title: string
  description?: string | null
  category: 'trip' | 'restaurant' | 'party' | 'outing'
  travelMode?: 'car' | 'bus' | 'train' | 'flight' | 'bike' | null
  location?: string | null
  eventDate?: string | null
  endDate?: string | null
  currency: string
  estimatedBudget?: number | null
  organizerId: string
  inviteCode: string
  joinPolicy: 'auto_approve' | 'require_approval'
  inviteEnabled: boolean
  status: 'planning' | 'active' | 'settling' | 'completed'
  deleteApprovals?: string | null
  createdAt: string
  memberCount?: number
  totalSpent?: number
  myMembership?: OutingMemberItem | null
}

export interface FrequentFriendItem {
  key: string
  displayName: string
  upiId: string | null
  userId: string | null
  outingsCount: number
  lastMetAt: string
  isStarred?: boolean
  recentOutings: Array<{
    id: string
    title: string
    category: string
  }>
}

export const useOutingStore = defineStore('outing', () => {
  const outings = ref<OutingDetail[]>([])
  const frequentFriends = ref<FrequentFriendItem[]>([])
  const currentOuting = ref<OutingDetail | null>(null)
  const members = ref<OutingMemberItem[]>([])
  const myMember = ref<OutingMemberItem | null>(null)
  const polls = ref<PollItem[]>([])
  const expenses = ref<ExpenseRecord[]>([])
  const memberBalances = ref<MemberBalanceItem[]>([])
  const suggestedSettlements = ref<SuggestedSettlementItem[]>([])
  const settlementHistory = ref<SettlementRecord[]>([])

  const summary = ref({
    totalSpent: 0,
    memberCount: 0,
    goingCount: 0,
    pendingApprovalCount: 0,
    unclaimedCount: 0,
  })
  const isLoading = ref(false)

  const isOrganizer = computed(() => myMember.value?.role === 'organizer')
  const joinedMembers = computed(() =>
    members.value.filter((m) => m.joinStatus === 'joined' || m.joinStatus === 'unclaimed'),
  )
  const pendingApprovalMembers = computed(() =>
    members.value.filter((m) => m.joinStatus === 'pending_approval'),
  )
  const unclaimedMembers = computed(() =>
    members.value.filter((m) => m.joinStatus === 'unclaimed'),
  )
  const starredFriends = computed(() =>
    frequentFriends.value.filter((f) => Boolean(f.isStarred)),
  )

  function toTimestamp(value?: string | null): number {
    if (!value) return 0
    const ts = new Date(value).getTime()
    return Number.isNaN(ts) ? 0 : ts
  }

  const recentPlacesByCategory = computed(() => {
    const extractForCategory = (
      category: 'restaurant' | 'trip' | 'party' | 'outing',
      limit = 6,
    ): string[] => {
      const matching = outings.value
        .filter((o) => o.category === category && Boolean(o.location?.trim()))
        .sort((a, b) => {
          const aTime = toTimestamp(a.eventDate) || toTimestamp(a.createdAt)
          const bTime = toTimestamp(b.eventDate) || toTimestamp(b.createdAt)
          if (bTime !== aTime) return bTime - aTime
          return toTimestamp(b.createdAt) - toTimestamp(a.createdAt)
        })

      const seen = new Set<string>()
      const places: string[] = []
      for (const outing of matching) {
        const place = outing.location!.trim()
        const key = place.toLowerCase()
        if (!seen.has(key)) {
          seen.add(key)
          places.push(place)
          if (places.length >= limit) break
        }
      }
      return places
    }

    return {
      restaurant: extractForCategory('restaurant'),
      trip: extractForCategory('trip'),
      party: extractForCategory('party'),
      outing: extractForCategory('outing'),
    }
  })

  const memberNameMap = computed(() => {
    const map = new Map<string, string>()
    for (const m of members.value) {
      map.set(m.id, m.displayName)
    }
    return map
  })

  function recomputeSummaryCounts() {
    summary.value.memberCount = members.value.filter(
      (m) => m.joinStatus !== 'rejected' && m.rsvpStatus !== 'not_going',
    ).length
    summary.value.pendingApprovalCount = members.value.filter(
      (m) => m.joinStatus === 'pending_approval',
    ).length
    summary.value.unclaimedCount = members.value.filter(
      (m) => m.joinStatus === 'unclaimed',
    ).length
    summary.value.goingCount = members.value.filter(
      (m) => m.rsvpStatus === 'going' && m.joinStatus !== 'rejected',
    ).length
    summary.value.totalSpent = expenses.value.reduce(
      (sum, exp) => sum + exp.totalAmount,
      0,
    )

    if (currentOuting.value) {
      currentOuting.value.memberCount = summary.value.memberCount
      const outingIdx = outings.value.findIndex((o) => o.id === currentOuting.value?.id)
      if (outingIdx !== -1 && outings.value[outingIdx]) {
        outings.value[outingIdx]!.memberCount = summary.value.memberCount
      }
    }
  }

  async function fetchFrequentFriends() {
    const data = await apiFetch<{ friends: FrequentFriendItem[] }>('/api/friends')
    frequentFriends.value = data.friends
    return data.friends
  }

  async function toggleStarFriend(friendKey: string) {
    // Optimistic update
    const target = frequentFriends.value.find((f) => f.key === friendKey)
    if (target) {
      target.isStarred = !target.isStarred
    }
    const data = await apiFetch<{ friends: FrequentFriendItem[] }>('/api/friends', {
      query: { toggleStar: friendKey },
    })
    frequentFriends.value = data.friends
    return data.friends
  }

  async function fetchMyOutings() {
    isLoading.value = true
    try {
      const [outingsData, friendsData] = await Promise.all([
        apiFetch<{ outings: OutingDetail[] }>('/api/outings'),
        apiFetch<{ friends: FrequentFriendItem[] }>('/api/friends'),
      ])
      outings.value = outingsData.outings
      frequentFriends.value = friendsData.friends
      return outingsData.outings
    } finally {
      isLoading.value = false
    }
  }

  async function createOuting(payload: CreateOutingInput) {
    const data = await apiFetch<{ outing: OutingDetail }>('/api/outings', {
      method: 'POST',
      body: payload,
    })
    outings.value.unshift(data.outing)
    return data.outing
  }

  async function fetchBalances(outingId: string) {
    const data = await apiFetch<{
      memberBalances: MemberBalanceItem[]
      suggestedSettlements: SuggestedSettlementItem[]
      settlementHistory: SettlementRecord[]
    }>(`/api/outings/${outingId}/balances`)

    memberBalances.value = data.memberBalances
    suggestedSettlements.value = data.suggestedSettlements
    settlementHistory.value = data.settlementHistory
    return data
  }

  async function fetchOutingById(
    outingId: string,
    fetcher: typeof apiFetch = apiFetch,
  ) {
    isLoading.value = true
    try {
      const [outingData, expensesData, balancesData] = await Promise.all([
        fetcher<{
          outing: OutingDetail
          members: OutingMemberItem[]
          myMember: OutingMemberItem
          polls: PollItem[]
          summary: typeof summary.value
        }>(`/api/outings/${outingId}`),
        fetcher<{ expenses: ExpenseRecord[] }>(`/api/outings/${outingId}/expenses`),
        fetcher<{
          memberBalances: MemberBalanceItem[]
          suggestedSettlements: SuggestedSettlementItem[]
          settlementHistory: SettlementRecord[]
        }>(`/api/outings/${outingId}/balances`),
      ])

      currentOuting.value = outingData.outing
      members.value = outingData.members
      myMember.value = outingData.myMember
      polls.value = outingData.polls
      expenses.value = expensesData.expenses
      summary.value = outingData.summary
      memberBalances.value = balancesData.memberBalances
      suggestedSettlements.value = balancesData.suggestedSettlements
      settlementHistory.value = balancesData.settlementHistory
      return outingData
    } finally {
      isLoading.value = false
    }
  }

  async function updateOuting(outingId: string, payload: UpdateOutingInput) {
    const data = await apiFetch<{ outing: OutingDetail }>(`/api/outings/${outingId}`, {
      method: 'PATCH',
      body: payload,
    })
    currentOuting.value = data.outing
    const idx = outings.value.findIndex((o) => o.id === outingId)
    if (idx !== -1) {
      outings.value[idx] = {
        ...outings.value[idx]!,
        ...data.outing,
      }
    }
    return data.outing
  }

  async function deleteOuting(outingId: string) {
    const res = await apiFetch<{
      deleted?: boolean
      deletePending?: boolean
      outing?: OutingDetail
    }>(`/api/outings/${outingId}`, {
      method: 'PATCH',
      body: { deleteOuting: true },
    })

    if (res.deleted) {
      outings.value = outings.value.filter((o) => o.id !== outingId)
      if (currentOuting.value?.id === outingId) {
        currentOuting.value = null
      }
      await fetchMyOutings()
      return { deleted: true }
    }

    if (res.outing) {
      currentOuting.value = res.outing
      const idx = outings.value.findIndex((o) => o.id === outingId)
      if (idx !== -1) {
        outings.value[idx] = {
          ...outings.value[idx]!,
          ...res.outing,
        }
      }
    }
    return { deleted: false, deletePending: true, outing: res.outing }
  }

  async function cancelDeleteOutingRequest(outingId: string) {
    const res = await apiFetch<{ outing: OutingDetail }>(`/api/outings/${outingId}`, {
      method: 'PATCH',
      body: { cancelDeleteRequest: true },
    })
    if (res.outing) {
      currentOuting.value = res.outing
      const idx = outings.value.findIndex((o) => o.id === outingId)
      if (idx !== -1) {
        outings.value[idx] = {
          ...outings.value[idx]!,
          ...res.outing,
        }
      }
    }
    return res.outing
  }

  async function addManualMember(outingId: string, payload: AddManualMemberInput) {
    const data = await apiFetch<{ member: OutingMemberItem }>(
      `/api/outings/${outingId}/members`,
      {
        method: 'POST',
        body: payload,
      },
    )
    members.value.push(data.member)
    recomputeSummaryCounts()
    await fetchBalances(outingId)
    return data.member
  }

  async function updateMember(
    outingId: string,
    memberId: string,
    payload: UpdateMemberInput,
  ) {
    const data = await apiFetch<{
      member: OutingMemberItem
      outingStatus?: OutingDetail['status']
    }>(`/api/outings/${outingId}/members/${memberId}`, {
      method: 'PATCH',
      body: payload,
    })
    const idx = members.value.findIndex((m) => m.id === memberId)
    if (idx !== -1) {
      members.value[idx] = data.member
    }
    if (myMember.value?.id === memberId) {
      myMember.value = data.member
    }
    if (data.outingStatus) {
      if (currentOuting.value && currentOuting.value.id === outingId) {
        currentOuting.value.status = data.outingStatus
      }
      const outingIdx = outings.value.findIndex((o) => o.id === outingId)
      if (outingIdx !== -1 && outings.value[outingIdx]) {
        outings.value[outingIdx]!.status = data.outingStatus
      }
    }
    recomputeSummaryCounts()
    await fetchBalances(outingId)
    return data.member
  }

  async function createPoll(outingId: string, payload: CreatePollInput) {
    const data = await apiFetch<{ poll: PollItem }>(`/api/outings/${outingId}/polls`, {
      method: 'POST',
      body: payload,
    })
    polls.value.push(data.poll)
    return data.poll
  }

  async function voteOnPoll(pollId: string, optionIds: string[]) {
    const data = await apiFetch<{ poll: PollItem }>(`/api/polls/${pollId}/vote`, {
      method: 'POST',
      body: { optionIds },
    })
    const idx = polls.value.findIndex((p) => p.id === pollId)
    if (idx !== -1) {
      polls.value[idx] = data.poll
    }

    if (data.poll.pollType === 'rsvp' && currentOuting.value) {
      await fetchOutingById(currentOuting.value.id)
    }

    return data.poll
  }

  async function updatePoll(pollId: string, payload: UpdatePollInput) {
    const data = await apiFetch<{ poll: PollItem }>(`/api/polls/${pollId}`, {
      method: 'PATCH',
      body: payload,
    })
    const idx = polls.value.findIndex((p) => p.id === pollId)
    if (idx !== -1) {
      polls.value[idx] = data.poll
    }
    return data.poll
  }

  async function fetchExpenses(outingId: string) {
    const data = await apiFetch<{ expenses: ExpenseRecord[] }>(
      `/api/outings/${outingId}/expenses`,
    )
    expenses.value = data.expenses
    recomputeSummaryCounts()
    await fetchBalances(outingId)
    return data.expenses
  }

  async function createExpense(outingId: string, payload: CreateExpenseInput) {
    const data = await apiFetch<{ expense: ExpenseRecord }>(
      `/api/outings/${outingId}/expenses`,
      {
        method: 'POST',
        body: payload,
      },
    )
    expenses.value.unshift(data.expense)
    if (currentOuting.value && currentOuting.value.status === 'planning') {
      currentOuting.value.status = 'active'
    }
    recomputeSummaryCounts()
    await fetchBalances(outingId)
    return data.expense
  }

  async function updateExpense(
    outingId: string,
    expenseId: string,
    payload: CreateExpenseInput,
  ) {
    const data = await apiFetch<{ expense: ExpenseRecord }>(
      `/api/outings/${outingId}/expenses/${expenseId}`,
      {
        method: 'PATCH',
        body: payload,
      },
    )
    const idx = expenses.value.findIndex((e) => e.id === expenseId)
    if (idx !== -1) {
      expenses.value[idx] = data.expense
    }
    recomputeSummaryCounts()
    await fetchBalances(outingId)
    return data.expense
  }

  async function deleteExpense(outingId: string, expenseId: string) {
    await apiFetch(`/api/outings/${outingId}/expenses/${expenseId}`, {
      method: 'DELETE',
    })
    expenses.value = expenses.value.filter((e) => e.id !== expenseId)
    recomputeSummaryCounts()
    await fetchBalances(outingId)
  }

  async function recordSettlement(outingId: string, payload: CreateSettlementInput) {
    const data = await apiFetch<{
      settlement: SettlementRecord
      outingStatus?: OutingDetail['status']
    }>(`/api/outings/${outingId}/settlements`, {
      method: 'POST',
      body: payload,
    })
    if (data.outingStatus) {
      if (currentOuting.value && currentOuting.value.id === outingId) {
        currentOuting.value.status = data.outingStatus
      }
      const outingIdx = outings.value.findIndex((o) => o.id === outingId)
      if (outingIdx !== -1 && outings.value[outingIdx]) {
        outings.value[outingIdx]!.status = data.outingStatus
      }
    }
    await fetchBalances(outingId)
    return data.settlement
  }

  async function confirmSettlement(
    outingId: string,
    settlementId: string,
    status: 'confirmed' | 'rejected',
  ) {
    const data = await apiFetch<{
      settlement: SettlementRecord
      outingStatus?: OutingDetail['status']
    }>(`/api/outings/${outingId}/settlements/${settlementId}`, {
      method: 'PATCH',
      body: { status },
    })
    if (data.outingStatus) {
      if (currentOuting.value && currentOuting.value.id === outingId) {
        currentOuting.value.status = data.outingStatus
      }
      const outingIdx = outings.value.findIndex((o) => o.id === outingId)
      if (outingIdx !== -1 && outings.value[outingIdx]) {
        outings.value[outingIdx]!.status = data.outingStatus
      }
    }
    await fetchBalances(outingId)
    return data.settlement
  }

  return {
    outings,
    frequentFriends,
    starredFriends,
    recentPlacesByCategory,
    currentOuting,
    members,
    myMember,
    polls,
    expenses,
    memberBalances,
    suggestedSettlements,
    settlementHistory,
    summary,
    isLoading,
    isOrganizer,
    joinedMembers,
    pendingApprovalMembers,
    unclaimedMembers,
    memberNameMap,
    fetchMyOutings,
    fetchFrequentFriends,
    toggleStarFriend,
    createOuting,
    fetchOutingById,
    fetchBalances,
    updateOuting,
    deleteOuting,
    cancelDeleteOutingRequest,
    addManualMember,
    updateMember,
    createPoll,
    voteOnPoll,
    updatePoll,
    fetchExpenses,
    createExpense,
    updateExpense,
    deleteExpense,
    recordSettlement,
    confirmSettlement,
  }
})
