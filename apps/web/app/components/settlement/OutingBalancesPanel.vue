<script setup lang="ts">
import type { SuggestedSettlementItem } from '../../stores/outing'

const props = defineProps<{
  outingId: string
}>()

const outingStore = useOutingStore()
const toast = useToast()

const isSettleModalOpen = ref(false)
const isRecording = ref(false)
const confirmingSettlementId = ref<string | null>(null)

const pendingConfirmations = computed(() =>
  outingStore.settlementHistory.filter((s) => s.status === 'pending_confirmation'),
)

const confirmedSettlementsHistory = computed(() =>
  outingStore.settlementHistory.filter((s) => (s.status || 'confirmed') === 'confirmed'),
)

function canConfirmSettlement(toMemberId: string, fromMemberId?: string): boolean {
  const myId = outingStore.myMember?.id
  if (!myId) return false
  if (myId === toMemberId) return true

  // Allow organizer to confirm only if the receiver is an unclaimed placeholder and organizer wasn't the sender
  if (outingStore.isOrganizer && myId !== fromMemberId) {
    const receiverMember = outingStore.members.find((m) => m.id === toMemberId)
    if (receiverMember?.joinStatus === 'unclaimed') {
      return true
    }
  }
  return false
}

function canInitiateSettlement(fromMemberId: string): boolean {
  const myId = outingStore.myMember?.id
  if (!myId) return false
  if (myId === fromMemberId) return true

  // Allow organizer to initiate only if the payer is an unclaimed placeholder friend
  if (outingStore.isOrganizer) {
    const payerMember = outingStore.members.find((m) => m.id === fromMemberId)
    if (payerMember?.joinStatus === 'unclaimed') {
      return true
    }
  }
  return false
}

const allowedPayerMembers = computed(() =>
  outingStore.joinedMembers.filter((m) => canInitiateSettlement(m.id)),
)

function getPendingSettlementForSuggestion(suggestion: SuggestedSettlementItem) {
  return pendingConfirmations.value.find(
    (s) =>
      s.fromMemberId === suggestion.fromMemberId &&
      s.toMemberId === suggestion.toMemberId,
  )
}

function wasRecentlyRejected(suggestion: SuggestedSettlementItem): boolean {
  return outingStore.settlementHistory.some(
    (s) =>
      s.status === 'rejected' &&
      s.fromMemberId === suggestion.fromMemberId &&
      s.toMemberId === suggestion.toMemberId,
  )
}

async function handleSettlementDecision(
  settlementId: string,
  decision: 'confirmed' | 'rejected',
  fromName: string,
  toName: string,
  amountPaise: number,
) {
  try {
    confirmingSettlementId.value = settlementId
    await outingStore.confirmSettlement(props.outingId, settlementId, decision)
    toast.add({
      title:
        decision === 'confirmed'
          ? 'Payment Confirmed by Receiver!'
          : 'Payment Marked as Not Received',
      description:
        decision === 'confirmed'
          ? `${toName} confirmed receiving ${formatMoney(amountPaise)} from ${fromName}.`
          : `Declined pending payment of ${formatMoney(amountPaise)} from ${fromName}.`,
      variant: decision === 'confirmed' ? 'success' : 'warning',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not update payment status',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    confirmingSettlementId.value = null
  }
}

const settleForm = reactive({
  fromMemberId: '',
  toMemberId: '',
  amountRupees: 0,
  paymentMethod: 'upi' as 'upi' | 'cash' | 'bank' | 'other',
  note: '',
  toMemberUpiId: '' as string | null | undefined,
  toMemberName: '',
})

const paymentMethods = [
  { value: 'upi', label: 'UPI (GPay / PhonePe)', icon: 'smartphone' },
  { value: 'cash', label: 'Cash', icon: 'banknote' },
  { value: 'bank', label: 'Bank Transfer', icon: 'landmark' },
  { value: 'other', label: 'Other', icon: 'wallet' },
] as const

function formatMoney(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: outingStore.currentOuting?.currency || 'INR',
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100)
}

function openSettleModalForSuggestion(suggestion: SuggestedSettlementItem) {
  if (!canInitiateSettlement(suggestion.fromMemberId)) return
  settleForm.fromMemberId = suggestion.fromMemberId
  settleForm.toMemberId = suggestion.toMemberId
  settleForm.amountRupees = Number((suggestion.amount / 100).toFixed(2))
  settleForm.paymentMethod = 'upi'
  settleForm.note = ''
  settleForm.toMemberUpiId = suggestion.toMemberUpiId
  settleForm.toMemberName = suggestion.toMemberName
  isSettleModalOpen.value = true
}

function openCustomSettleModal() {
  const members = outingStore.joinedMembers
  if (members.length < 2) return
  settleForm.fromMemberId = outingStore.myMember?.id || members[0]!.id
  settleForm.toMemberId =
    members.find((m) => m.id !== settleForm.fromMemberId)?.id || members[1]!.id
  settleForm.amountRupees = 0
  settleForm.paymentMethod = 'upi'
  settleForm.note = ''
  const target = members.find((m) => m.id === settleForm.toMemberId)
  settleForm.toMemberUpiId = target?.upiId
  settleForm.toMemberName = target?.displayName || ''
  isSettleModalOpen.value = true
}

const upiDeepLink = computed(() => {
  if (!settleForm.toMemberUpiId || settleForm.amountRupees <= 0) return null
  const params = new URLSearchParams({
    pa: settleForm.toMemberUpiId,
    pn: settleForm.toMemberName || 'Friend',
    am: String(settleForm.amountRupees),
    cu: outingStore.currentOuting?.currency || 'INR',
    tn: `SquadSplit: ${outingStore.currentOuting?.title || 'Trip Settlement'}`,
  })
  return `upi://pay?${params.toString()}`
})

async function handleRecordSettlement() {
  const amountPaise = Math.round((Number(settleForm.amountRupees) || 0) * 100)
  if (amountPaise <= 0) {
    toast.add({
      title: 'Invalid Amount',
      description: 'Please enter a valid settlement amount greater than 0.',
      variant: 'warning',
    })
    return
  }

  try {
    isRecording.value = true
    const created = await outingStore.recordSettlement(props.outingId, {
      fromMemberId: settleForm.fromMemberId,
      toMemberId: settleForm.toMemberId,
      amount: amountPaise,
      paymentMethod: settleForm.paymentMethod,
      note: settleForm.note,
    })

    const receiverName =
      outingStore.memberNameMap.get(settleForm.toMemberId) || 'the receiver'
    isSettleModalOpen.value = false

    if (created.status === 'pending_confirmation') {
      toast.add({
        title: 'Payment Sent • Awaiting Receiver Confirmation',
        description: `Marked ${formatMoney(amountPaise)} as sent. ${receiverName} can now confirm receipt.`,
        variant: 'warning',
      })
    } else {
      toast.add({
        title: 'Settlement Confirmed!',
        description: `Marked ${formatMoney(amountPaise)} as received.`,
        variant: 'success',
      })
    }
  } catch (err: any) {
    toast.add({
      title: 'Could not record settlement',
      description: err?.data?.statusMessage || err?.message || 'Check your inputs.',
      variant: 'destructive',
    })
  } finally {
    isRecording.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- 1. Simplified "Who Owes Whom" Action Cards (with Inline Confirmation Status in the Same Button Position) -->
    <Card>
      <CardHeader>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle class="text-base font-bold flex items-center gap-2">
              <LucideIcon name="arrow-left-right" class="w-5 h-5 text-primary" />
              Simplified Settlements ("Who Owes Whom")
            </CardTitle>
            <CardDescription class="mt-1">
              Smart debt simplification reduces group payments to the minimum number of transfers.
            </CardDescription>
          </div>

          <Button
            size="xs"
            variant="secondary"
            icon="plus"
            @click="openCustomSettleModal"
          >
            Record Custom Payment
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        <!-- Empty State (Only when 0 pending suggestions AND 0 confirmed/pending settlements exist) -->
        <div
          v-if="
            outingStore.suggestedSettlements.length === 0 &&
            confirmedSettlementsHistory.length === 0 &&
            pendingConfirmations.length === 0
          "
          class="text-center py-8 space-y-2"
        >
          <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
            <LucideIcon name="check-check" class="w-6 h-6" />
          </div>
          <h4 class="text-base font-semibold">Everyone is all settled up!</h4>
          <p class="text-xs text-muted-foreground">
            No pending dues between members right now.
          </p>
        </div>

        <!-- Unified Simplified Settlements List (Unpaid, Pending Confirmation, and Confirmed in the same list & button position) -->
        <div v-else class="space-y-2.5">
          <!-- A. Active / Pending Transfers -->
          <div
            v-for="(item, idx) in outingStore.suggestedSettlements"
            :key="`suggested-${item.fromMemberId}-${item.toMemberId}-${idx}`"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border bg-background/80 shadow-xs transition-colors"
            :class="
              getPendingSettlementForSuggestion(item)
                ? 'border-amber-500/40 bg-amber-500/[0.03]'
                : 'border-border'
            "
          >
            <div class="flex flex-wrap items-center gap-3">
              <div class="flex items-center gap-2 text-sm font-semibold">
                <span class="rounded-lg bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/30 text-rose-500 dark:text-rose-400 px-2.5 py-1 text-xs font-bold">
                  {{ item.fromMemberName }}
                </span>
                <span class="text-xs text-muted-foreground font-medium flex items-center gap-1">
                  pays <LucideIcon name="arrow-right" class="w-3.5 h-3.5 text-dimmed" />
                </span>
                <span class="rounded-lg bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 dark:text-emerald-400 px-2.5 py-1 text-xs font-bold">
                  {{ item.toMemberName }}
                </span>
              </div>
              <span class="font-mono font-black text-sm text-foreground">
                {{ formatMoney(item.amount) }}
              </span>
              <Badge
                v-if="getPendingSettlementForSuggestion(item)"
                variant="outline"
                class="uppercase text-[10px]"
              >
                {{ getPendingSettlementForSuggestion(item)!.paymentMethod }}
              </Badge>
            </div>

            <!-- Right Action / Confirmation Status Slot (Same Position as Settle Up Button) -->
            <div class="flex flex-wrap items-center gap-2">
              <template v-if="getPendingSettlementForSuggestion(item)">
                <!-- Receiver View: Status + Confirm / Decline in the same position -->
                <template v-if="canConfirmSettlement(item.toMemberId, item.fromMemberId)">
                  <span class="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    <LucideIcon name="clock" class="w-3 h-3" />
                    <span>Pending Confirmation</span>
                  </span>
                  <Button
                    size="xs"
                    variant="success"
                    icon="check-circle-2"
                    class="font-semibold shadow-xs"
                    :loading="confirmingSettlementId === getPendingSettlementForSuggestion(item)!.id"
                    @click="
                      handleSettlementDecision(
                        getPendingSettlementForSuggestion(item)!.id,
                        'confirmed',
                        item.fromMemberName,
                        item.toMemberName,
                        getPendingSettlementForSuggestion(item)!.amount,
                      )
                    "
                  >
                    Confirm {{ formatMoney(getPendingSettlementForSuggestion(item)!.amount) }}
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    icon="x"
                    class="text-destructive border-destructive/30 hover:bg-destructive/10"
                    :disabled="confirmingSettlementId === getPendingSettlementForSuggestion(item)!.id"
                    @click="
                      handleSettlementDecision(
                        getPendingSettlementForSuggestion(item)!.id,
                        'rejected',
                        item.fromMemberName,
                        item.toMemberName,
                        getPendingSettlementForSuggestion(item)!.amount,
                      )
                    "
                  >
                    Decline
                  </Button>
                </template>

                <!-- Sender / Other Member View: Button-sized Pending Confirmation status pill in the exact same position -->
                <div
                  v-else
                  class="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 shadow-2xs"
                >
                  <LucideIcon name="clock" class="w-3.5 h-3.5" />
                  <span>
                    Pending Confirmation • {{ formatMoney(getPendingSettlementForSuggestion(item)!.amount) }}
                  </span>
                </div>
              </template>

              <!-- Unpaid (or Previously Declined) View: Settle Up Button -->
              <template v-else>
                <span
                  v-if="wasRecentlyRejected(item)"
                  class="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400"
                >
                  <LucideIcon name="x-circle" class="w-3 h-3" />
                  <span>Declined</span>
                </span>
                <Button
                  size="xs"
                  :variant="canInitiateSettlement(item.fromMemberId) ? 'default' : 'secondary'"
                  icon="check-circle-2"
                  class="font-semibold shadow-xs"
                  :class="
                    !canInitiateSettlement(item.fromMemberId)
                      ? 'opacity-55 cursor-not-allowed'
                      : ''
                  "
                  :disabled="!canInitiateSettlement(item.fromMemberId)"
                  :title="
                    canInitiateSettlement(item.fromMemberId)
                      ? `Settle ${formatMoney(item.amount)} to ${item.toMemberName}`
                      : `Only ${item.fromMemberName} can initiate this payment`
                  "
                  @click="openSettleModalForSuggestion(item)"
                >
                  Settle Up {{ formatMoney(item.amount) }}
                </Button>
              </template>
            </div>
          </div>

          <!-- B. Confirmed Settlements Displayed in the Same Simplified Settlements List & Button Position -->
          <div
            v-for="stl in confirmedSettlementsHistory"
            :key="`confirmed-${stl.id}`"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.03] shadow-xs"
          >
            <div class="flex flex-wrap items-center gap-3">
              <div class="flex items-center gap-2 text-sm font-semibold">
                <span class="rounded-lg bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/30 text-rose-500 dark:text-rose-400 px-2.5 py-1 text-xs font-bold">
                  {{ outingStore.memberNameMap.get(stl.fromMemberId) || 'Member' }}
                </span>
                <span class="text-xs text-muted-foreground font-medium flex items-center gap-1">
                  paid <LucideIcon name="arrow-right" class="w-3.5 h-3.5 text-dimmed" />
                </span>
                <span class="rounded-lg bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 dark:text-emerald-400 px-2.5 py-1 text-xs font-bold">
                  {{ outingStore.memberNameMap.get(stl.toMemberId) || 'Member' }}
                </span>
              </div>
              <span class="font-mono font-black text-sm text-foreground">
                {{ formatMoney(stl.amount) }}
              </span>
              <Badge variant="outline" class="uppercase text-[10px]">
                {{ stl.paymentMethod }}
              </Badge>
            </div>

            <!-- Right Status Slot (Same Position as Settle Up Button) -->
            <div class="flex items-center gap-2">
              <div
                class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 shadow-2xs"
              >
                <LucideIcon name="check-circle-2" class="w-3.5 h-3.5" />
                <span>Confirmed • {{ formatMoney(stl.amount) }}</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- 2. Individual Member Net Balance Summary Cards -->
    <Card>
      <CardHeader>
        <CardTitle class="text-base font-bold flex items-center gap-2">
          <LucideIcon name="scale" class="w-5 h-5 text-primary" />
          Individual Member Standings
        </CardTitle>
      </CardHeader>

      <CardContent>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div
            v-for="m in outingStore.memberBalances"
            :key="m.memberId"
            class="rounded-xl border border-border p-4 space-y-2.5"
          >
            <div class="flex items-center justify-between">
              <span class="font-semibold text-sm">
                {{ m.displayName }}
                <span
                  v-if="m.memberId === outingStore.myMember?.id"
                  class="text-xs text-primary"
                >
                  (You)
                </span>
              </span>

              <Badge
                :variant="
                  m.netBalance > 0
                    ? 'success'
                    : m.netBalance < 0
                      ? 'destructive'
                      : 'secondary'
                "
              >
                <template v-if="m.netBalance > 0">
                  Gets back {{ formatMoney(m.netBalance) }}
                </template>
                <template v-else-if="m.netBalance < 0">
                  Owes {{ formatMoney(Math.abs(m.netBalance)) }}
                </template>
                <template v-else>Settled (₹0)</template>
              </Badge>
            </div>

            <div class="grid grid-cols-2 gap-2 pt-2 border-t border-border text-xs">
              <div>
                <span class="text-muted-foreground block">Total Paid</span>
                <span class="font-semibold">{{ formatMoney(m.totalPaid) }}</span>
              </div>
              <div>
                <span class="text-muted-foreground block">Total Share</span>
                <span class="font-semibold">{{ formatMoney(m.totalShare) }}</span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- 3. Completed Settlement History Log -->
    <Card v-if="confirmedSettlementsHistory.length > 0">
      <CardHeader>
        <CardTitle class="text-base font-bold flex items-center gap-2">
          <LucideIcon name="history" class="w-5 h-5 text-primary" />
          Confirmed Settlements ({{ confirmedSettlementsHistory.length }})
        </CardTitle>
      </CardHeader>

      <CardContent>
        <div class="divide-y divide-border text-xs">
          <div
            v-for="stl in confirmedSettlementsHistory"
            :key="stl.id"
            class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
          >
            <div class="flex items-center gap-2">
              <LucideIcon name="check-circle-2" class="w-4 h-4 text-emerald-500" />
              <span>
                <strong>{{ outingStore.memberNameMap.get(stl.fromMemberId) || 'Member' }}</strong>
                paid
                <strong>{{ outingStore.memberNameMap.get(stl.toMemberId) || 'Member' }}</strong>
              </span>
              <Badge variant="outline" class="uppercase text-[10px]">
                {{ stl.paymentMethod }}
              </Badge>
              <Badge variant="success" class="text-[10px] px-1.5 py-0">
                Confirmed
              </Badge>
              <span v-if="stl.note" class="text-muted-foreground italic">("{{ stl.note }}")</span>
            </div>
            <span class="font-mono font-bold text-emerald-500">
              {{ formatMoney(stl.amount) }}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- Record Settlement Dialog -->
    <Dialog v-model:open="isSettleModalOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record Debt Settlement</DialogTitle>
          <DialogDescription>
            Log a payment between two group members.
          </DialogDescription>
        </DialogHeader>

        <form class="space-y-4" @submit.prevent="handleRecordSettlement">
          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <Label>Who Paid?</Label>
              <select
                v-model="settleForm.fromMemberId"
                :disabled="allowedPayerMembers.length <= 1"
                class="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option
                  v-for="m in allowedPayerMembers"
                  :key="m.id"
                  :value="m.id"
                >
                  {{ m.displayName }}
                </option>
              </select>
            </div>

            <div class="space-y-1.5">
              <Label>Paid To Whom?</Label>
              <select
                v-model="settleForm.toMemberId"
                class="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                <option
                  v-for="m in outingStore.joinedMembers"
                  :key="m.id"
                  :value="m.id"
                >
                  {{ m.displayName }}
                </option>
              </select>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label required>Amount Settled (₹)</Label>
            <Input
              v-model.number="settleForm.amountRupees"
              type="number"
              step="0.01"
              min="1"
              icon="indian-rupee"
              class="w-full font-semibold"
              required
            />
          </div>

          <div class="space-y-1.5">
            <Label>Payment Method</Label>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="pm in paymentMethods"
                :key="pm.value"
                type="button"
                class="flex items-center gap-2 rounded-lg border p-2.5 text-xs font-medium transition cursor-pointer"
                :class="
                  settleForm.paymentMethod === pm.value
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border'
                "
                @click="settleForm.paymentMethod = pm.value"
              >
                <LucideIcon :name="pm.icon" class="w-4 h-4" />
                <span>{{ pm.label }}</span>
              </button>
            </div>
          </div>

          <!-- Quick Pay via UPI App Deep Link (if recipient has UPI ID) -->
          <div v-if="upiDeepLink" class="rounded-xl bg-accent/50 p-3 space-y-2">
            <p class="text-xs text-muted-foreground">
              Recipient UPI ID: <strong>{{ settleForm.toMemberUpiId }}</strong>
            </p>
            <Button
              :to="upiDeepLink"
              external
              variant="success"
              block
              size="sm"
              icon="smartphone"
            >
              Open UPI App to Pay ₹{{ settleForm.amountRupees }}
            </Button>
          </div>

          <div class="space-y-1.5">
            <Label>Note (Optional)</Label>
            <Input
              v-model="settleForm.note"
              placeholder="e.g. Paid via Google Pay"
              class="w-full"
            />
          </div>

          <div class="pt-2 space-y-1.5">
            <Button
              type="submit"
              variant="default"
              block
              size="lg"
              icon="check"
              :loading="isRecording"
            >
              {{
                outingStore.myMember?.id === settleForm.toMemberId
                  ? 'Confirm Payment Received'
                  : 'Mark as Sent (Request Receiver Confirmation)'
              }}
            </Button>
            <p
              v-if="outingStore.myMember?.id !== settleForm.toMemberId"
              class="text-[11px] text-center text-muted-foreground"
            >
              The receiver will be asked to confirm receipt before the debt is marked settled.
            </p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
