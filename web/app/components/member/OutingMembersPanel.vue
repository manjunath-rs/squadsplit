<script setup lang="ts">
import QRCode from 'qrcode'
import { useClipboard } from '@vueuse/core'
import { addManualMemberSchema } from '~~/shared/schemas/outing'
import type { FrequentFriendItem } from '../../stores/outing'

const props = defineProps<{
  outingId: string
}>()

const outingStore = useOutingStore()
const toast = useToast()
const { copy, copied } = useClipboard()

const qrDataUrl = ref<string>('')
const isQrModalOpen = ref(false)
const isAddingMember = ref(false)
const activeFormTab = ref<'add_friend' | 'invite_link'>('add_friend')

const manualMemberForm = reactive({
  displayName: '',
  upiId: '',
  rsvpStatus: 'going' as const,
})

onMounted(async () => {
  await outingStore.fetchFrequentFriends()
})

// Frequent friends not yet added to this outing
const availableFrequentFriends = computed(() => {
  const existingNames = new Set(
    outingStore.joinedMembers.map((m) => m.displayName.trim().toLowerCase()),
  )
  return outingStore.frequentFriends.filter(
    (f) => !existingNames.has(f.displayName.trim().toLowerCase()),
  )
})

const inviteUrl = computed(() => {
  if (!outingStore.currentOuting?.inviteCode) return ''
  if (import.meta.client) {
    return `${window.location.origin}/join/${outingStore.currentOuting.inviteCode}`
  }
  return `/join/${outingStore.currentOuting.inviteCode}`
})

const whatsappShareUrl = computed(() => {
  if (!outingStore.currentOuting) return '#'
  const text = `Hey! Join our "${outingStore.currentOuting.title}" plan on SquadSplit to RSVP and split expenses: ${inviteUrl.value}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
})

async function openQrCodeModal() {
  if (!inviteUrl.value) return
  qrDataUrl.value = await QRCode.toDataURL(inviteUrl.value, {
    width: 260,
    margin: 2,
  })
  isQrModalOpen.value = true
}

async function handleCopyInvite() {
  await copy(inviteUrl.value)
  toast.add({
    title: 'Invite Link Copied!',
    description: 'Share it on WhatsApp or Telegram with your friends.',
    variant: 'success',
  })
}

async function handleToggleJoinPolicy() {
  if (!outingStore.currentOuting || !outingStore.isOrganizer) return
  const nextPolicy =
    outingStore.currentOuting.joinPolicy === 'auto_approve'
      ? 'require_approval'
      : 'auto_approve'

  await outingStore.updateOuting(props.outingId, { joinPolicy: nextPolicy })
  toast.add({
    title: 'Join Policy Updated',
    description:
      nextPolicy === 'auto_approve'
        ? 'Anyone with the invite link can now join immediately.'
        : 'New members joining via link will now require your approval.',
    variant: 'success',
  })
}

async function handleToggleInviteEnabled() {
  if (!outingStore.currentOuting || !outingStore.isOrganizer) return
  const nextEnabled = !outingStore.currentOuting.inviteEnabled
  await outingStore.updateOuting(props.outingId, { inviteEnabled: nextEnabled })
  toast.add({
    title: nextEnabled ? 'Invite Link Unlocked' : 'Invite Link Locked',
    description: nextEnabled
      ? 'Friends can now use the invite link or code to join.'
      : 'Invite link is now closed. No one else can join using the link.',
    variant: nextEnabled ? 'success' : 'warning',
  })
}

async function handleRegenerateInviteCode() {
  if (!outingStore.currentOuting || !outingStore.isOrganizer) return
  await outingStore.updateOuting(props.outingId, { regenerateInviteCode: true })
  toast.add({
    title: 'New Invite Code Generated',
    description: 'The old invite link has been deactivated and replaced with a new code.',
    variant: 'success',
  })
}

async function handleRemoveMember(memberId: string, name: string) {
  if (!outingStore.isOrganizer) return
  await outingStore.updateMember(props.outingId, memberId, { joinStatus: 'rejected' })
  toast.add({
    title: 'Member Removed',
    description: `${name} was removed from this outing.`,
    variant: 'default',
  })
}

async function handleQuickAddFrequentFriend(friend: FrequentFriendItem) {
  try {
    isAddingMember.value = true
    const added = await outingStore.addManualMember(props.outingId, {
      displayName: friend.displayName,
      upiId: friend.upiId || '',
      userId: friend.userId || null,
      rsvpStatus: 'going',
    })
    toast.add({
      title: added.userId ? 'Friend Invited & Notified!' : 'Friend Added!',
      description: added.userId
        ? `${added.displayName} was notified in-app and can RSVP from their dashboard.`
        : `Added ${added.displayName} to this outing. Share the invite link so they can claim their slot.`,
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not add friend',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    isAddingMember.value = false
  }
}

async function handleAddManualMember() {
  try {
    isAddingMember.value = true
    const parsed = addManualMemberSchema.parse(manualMemberForm)
    const added = await outingStore.addManualMember(props.outingId, parsed)
    manualMemberForm.displayName = ''
    manualMemberForm.upiId = ''
    await outingStore.fetchFrequentFriends()
    toast.add({
      title: 'Friend Added!',
      description: `${added.displayName} is now in the group and can claim their profile later via the invite link.`,
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not add member',
      description: err?.data?.statusMessage || err?.message || 'Check the friend name.',
      variant: 'destructive',
    })
  } finally {
    isAddingMember.value = false
  }
}

function getRsvpBadgeMeta(
  status: 'pending' | 'going' | 'maybe' | 'not_going',
): { label: string; icon: string; badgeClass: string } {
  switch (status) {
    case 'going':
      return {
        label: 'Going',
        icon: 'check-circle-2',
        badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      }
    case 'pending':
      return {
        label: 'Invited (Pending)',
        icon: 'clock',
        badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
      }
    case 'maybe':
      return {
        label: 'Maybe',
        icon: 'help-circle',
        badgeClass: 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400',
      }
    default:
      return {
        label: 'Not Going',
        icon: 'x-circle',
        badgeClass: 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400',
      }
  }
}

function canToggleMemberAttendance(m: {
  id: string
  userId?: string | null
  rsvpStatus: 'pending' | 'going' | 'maybe' | 'not_going'
}): boolean {
  if (outingStore.myMember?.id === m.id) return true
  if (!outingStore.isOrganizer) return false
  // Let linked registered friends accept/decline their own pending invitations
  if (m.userId && m.rsvpStatus === 'pending') return false
  return true
}

async function handleToggleMemberAttendance(
  m: {
    id: string
    userId?: string | null
    rsvpStatus: 'pending' | 'going' | 'maybe' | 'not_going'
    displayName: string
  },
) {
  if (!canToggleMemberAttendance(m)) {
    return
  }
  const nextStatus = m.rsvpStatus === 'going' ? 'not_going' : 'going'
  await outingStore.updateMember(props.outingId, m.id, { rsvpStatus: nextStatus })
  toast.add({
    title: 'Squad Status Updated',
    description: `${m.displayName} is now marked as ${nextStatus === 'going' ? 'Going' : 'Not Going'}.`,
    variant: 'success',
  })
}

async function handleApprovalDecision(
  memberId: string,
  decision: 'joined' | 'rejected',
  name: string,
) {
  const previousStatus = outingStore.currentOuting?.status
  await outingStore.updateMember(props.outingId, memberId, { joinStatus: decision })
  const autoActivated =
    previousStatus === 'planning' && outingStore.currentOuting?.status === 'active'

  toast.add({
    title:
      decision === 'joined'
        ? autoActivated
          ? 'All Approved • Outing Activated!'
          : 'Member Approved'
        : 'Request Declined',
    description:
      decision === 'joined'
        ? autoActivated
          ? `${name} is approved. Everyone who accepted is now in — outing is Active!`
          : `${name} is now an active member of this outing.`
        : `${name}'s join request was declined.`,
    variant: decision === 'joined' ? 'success' : 'default',
  })
}
</script>

<template>
  <div class="space-y-6">
    <!-- 2-Column Split Layout: Left = Squad Roster & Pending Requests, Right = Add & Invite Forms -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <!-- COLUMN 1 (7 cols): Squad Roster & Pending Join Requests -->
      <div class="lg:col-span-7 space-y-4">
        <!-- Pending Approval Queue (Visible when join requests exist) -->
        <Card v-if="outingStore.pendingApprovalMembers.length > 0" class="border-amber-500/40">
          <CardHeader>
            <div class="flex items-center justify-between">
              <CardTitle class="text-base font-semibold text-amber-500 flex items-center gap-2">
                <LucideIcon name="clock" class="w-4 h-4" />
                Pending Join Requests ({{ outingStore.pendingApprovalMembers.length }})
              </CardTitle>
            </div>
          </CardHeader>

          <CardContent>
            <div class="divide-y divide-border">
              <div
                v-for="req in outingStore.pendingApprovalMembers"
                :key="req.id"
                class="flex items-center justify-between py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p class="font-medium text-sm">{{ req.displayName }}</p>
                  <p class="text-xs text-muted-foreground">Requested to join via invite link</p>
                </div>
                <div v-if="outingStore.isOrganizer" class="flex gap-2">
                  <Button
                    size="xs"
                    variant="success"
                    icon="check"
                    @click="handleApprovalDecision(req.id, 'joined', req.displayName)"
                  >
                    Approve
                  </Button>
                  <Button
                    size="xs"
                    variant="destructive"
                    icon="x"
                    @click="handleApprovalDecision(req.id, 'rejected', req.displayName)"
                  >
                    Decline
                  </Button>
                </div>
                <Badge v-else variant="warning">
                  Awaiting Organizer
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- Squad Roster Card -->
        <Card>
          <CardHeader class="pb-3">
            <div class="flex items-center justify-between gap-2">
              <CardTitle class="text-base font-bold flex items-center gap-2">
                <LucideIcon name="users" class="w-4 h-4 text-primary" />
                <span>Squad Roster ({{ outingStore.joinedMembers.length }})</span>
              </CardTitle>
              <Badge variant="secondary" class="text-xs">
                {{ outingStore.joinedMembers.filter((m) => m.rsvpStatus === 'going').length }} Going
              </Badge>
            </div>
            <CardDescription>
              Tap a member's status badge to toggle Going / Not Going.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <div class="divide-y divide-border">
              <div
                v-for="m in outingStore.joinedMembers"
                :key="m.id"
                class="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <div class="flex items-center gap-3">
                  <div
                    class="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary border border-primary/25 font-bold text-sm shadow-xs"
                  >
                    {{ m.displayName.slice(0, 1).toUpperCase() }}
                  </div>
                  <div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-medium text-sm">{{ m.displayName }}</span>
                      <Badge v-if="m.role === 'organizer'" variant="default" class="text-[11px]">
                        Organizer
                      </Badge>
                      <Badge
                        v-if="m.joinStatus === 'unclaimed'"
                        variant="outline"
                        class="text-[11px]"
                      >
                        Unclaimed Placeholder
                      </Badge>
                      <Badge
                        v-if="m.id === outingStore.myMember?.id"
                        variant="success"
                        class="text-[11px]"
                      >
                        You
                      </Badge>
                    </div>
                    <p v-if="m.upiId" class="text-xs text-muted-foreground">UPI: {{ m.upiId }}</p>
                  </div>
                </div>

                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all"
                    :class="[
                      getRsvpBadgeMeta(m.rsvpStatus).badgeClass,
                      canToggleMemberAttendance(m)
                        ? 'cursor-pointer hover:opacity-80'
                        : 'cursor-default',
                    ]"
                    :title="
                      canToggleMemberAttendance(m)
                        ? 'Tap to toggle Going / Not Going'
                        : m.userId && m.rsvpStatus === 'pending'
                          ? 'Waiting for this friend to accept or decline their invitation'
                          : ''
                    "
                    @click="handleToggleMemberAttendance(m)"
                  >
                    <LucideIcon
                      :name="getRsvpBadgeMeta(m.rsvpStatus).icon"
                      class="w-3.5 h-3.5"
                    />
                    <span>{{ getRsvpBadgeMeta(m.rsvpStatus).label }}</span>
                  </button>

                  <!-- Organizer Remove Member Button -->
                  <button
                    v-if="outingStore.isOrganizer && m.role !== 'organizer'"
                    type="button"
                    class="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors cursor-pointer"
                    :title="`Remove ${m.displayName} from outing`"
                    @click="handleRemoveMember(m.id, m.displayName)"
                  >
                    <LucideIcon name="user-x" class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- COLUMN 2 (5 cols): Forms Column (Add Friends / Invite via Link or QR) -->
      <div class="lg:col-span-5">
        <Card class="overflow-hidden">
          <!-- Segmented Form Selector Header -->
          <div class="bg-secondary/50 border-b border-border p-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              class="flex items-center justify-center gap-1.5 rounded-lg py-2 px-3 text-xs font-bold transition-all cursor-pointer"
              :class="
                activeFormTab === 'add_friend'
                  ? 'bg-card text-primary shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              "
              @click="activeFormTab = 'add_friend'"
            >
              <LucideIcon name="user-plus" class="w-3.5 h-3.5" />
              <span>Add Friends</span>
            </button>

            <button
              type="button"
              class="flex items-center justify-center gap-1.5 rounded-lg py-2 px-3 text-xs font-bold transition-all cursor-pointer"
              :class="
                activeFormTab === 'invite_link'
                  ? 'bg-card text-primary shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              "
              @click="activeFormTab = 'invite_link'"
            >
              <LucideIcon name="share-2" class="w-3.5 h-3.5" />
              <span>Invite via Link / QR</span>
            </button>
          </div>

          <!-- Form A: Add Friends to This Outing -->
          <template v-if="activeFormTab === 'add_friend'">
            <CardHeader class="pb-3">
              <CardTitle class="text-base font-semibold flex items-center gap-2">
                <LucideIcon name="user-plus" class="w-4 h-4 text-primary" />
                Add Friends to This Outing
              </CardTitle>
              <CardDescription class="mt-1">
                Tap a frequent friend below or enter a new friend's name so you can split bills immediately.
              </CardDescription>
            </CardHeader>

            <CardContent class="space-y-4">
              <!-- Quick-Add from Frequent Friends -->
              <div v-if="availableFrequentFriends.length > 0" class="space-y-2">
                <p class="text-xs font-semibold text-muted-foreground">
                  1-Tap Add from Your Frequent Friends:
                </p>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="friend in availableFrequentFriends"
                    :key="friend.key"
                    type="button"
                    :disabled="isAddingMember"
                    class="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs font-medium text-foreground hover:border-primary hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer"
                    @click="handleQuickAddFrequentFriend(friend)"
                  >
                    <LucideIcon name="plus" class="w-3 h-3 text-primary" />
                    <span>{{ friend.displayName }}</span>
                    <span class="text-[10px] text-muted-foreground">({{ friend.outingsCount }}x)</span>
                  </button>
                </div>
              </div>

              <form class="space-y-3" @submit.prevent="handleAddManualMember">
                <div class="space-y-1.5">
                  <Label required class="text-xs">Friend's Name</Label>
                  <Input
                    v-model="manualMemberForm.displayName"
                    placeholder="e.g. Karthik, Priya"
                    icon="user"
                    class="w-full"
                    required
                  />
                </div>
                <div class="space-y-1.5">
                  <Label class="text-xs">Optional UPI ID (for settlements)</Label>
                  <Input
                    v-model="manualMemberForm.upiId"
                    placeholder="e.g. name@okaxis"
                    icon="smartphone"
                    class="w-full"
                  />
                </div>
                <Button
                  type="submit"
                  variant="default"
                  block
                  icon="plus"
                  class="font-semibold"
                  :loading="isAddingMember"
                >
                  Add Member to Squad
                </Button>
              </form>
            </CardContent>
          </template>

          <!-- Form B: Invite Friends via Link or QR Code -->
          <template v-else>
            <CardHeader class="pb-3">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle class="text-base font-semibold flex items-center gap-2">
                    <LucideIcon name="share-2" class="w-4 h-4 text-primary" />
                    Invite via Link or QR
                  </CardTitle>
                  <CardDescription class="mt-1">
                    Share your private invite link on WhatsApp or show the QR code.
                  </CardDescription>
                </div>

                <div class="flex flex-wrap items-center gap-1.5">
                  <Badge
                    v-if="outingStore.currentOuting && !outingStore.currentOuting.inviteEnabled"
                    variant="destructive"
                  >
                    Invite Locked
                  </Badge>
                  <Badge
                    :variant="
                      outingStore.currentOuting?.joinPolicy === 'auto_approve'
                        ? 'success'
                        : 'warning'
                    "
                  >
                    {{
                      outingStore.currentOuting?.joinPolicy === 'auto_approve'
                        ? 'Auto-Join'
                        : 'Approval Required'
                    }}
                  </Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent class="space-y-4">
              <div class="space-y-2">
                <Input
                  :model-value="
                    outingStore.currentOuting?.inviteEnabled
                      ? inviteUrl
                      : 'Invite link is currently locked by host'
                  "
                  readonly
                  class="w-full font-mono text-xs"
                />
                <div class="grid grid-cols-3 gap-2">
                  <Button
                    variant="soft"
                    size="sm"
                    :disabled="!outingStore.currentOuting?.inviteEnabled"
                    :icon="copied ? 'check' : 'copy'"
                    @click="handleCopyInvite"
                  >
                    {{ copied ? 'Copied' : 'Copy' }}
                  </Button>
                  <Button
                    v-if="outingStore.currentOuting?.inviteEnabled"
                    :to="whatsappShareUrl"
                    target="_blank"
                    external
                    variant="success"
                    size="sm"
                    icon="message-circle"
                  >
                    WhatsApp
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    :disabled="!outingStore.currentOuting?.inviteEnabled"
                    icon="qr-code"
                    @click="openQrCodeModal"
                  >
                    QR Code
                  </Button>
                </div>
              </div>

              <!-- Organizer Invite Security Controls -->
              <div
                v-if="outingStore.isOrganizer"
                class="space-y-2.5 rounded-xl border border-border bg-accent/40 p-3 text-xs"
              >
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <span class="font-semibold text-foreground flex items-center gap-1.5">
                      <LucideIcon name="shield-check" class="w-3.5 h-3.5 text-primary" />
                      Host Approval Policy
                    </span>
                    <p class="text-muted-foreground mt-0.5 leading-relaxed">
                      {{
                        outingStore.currentOuting?.joinPolicy === 'require_approval'
                          ? 'Unknown users wait for your approval'
                          : 'Anyone with the link joins immediately'
                      }}
                    </p>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    class="shrink-0"
                    @click="handleToggleJoinPolicy"
                  >
                    Switch
                  </Button>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                  <span class="text-muted-foreground">Link Controls:</span>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="xs"
                      :variant="outingStore.currentOuting?.inviteEnabled ? 'outline' : 'default'"
                      :icon="outingStore.currentOuting?.inviteEnabled ? 'lock' : 'unlock'"
                      @click="handleToggleInviteEnabled"
                    >
                      {{
                        outingStore.currentOuting?.inviteEnabled
                          ? 'Lock Link'
                          : 'Unlock Link'
                      }}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      icon="refresh-cw"
                      @click="handleRegenerateInviteCode"
                    >
                      Reset Code
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </template>
        </Card>
      </div>
    </div>

    <!-- QR Code Dialog -->
    <Dialog v-model:open="isQrModalOpen">
      <DialogContent class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Scan to Join "{{ outingStore.currentOuting?.title }}"</DialogTitle>
          <DialogDescription>
            Ask friends at the table to scan this QR code with their phone camera to join immediately.
          </DialogDescription>
        </DialogHeader>

        <div class="flex flex-col items-center justify-center py-4 space-y-3">
          <img
            v-if="qrDataUrl"
            :src="qrDataUrl"
            alt="Outing Invite QR Code"
            class="rounded-xl border border-border p-2 bg-white"
          />
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
