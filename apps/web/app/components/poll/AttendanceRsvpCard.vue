<script setup lang="ts">
const props = defineProps<{
  outingId: string
}>()

const outingStore = useOutingStore()
const toast = useToast()
const isUpdating = ref(false)

const goingMembers = computed(() =>
  outingStore.joinedMembers.filter((m) => m.rsvpStatus === 'going'),
)
const maybeMembers = computed(() =>
  outingStore.joinedMembers.filter((m) => m.rsvpStatus === 'maybe'),
)
const notGoingMembers = computed(() =>
  outingStore.joinedMembers.filter((m) => m.rsvpStatus === 'not_going'),
)
const pendingMembers = computed(() =>
  outingStore.joinedMembers.filter((m) => m.rsvpStatus === 'pending'),
)

async function handleSelectRsvp(status: 'going' | 'maybe' | 'not_going') {
  if (!outingStore.myMember) return
  isUpdating.value = true
  try {
    await outingStore.updateMember(props.outingId, outingStore.myMember.id, {
      rsvpStatus: status,
    })

    // Also sync with the default RSVP poll if one exists
    const rsvpPoll = outingStore.polls.find((p) => p.pollType === 'rsvp' && !p.isClosed)
    if (rsvpPoll) {
      const matchingOption = rsvpPoll.options.find((o) => {
        const label = o.label.toLowerCase()
        if (status === 'going') return label === 'going'
        if (status === 'maybe') return label === 'maybe'
        if (status === 'not_going') return label.includes('not going')
        return false
      })
      if (matchingOption) {
        await outingStore.voteOnPoll(rsvpPoll.id, [matchingOption.id])
      }
    }

    toast.add({
      title: 'Attendance Updated!',
      description: `You marked yourself as ${status.replace('_', ' ').toUpperCase()}.`,
      variant: 'success',
    })
  } finally {
    isUpdating.value = false
  }
}
</script>

<template>
  <Card>
    <CardHeader>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle class="text-base font-semibold flex items-center gap-2">
            <LucideIcon name="users-round" class="w-4 h-4 text-primary" />
            Attendance Poll — Who All Are Joining?
          </CardTitle>
          <CardDescription class="mt-1">
            Members marked <strong>Going</strong> are automatically included in group expense splits.
          </CardDescription>
        </div>

        <!-- Participant Tally Badges -->
        <div class="flex flex-wrap items-center gap-1.5">
          <Badge variant="success">
            Going: {{ goingMembers.length }}
          </Badge>
          <Badge variant="warning">
            Maybe: {{ maybeMembers.length }}
          </Badge>
          <Badge variant="destructive">
            Not Going: {{ notGoingMembers.length }}
          </Badge>
          <Badge v-if="pendingMembers.length > 0" variant="outline">
            Pending: {{ pendingMembers.length }}
          </Badge>
        </div>
      </div>
    </CardHeader>

    <CardContent class="space-y-5">
      <!-- Current User RSVP Voting Buttons -->
      <div v-if="outingStore.myMember" class="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          :disabled="isUpdating"
          class="flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3.5 text-xs font-bold transition-all cursor-pointer"
          :class="
            outingStore.myMember.rsvpStatus === 'going'
              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shadow-md shadow-emerald-500/15'
              : 'border-border bg-background/70 hover:bg-accent/60 text-muted-foreground hover:text-foreground'
          "
          @click="handleSelectRsvp('going')"
        >
          <LucideIcon name="check-circle-2" class="w-5 h-5 text-emerald-500" />
          <span>I'm Going ({{ goingMembers.length }})</span>
        </button>

        <button
          type="button"
          :disabled="isUpdating"
          class="flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3.5 text-xs font-bold transition-all cursor-pointer"
          :class="
            outingStore.myMember.rsvpStatus === 'maybe'
              ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400 shadow-md shadow-amber-500/15'
              : 'border-border bg-background/70 hover:bg-accent/60 text-muted-foreground hover:text-foreground'
          "
          @click="handleSelectRsvp('maybe')"
        >
          <LucideIcon name="help-circle" class="w-5 h-5 text-amber-500" />
          <span>Maybe ({{ maybeMembers.length }})</span>
        </button>

        <button
          type="button"
          :disabled="isUpdating"
          class="flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3.5 text-xs font-bold transition-all cursor-pointer"
          :class="
            outingStore.myMember.rsvpStatus === 'not_going'
              ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400 shadow-md shadow-rose-500/15'
              : 'border-border bg-background/70 hover:bg-accent/60 text-muted-foreground hover:text-foreground'
          "
          @click="handleSelectRsvp('not_going')"
        >
          <LucideIcon name="x-circle" class="w-5 h-5 text-rose-500" />
          <span>Can't Go ({{ notGoingMembers.length }})</span>
        </button>
      </div>

      <!-- Breakdown of Who Voted What -->
      <div class="grid sm:grid-cols-3 gap-3 pt-3 border-t border-border/70 text-xs">
        <div class="rounded-xl border border-border bg-background/70 p-3.5 space-y-2 shadow-xs">
          <div class="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <LucideIcon name="check" class="w-3.5 h-3.5" />
            <span>Confirmed Going ({{ goingMembers.length }})</span>
          </div>
          <div v-if="goingMembers.length" class="flex flex-wrap gap-1.5">
            <Badge
              v-for="m in goingMembers"
              :key="m.id"
              variant="secondary"
              class="font-medium"
            >
              {{ m.displayName }}
            </Badge>
          </div>
          <p v-else class="text-muted-foreground">No one confirmed yet</p>
        </div>

        <div class="rounded-xl border border-border bg-background/70 p-3.5 space-y-2 shadow-xs">
          <div class="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
            <LucideIcon name="clock" class="w-3.5 h-3.5" />
            <span>Maybe ({{ maybeMembers.length }})</span>
          </div>
          <div v-if="maybeMembers.length" class="flex flex-wrap gap-1.5">
            <Badge
              v-for="m in maybeMembers"
              :key="m.id"
              variant="secondary"
              class="font-medium"
            >
              {{ m.displayName }}
            </Badge>
          </div>
          <p v-else class="text-muted-foreground">None</p>
        </div>

        <div class="rounded-xl border border-border bg-background/70 p-3.5 space-y-2 shadow-xs">
          <div class="font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <LucideIcon name="x" class="w-3.5 h-3.5" />
            <span>Not Going ({{ notGoingMembers.length }})</span>
          </div>
          <div v-if="notGoingMembers.length" class="flex flex-wrap gap-1.5">
            <Badge
              v-for="m in notGoingMembers"
              :key="m.id"
              variant="secondary"
              class="font-medium"
            >
              {{ m.displayName }}
            </Badge>
          </div>
          <p v-else class="text-muted-foreground">None</p>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
