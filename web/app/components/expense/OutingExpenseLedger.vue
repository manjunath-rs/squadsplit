<script setup lang="ts">
import type { ExpenseRecord } from '../../stores/outing'
import { isOutingPlanExpired } from '~~/shared/utils/outingExpiration'
import {
  buildPayerFilterOptions,
  calculatePayerTotalPaise,
  filterExpenses,
} from '~~/shared/utils/expenseFilter'

const props = defineProps<{
  outingId: string
}>()

const outingStore = useOutingStore()
const toast = useToast()

const isAddModalOpen = ref(false)
const editingExpense = ref<ExpenseRecord | null>(null)
const selectedCategory = ref<string>('all')
const selectedPayerId = ref<string>('all')
const deletingId = ref<string | null>(null)
const expenseToDelete = ref<ExpenseRecord | null>(null)
const isDeleteConfirmOpen = ref(false)

watch(isAddModalOpen, (open) => {
  if (!open) {
    editingExpense.value = null
  }
})

const isExpensesLocked = computed(() => {
  const status = outingStore.currentOuting?.status
  if (status === 'completed') return true
  return outingStore.settlementHistory.some(
    (s) => (s.status || 'confirmed') !== 'rejected',
  )
})

const isPlanExpired = computed(() =>
  isOutingPlanExpired(outingStore.currentOuting, {
    hasExpenses: outingStore.expenses.length > 0,
  }),
)

watch(
  isPlanExpired,
  (expired) => {
    if (expired && isAddModalOpen.value) {
      isAddModalOpen.value = false
    }
  },
  { immediate: true },
)

function canEditExpense(expense: ExpenseRecord): boolean {
  if (isExpensesLocked.value) return false
  const myId = outingStore.myMember?.id
  if (!myId) return false
  const isPayer = expense.payers.some((p) => p.memberId === myId)
  return expense.createdByMemberId === myId || isPayer || outingStore.isOrganizer
}

function canDeleteExpense(expense: ExpenseRecord): boolean {
  if (isExpensesLocked.value) return false
  const myId = outingStore.myMember?.id
  if (!myId || expense.createdByMemberId !== myId) return false
  return (
    expense.payers.length > 0 &&
    expense.payers.every((p) => p.memberId === myId)
  )
}

function promptDeleteExpense(expense: ExpenseRecord) {
  if (!canDeleteExpense(expense)) return
  expenseToDelete.value = expense
  isDeleteConfirmOpen.value = true
}

function openAddExpenseModal() {
  if (isPlanExpired.value) return
  editingExpense.value = null
  isAddModalOpen.value = true
}

function openEditExpenseModal(expense: ExpenseRecord) {
  if (!canEditExpense(expense)) return
  editingExpense.value = expense
  isAddModalOpen.value = true
}

const categoryMeta: Record<string, { label: string; icon: string; color: string }> = {
  food: { label: 'Food & Dining', icon: 'utensils', color: 'bg-amber-500/15 text-amber-500 dark:text-amber-400 border border-amber-500/25' },
  drinks: { label: 'Drinks & Bar', icon: 'wine', color: 'bg-purple-500/15 text-purple-500 dark:text-purple-400 border border-purple-500/25' },
  travel: { label: 'Travel & Cab', icon: 'car', color: 'bg-sky-500/15 text-sky-500 dark:text-sky-400 border border-sky-500/25' },
  stay: { label: 'Stay & Hotel', icon: 'bed-double', color: 'bg-indigo-500/15 text-indigo-500 dark:text-indigo-400 border border-indigo-500/25' },
  tickets: { label: 'Tickets & Entry', icon: 'ticket', color: 'bg-rose-500/15 text-rose-500 dark:text-rose-400 border border-rose-500/25' },
  misc: { label: 'Misc', icon: 'receipt', color: 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/25' },
}

const payerFilterOptions = computed(() =>
  buildPayerFilterOptions(
    outingStore.joinedMembers,
    outingStore.expenses,
    outingStore.myMember?.id,
  ),
)

watch(
  payerFilterOptions,
  (options) => {
    if (
      selectedPayerId.value !== 'all' &&
      !options.some((o) => o.memberId === selectedPayerId.value)
    ) {
      selectedPayerId.value = 'all'
    }
  },
)

const selectedPayerOption = computed(
  () =>
    payerFilterOptions.value.find((o) => o.memberId === selectedPayerId.value) ||
    null,
)

const hasActiveFilters = computed(
  () => selectedCategory.value !== 'all' || selectedPayerId.value !== 'all',
)

const filteredExpenses = computed(() =>
  filterExpenses(outingStore.expenses, {
    category: selectedCategory.value,
    payerMemberId: selectedPayerId.value,
  }),
)

const selectedPayerTotalPaise = computed(() =>
  calculatePayerTotalPaise(filteredExpenses.value, selectedPayerId.value),
)

function resetFilters() {
  selectedCategory.value = 'all'
  selectedPayerId.value = 'all'
}

function formatMoney(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: outingStore.currentOuting?.currency || 'INR',
    maximumFractionDigits: 2,
  }).format((paise || 0) / 100)
}

function getPayerSummaryText(expense: ExpenseRecord): string {
  if (!expense.payers.length) return 'Unknown'
  if (expense.payers.length === 1) {
    const p = expense.payers[0]!
    const name = outingStore.memberNameMap.get(p.memberId) || 'Member'
    return `${name} paid ${formatMoney(p.amountPaid)}`
  }
  return `${expense.payers.length} members paid (${expense.payers
    .map(
      (p) =>
        `${outingStore.memberNameMap.get(p.memberId) || 'Member'}: ${formatMoney(p.amountPaid)}`,
    )
    .join(', ')})`
}

function getExpenseAddedByLabel(expense: ExpenseRecord): string | null {
  const creatorId = expense.createdByMemberId
  if (!creatorId) return null

  // Skip redundant label when the sole payer is the same person who logged the expense
  if (expense.payers.length === 1 && expense.payers[0]?.memberId === creatorId) {
    return null
  }

  const creatorName = outingStore.memberNameMap.get(creatorId) || 'Member'
  if (outingStore.myMember?.id && creatorId === outingStore.myMember.id) {
    return `You (${creatorName})`
  }
  return creatorName
}

function getMyPersonalStandingOnExpense(expense: ExpenseRecord) {
  const myId = outingStore.myMember?.id
  if (!myId) return { paid: 0, owed: 0, net: 0 }

  const paid = expense.payers
    .filter((p) => p.memberId === myId)
    .reduce((sum, p) => sum + p.amountPaid, 0)

  const owed = expense.splits
    .filter((s) => s.memberId === myId)
    .reduce((sum, s) => sum + s.amountOwed, 0)

  return {
    paid,
    owed,
    net: paid - owed,
  }
}

async function handleConfirmDeleteExpense() {
  if (!expenseToDelete.value) return
  const target = expenseToDelete.value
  try {
    deletingId.value = target.id
    await outingStore.deleteExpense(props.outingId, target.id)
    isDeleteConfirmOpen.value = false
    expenseToDelete.value = null
    toast.add({
      title: 'Expense Deleted',
      description: `Removed "${target.title}".`,
      variant: 'default',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not delete expense',
      description: err?.data?.statusMessage || err?.message || 'Permission denied.',
      variant: 'destructive',
    })
  } finally {
    deletingId.value = null
  }
}
</script>

<template>
  <div>
    <!-- Top Action Bar + Category Filter Pills (Stays stable in height for zero layout jump) -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
      <div
        v-if="outingStore.expenses.length > 0"
        class="order-2 sm:order-1 flex flex-wrap items-center gap-1.5 rounded-2xl bg-accent/50 p-1 text-xs"
      >
        <button
          type="button"
          class="rounded-xl px-3 py-1.5 font-semibold transition-all cursor-pointer"
          :class="
            selectedCategory === 'all'
              ? 'bg-background text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          "
          @click="selectedCategory = 'all'"
        >
          All ({{ outingStore.expenses.length }})
        </button>
        <button
          v-for="(meta, key) in categoryMeta"
          :key="key"
          type="button"
          class="rounded-xl px-2.5 py-1.5 font-medium transition-all flex items-center gap-1 cursor-pointer"
          :class="
            selectedCategory === key
              ? 'bg-background text-foreground shadow-xs font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          "
          @click="selectedCategory = key"
        >
          <LucideIcon :name="meta.icon" class="w-3.5 h-3.5" />
          <span>{{ meta.label.split(' ')[0] }}</span>
        </button>
      </div>
      <div v-else class="hidden sm:block" />

      <div class="order-1 sm:order-2 flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
        <Button
          :variant="isAddModalOpen ? 'outline' : 'default'"
          size="md"
          :icon="isPlanExpired ? 'lock' : isAddModalOpen ? 'x' : 'plus'"
          :disabled="isPlanExpired"
          :title="
            isPlanExpired
              ? 'Expenses are disabled for expired plans. Reschedule the outing date first.'
              : undefined
          "
          class="w-full sm:w-auto font-bold shadow-xs transition-all"
          @click="isAddModalOpen ? (isAddModalOpen = false) : openAddExpenseModal()"
        >
          {{
            isPlanExpired
              ? 'Expenses Disabled'
              : isAddModalOpen
                ? 'Close Expense Form'
                : 'Add New Expense'
          }}
        </Button>
      </div>
    </div>

    <!-- Inline Expense Composer Card (Smoothly animates 0fr <-> 1fr height) -->
    <ExpenseAddExpenseModal
      v-model:open="isAddModalOpen"
      :outing-id="outingId"
      :expense-to-edit="editingExpense"
    />

    <!-- Secondary Toolbar: Count/Total Summary + Paid-By Person Dropdown Filter -->
    <div
      v-if="outingStore.expenses.length > 0"
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4"
    >
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground font-medium">
        <span>
          Showing
          <strong class="text-foreground">{{ filteredExpenses.length }}</strong>
          <template v-if="hasActiveFilters">
            of {{ outingStore.expenses.length }}
          </template>
          {{ filteredExpenses.length === 1 ? 'expense' : 'expenses' }}
        </span>
        <span
          v-if="selectedPayerOption"
          class="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 font-semibold text-primary"
        >
          {{ selectedPayerOption.displayName }} paid {{ formatMoney(selectedPayerTotalPaise) }}
        </span>
        <button
          v-if="hasActiveFilters"
          type="button"
          class="text-primary hover:underline font-semibold cursor-pointer"
          @click="resetFilters"
        >
          Reset
        </button>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <label
          for="expense-payer-filter"
          class="text-xs font-semibold text-muted-foreground whitespace-nowrap"
        >
          Paid by:
        </label>
        <div class="relative flex-1 sm:flex-initial">
          <LucideIcon
            name="user"
            class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground"
          />
          <select
            id="expense-payer-filter"
            v-model="selectedPayerId"
            class="w-full sm:w-52 appearance-none rounded-xl border border-input bg-card pl-8 pr-8 py-1.5 text-xs font-semibold text-foreground shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <option value="all">
              All Payers ({{ outingStore.expenses.length }})
            </option>
            <option
              v-for="opt in payerFilterOptions"
              :key="opt.memberId"
              :value="opt.memberId"
            >
              {{ opt.displayName }}{{ opt.isMe ? ' (You)' : '' }} ({{ opt.paidCount }})
            </option>
          </select>
          <LucideIcon
            name="chevron-down"
            class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground"
          />
        </div>
      </div>
    </div>

    <!-- Empty State (Smoothly collapses while inline expense composer is open) -->
    <div
      v-if="filteredExpenses.length === 0"
      class="grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      :class="
        !isAddModalOpen
          ? 'grid-rows-[1fr] opacity-100'
          : 'grid-rows-[0fr] opacity-0 pointer-events-none'
      "
    >
      <div class="overflow-hidden min-h-0">
        <div class="rounded-3xl border border-dashed border-border bg-card/40 p-10 text-center space-y-4">
          <div
            class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
            :class="
              isPlanExpired && outingStore.expenses.length === 0
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'bg-primary/10 text-primary'
            "
          >
            <LucideIcon
              :name="
                outingStore.expenses.length > 0
                  ? 'filter-x'
                  : isPlanExpired
                    ? 'lock'
                    : 'receipt'
              "
              class="w-7 h-7"
            />
          </div>
          <div class="space-y-1.5 max-w-md mx-auto">
            <h3 class="text-base font-bold text-foreground">
              <template v-if="outingStore.expenses.length > 0 && hasActiveFilters">
                {{
                  selectedPayerOption
                    ? `No matching expenses paid by ${selectedPayerOption.displayName}`
                    : 'No expenses in this category'
                }}
              </template>
              <template v-else>
                {{ isPlanExpired ? 'Expenses disabled for expired plan' : 'No expenses logged yet' }}
              </template>
            </h3>
            <p class="text-xs text-muted-foreground leading-relaxed">
              <template v-if="outingStore.expenses.length > 0 && hasActiveFilters">
                Try choosing another person or category, or reset filters to view all {{ outingStore.expenses.length }} logged expenses.
              </template>
              <template v-else>
                {{
                  isPlanExpired
                    ? 'The planned date for this outing has passed. Reschedule the outing date to enable logging expenses.'
                    : 'Anyone in this outing can log bills for dinner, drinks, cabs, or hotel stays. Splits and debts calculate automatically.'
                }}
              </template>
            </p>
          </div>
          <div v-if="outingStore.expenses.length > 0 && hasActiveFilters" class="pt-2 flex justify-center">
            <Button
              variant="outline"
              icon="rotate-ccw"
              @click="resetFilters"
            >
              Show All Expenses
            </Button>
          </div>
          <div v-else-if="!isPlanExpired" class="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="default"
              icon="plus"
              @click="openAddExpenseModal()"
            >
              Log First Expense
            </Button>
          </div>
        </div>
      </div>
    </div>

    <!-- Chronological Expense Feed -->
    <div v-else class="space-y-3.5">
      <div
        v-for="exp in filteredExpenses"
        :key="exp.id"
        class="rounded-2xl border bg-card/90 p-4 sm:p-5 shadow-xs dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition-all duration-200"
        :class="
          isAddModalOpen && editingExpense?.id === exp.id
            ? 'border-primary/60 ring-1 ring-primary/25'
            : 'border-border hover:border-border'
        "
      >
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <!-- Left: Icon, Title, Payers & Split Breakdown -->
          <div class="flex items-start gap-3.5">
            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-xs"
              :class="categoryMeta[exp.category]?.color || 'bg-primary/10 text-primary'"
            >
              <LucideIcon
                :name="categoryMeta[exp.category]?.icon || 'receipt'"
                class="w-5 h-5"
              />
            </div>

            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="font-bold text-base text-foreground">{{ exp.title }}</h4>
                <Badge variant="outline" class="capitalize font-medium text-[11px]">
                  {{ exp.splitType }} split
                </Badge>
              </div>

              <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <p class="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <LucideIcon name="credit-card" class="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>{{ getPayerSummaryText(exp) }}</span>
                </p>
                <span
                  v-if="getExpenseAddedByLabel(exp)"
                  class="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                >
                  <LucideIcon name="user-pen" class="w-3 h-3 text-primary/80 shrink-0" />
                  <span>Added by <strong class="text-foreground">{{ getExpenseAddedByLabel(exp) }}</strong></span>
                </span>
              </div>

              <!-- Participant Shares Pills -->
              <div class="flex flex-wrap gap-1.5 pt-0.5">
                <span
                  v-for="s in exp.splits"
                  :key="s.id"
                  class="inline-flex items-center rounded-lg bg-accent/70 px-2 py-0.5 text-[11px] text-muted-foreground font-medium"
                >
                  {{ outingStore.memberNameMap.get(s.memberId) || 'Member' }}:
                  <strong class="ml-1 text-foreground">{{ formatMoney(s.amountOwed) }}</strong>
                </span>
              </div>

              <p v-if="exp.notes" class="text-xs text-muted-foreground italic pt-0.5">
                "{{ exp.notes }}"
              </p>
            </div>
          </div>

          <!-- Right: Total Bill, Personal Share & Delete Action -->
          <div class="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 border-t sm:border-t-0 pt-3 sm:pt-0 border-border/60">
            <div class="text-left sm:text-right space-y-0.5">
              <div class="text-xl font-black text-foreground">{{ formatMoney(exp.totalAmount) }}</div>

              <!-- Current User's Personal Share Badge -->
              <div class="text-xs">
                <template v-if="getMyPersonalStandingOnExpense(exp).net > 0">
                  <span class="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 font-bold text-emerald-600 dark:text-emerald-400">
                    +{{ formatMoney(getMyPersonalStandingOnExpense(exp).net) }} back
                  </span>
                </template>
                <template v-else-if="getMyPersonalStandingOnExpense(exp).owed > 0">
                  <span class="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 font-bold text-amber-600 dark:text-amber-400">
                    You owe: {{ formatMoney(getMyPersonalStandingOnExpense(exp).owed) }}
                  </span>
                </template>
                <template v-else>
                  <span class="text-muted-foreground text-[11px]">Not involved</span>
                </template>
              </div>
            </div>

            <div
              v-if="canEditExpense(exp) || canDeleteExpense(exp)"
              class="flex items-center gap-1.5"
            >
              <Button
                v-if="canEditExpense(exp)"
                size="xs"
                variant="outline"
                icon="pencil"
                class="font-semibold text-foreground hover:border-primary/50 hover:text-primary"
                title="Edit expense"
                @click="openEditExpenseModal(exp)"
              >
                Edit
              </Button>
              <Button
                v-if="canDeleteExpense(exp)"
                size="xs"
                variant="ghost"
                icon="trash-2"
                class="text-muted-foreground hover:text-destructive"
                :loading="deletingId === exp.id"
                title="Delete your logged expense"
                @click="promptDeleteExpense(exp)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Delete Expense Confirmation Dialog -->
    <Dialog v-model:open="isDeleteConfirmOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-2 text-destructive">
            <LucideIcon name="alert-triangle" class="w-5 h-5" />
            <span>Delete This Expense?</span>
          </DialogTitle>
          <DialogDescription>
            Are you sure you want to delete
            <strong class="text-foreground">"{{ expenseToDelete?.title }}"</strong>
            <template v-if="expenseToDelete">
              ({{ formatMoney(expenseToDelete.totalAmount) }})
            </template>?
            This will recalculate all group member balances.
          </DialogDescription>
        </DialogHeader>

        <div class="flex justify-end gap-2 pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            :disabled="Boolean(deletingId)"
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
            :loading="Boolean(deletingId)"
            @click="handleConfirmDeleteExpense"
          >
            Yes, Delete Expense
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
