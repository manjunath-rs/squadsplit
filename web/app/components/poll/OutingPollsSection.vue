<script setup lang="ts">
import type { PollItem } from '../../stores/outing'

const props = defineProps<{
  outingId: string
}>()

const outingStore = useOutingStore()
const toast = useToast()

const isCreateModalOpen = ref(false)
const isSubmittingPoll = ref(false)
const votingPollId = ref<string | null>(null)
const newOptionInputs = reactive<Record<string, string>>({})

const pollForm = reactive({
  title: '',
  pollType: 'venue' as 'venue' | 'date' | 'custom',
  allowMultiple: true,
  options: ['', ''],
})

// Filter out the default RSVP poll because AttendanceRsvpCard renders that prominently
const customPolls = computed(() =>
  outingStore.polls.filter((p) => p.pollType !== 'rsvp'),
)

function addFormOption() {
  if (pollForm.options.length < 15) {
    pollForm.options.push('')
  }
}

function removeFormOption(index: number) {
  if (pollForm.options.length > 2) {
    pollForm.options.splice(index, 1)
  }
}

async function handleCreatePoll() {
  try {
    isSubmittingPoll.value = true
    const cleanOptions = pollForm.options.map((o) => o.trim()).filter(Boolean)
    if (cleanOptions.length < 2) {
      toast.add({
        title: 'Add at least 2 options',
        description: 'A poll needs at least two choices for friends to vote on.',
        variant: 'warning',
      })
      return
    }

    await outingStore.createPoll(props.outingId, {
      title: pollForm.title,
      pollType: pollForm.pollType,
      allowMultiple: pollForm.allowMultiple,
      options: cleanOptions,
    })

    pollForm.title = ''
    pollForm.options = ['', '']
    isCreateModalOpen.value = false

    toast.add({
      title: 'Poll Created!',
      description: 'Friends can now vote on your poll.',
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not create poll',
      description: err?.data?.statusMessage || err?.message || 'Check your poll details.',
      variant: 'destructive',
    })
  } finally {
    isSubmittingPoll.value = false
  }
}

function hasMyVote(poll: PollItem, optionId: string): boolean {
  const myId = outingStore.myMember?.id
  if (!myId) return false
  const opt = poll.options.find((o) => o.id === optionId)
  return Boolean(opt?.votes.some((v) => v.memberId === myId))
}

function getMaxOptionVotes(poll: PollItem): number {
  return Math.max(0, ...poll.options.map((o) => o.votes.length))
}

function getOptionPercentage(poll: PollItem, count: number): number {
  const totalVoters = new Set(
    poll.options.flatMap((o) => o.votes.map((v) => v.memberId)),
  ).size
  if (!totalVoters) return 0
  return Math.round((count / totalVoters) * 100)
}

async function handleToggleVote(poll: PollItem, clickedOptionId: string) {
  if (poll.isClosed || !outingStore.myMember) return
  votingPollId.value = poll.id

  try {
    const myId = outingStore.myMember.id
    const currentSelectedIds = poll.options
      .filter((o) => o.votes.some((v) => v.memberId === myId))
      .map((o) => o.id)

    let nextIds: string[] = []

    if (poll.allowMultiple) {
      if (currentSelectedIds.includes(clickedOptionId)) {
        nextIds = currentSelectedIds.filter((id) => id !== clickedOptionId)
      } else {
        nextIds = [...currentSelectedIds, clickedOptionId]
      }
      // Ensure at least the clicked option if they uncheck their last one
      if (nextIds.length === 0) {
        nextIds = [clickedOptionId]
      }
    } else {
      nextIds = [clickedOptionId]
    }

    await outingStore.voteOnPoll(poll.id, nextIds)
  } catch (err: any) {
    toast.add({
      title: 'Vote failed',
      description: err?.data?.statusMessage || err?.message || 'Could not record vote.',
      variant: 'destructive',
    })
  } finally {
    votingPollId.value = null
  }
}

async function handleAddOptionToExistingPoll(poll: PollItem) {
  const label = (newOptionInputs[poll.id] || '').trim()
  if (!label) return
  await outingStore.updatePoll(poll.id, { newOptionLabel: label })
  newOptionInputs[poll.id] = ''
  toast.add({
    title: 'Option Added',
    description: `"${label}" added to poll.`,
    variant: 'success',
  })
}

async function handleToggleClosePoll(poll: PollItem) {
  const updated = await outingStore.updatePoll(poll.id, { isClosed: !poll.isClosed })
  toast.add({
    title: updated.isClosed ? 'Poll Locked' : 'Poll Reopened',
    description: updated.isClosed
      ? 'Final winner is highlighted!'
      : 'Members can vote again.',
    variant: 'success',
  })
}

const pollTypeIcon: Record<string, string> = {
  venue: 'utensils-crossed',
  date: 'calendar-clock',
  custom: 'list-checks',
}
</script>

<template>
  <div class="space-y-4">
    <!-- Section Header + Create Poll Button -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-base font-semibold flex items-center gap-2">
          <LucideIcon name="bar-chart-3" class="w-4 h-4 text-primary" />
          Venue, Date &amp; Decision Polls
        </h3>
        <p class="text-xs text-muted-foreground">
          Vote on which restaurant to visit, preferred weekend dates, or activities.
        </p>
      </div>

      <Button
        variant="default"
        size="sm"
        icon="plus"
        @click="isCreateModalOpen = true"
      >
        Create Poll
      </Button>
    </div>

    <!-- Empty State -->
    <Card v-if="customPolls.length === 0" class="text-center py-8 px-4">
      <div class="space-y-2 max-w-md mx-auto">
        <p class="text-sm font-medium">No venue or date polls yet</p>
        <p class="text-xs text-muted-foreground">
          Can't decide which restaurant or date works best for everyone? Create a quick poll for your friends to vote!
        </p>
        <div class="pt-1">
          <Button
            size="xs"
            variant="soft"
            icon="plus"
            @click="isCreateModalOpen = true"
          >
            Create First Poll
          </Button>
        </div>
      </div>
    </Card>

    <!-- Active & Closed Polls List -->
    <div v-else class="grid gap-4">
      <Card v-for="poll in customPolls" :key="poll.id">
        <CardHeader>
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="space-y-1">
              <div class="flex items-center gap-2">
                <Badge variant="default" class="capitalize">
                  <LucideIcon :name="pollTypeIcon[poll.pollType] || 'vote'" class="mr-1 w-3 h-3" />
                  {{ poll.pollType }} Poll
                </Badge>
                <Badge v-if="poll.allowMultiple" variant="outline">
                  Multiple Choice
                </Badge>
                <Badge v-if="poll.isClosed" variant="warning">
                  Closed / Finalized
                </Badge>
              </div>
              <CardTitle class="text-base font-bold pt-1">{{ poll.title }}</CardTitle>
            </div>

            <Button
              v-if="outingStore.isOrganizer || poll.createdByMemberId === outingStore.myMember?.id"
              size="xs"
              variant="ghost"
              :icon="poll.isClosed ? 'unlock' : 'lock'"
              @click="handleToggleClosePoll(poll)"
            >
              {{ poll.isClosed ? 'Reopen' : 'Lock Poll' }}
            </Button>
          </div>
        </CardHeader>

        <!-- Poll Options with Progress Bars & Winner Highlight -->
        <CardContent>
          <div class="space-y-2.5">
            <button
              v-for="opt in poll.options"
              :key="opt.id"
              type="button"
              :disabled="poll.isClosed || votingPollId === poll.id"
              class="w-full text-left rounded-xl border p-3.5 transition relative overflow-hidden cursor-pointer"
              :class="[
                hasMyVote(poll, opt.id)
                  ? 'border-primary bg-primary/10 shadow-xs'
                  : 'border-border bg-background/70 hover:bg-accent/60',
              ]"
              @click="handleToggleVote(poll, opt.id)"
            >
              <!-- Option Row Header -->
              <div class="flex items-center justify-between gap-2 text-sm">
                <div class="flex items-center gap-2 font-medium">
                  <LucideIcon
                    :name="
                      hasMyVote(poll, opt.id)
                        ? 'check-circle-2'
                        : 'circle'
                    "
                    class="w-4 h-4 shrink-0"
                    :class="hasMyVote(poll, opt.id) ? 'text-primary' : 'text-muted-foreground'"
                  />
                  <span class="text-foreground font-medium">{{ opt.label }}</span>

                  <!-- Leading / Winner Badge -->
                  <Badge
                    v-if="
                      opt.votes.length > 0 &&
                      opt.votes.length === getMaxOptionVotes(poll)
                    "
                    variant="success"
                    class="font-bold"
                  >
                    <LucideIcon name="trophy" class="w-3 h-3 mr-1" />
                    {{ poll.isClosed ? 'Winner' : 'Leading' }}
                  </Badge>
                </div>

                <span class="text-xs font-semibold text-muted-foreground">
                  {{ opt.votes.length }} vote{{ opt.votes.length === 1 ? '' : 's' }} ({{
                    getOptionPercentage(poll, opt.votes.length)
                  }}%)
                </span>
              </div>

              <!-- Visual Progress Bar -->
              <div class="mt-2.5 h-2 w-full rounded-full bg-accent/80 overflow-hidden">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  :class="
                    opt.votes.length > 0 && opt.votes.length === getMaxOptionVotes(poll)
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                      : 'bg-primary'
                  "
                  :style="{ width: `${getOptionPercentage(poll, opt.votes.length)}%` }"
                />
              </div>

              <!-- Voter Name Pills -->
              <div v-if="opt.votes.length > 0" class="mt-2 flex flex-wrap gap-1">
                <span
                  v-for="v in opt.votes"
                  :key="v.id"
                  class="inline-flex items-center rounded-md bg-card px-2 py-0.5 text-[11px] text-muted-foreground"
                >
                  {{ outingStore.memberNameMap.get(v.memberId) || 'Member' }}
                </span>
              </div>
            </button>
          </div>

          <!-- Suggest Another Option Input (when poll is open) -->
          <form
            v-if="!poll.isClosed"
            class="mt-4 pt-3 border-t border-border flex gap-2"
            @submit.prevent="handleAddOptionToExistingPoll(poll)"
          >
            <Input
              v-model="newOptionInputs[poll.id]"
              placeholder="Suggest another option (e.g. Truffles, Sunday 8 PM)..."
              size="sm"
              class="flex-1"
            />
            <Button type="submit" size="sm" variant="secondary" icon="plus">
              Add Option
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>

    <!-- Create Custom Poll Dialog -->
    <Dialog v-model:open="isCreateModalOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create a Group Decision Poll</DialogTitle>
          <DialogDescription>
            Ask your group to vote on venues, dates, or activities.
          </DialogDescription>
        </DialogHeader>

        <form class="space-y-4" @submit.prevent="handleCreatePoll">
          <div class="space-y-1.5">
            <Label>Poll Type</Label>
            <div class="grid grid-cols-3 gap-2">
              <button
                v-for="t in (['venue', 'date', 'custom'] as const)"
                :key="t"
                type="button"
                class="rounded-lg border py-2 text-xs font-semibold capitalize transition cursor-pointer"
                :class="
                  pollForm.pollType === t
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border'
                "
                @click="pollForm.pollType = t"
              >
                {{ t }}
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label required>Question / Title</Label>
            <Input
              v-model="pollForm.title"
              placeholder="e.g. Which restaurant should we book for Saturday?"
              class="w-full"
              required
            />
          </div>

          <div class="space-y-1.5">
            <Label>Options</Label>
            <div class="space-y-2">
              <div
                v-for="(_, index) in pollForm.options"
                :key="index"
                class="flex items-center gap-2"
              >
                <Input
                  v-model="pollForm.options[index]"
                  :placeholder="`Option ${index + 1}`"
                  class="flex-1"
                  required
                />
                <Button
                  v-if="pollForm.options.length > 2"
                  type="button"
                  variant="ghost"
                  icon="trash-2"
                  size="xs"
                  @click="removeFormOption(index)"
                />
              </div>
              <Button
                type="button"
                size="xs"
                variant="secondary"
                icon="plus"
                @click="addFormOption"
              >
                Add Another Option
              </Button>
            </div>
          </div>

          <div class="flex items-center justify-between rounded-lg bg-accent/50 px-3 py-2 text-xs">
            <span>Allow friends to vote for multiple options?</span>
            <input v-model="pollForm.allowMultiple" type="checkbox" class="h-4 w-4" />
          </div>

          <div class="pt-2">
            <Button
              type="submit"
              variant="default"
              block
              :loading="isSubmittingPoll"
            >
              Publish Poll
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
