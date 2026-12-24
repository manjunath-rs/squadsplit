<script setup lang="ts">
import QRCode from 'qrcode'
import { useClipboard } from '@vueuse/core'
import type { OutingDetail, OutingMemberItem } from '../../stores/outing'

const props = defineProps<{
  outing: OutingDetail | null
  members: OutingMemberItem[]
  justCreated?: boolean
}>()

const isOpen = defineModel<boolean>('open', { default: false })

const toast = useToast()
const { copy, copied } = useClipboard()

const showQrCode = ref(false)
const qrDataUrl = ref('')
const supportsNativeShare = ref(false)

onMounted(() => {
  supportsNativeShare.value =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function'
})

const inviteUrl = computed(() => {
  if (!props.outing?.inviteCode) return ''
  if (import.meta.client) {
    return `${window.location.origin}/join/${props.outing.inviteCode}`
  }
  return `/join/${props.outing.inviteCode}`
})

const autoNotifiedFriends = computed(() =>
  props.members.filter(
    (m) => m.role !== 'organizer' && m.joinStatus === 'joined' && Boolean(m.userId),
  ),
)

const unclaimedFriends = computed(() =>
  props.members.filter((m) => m.joinStatus === 'unclaimed'),
)

const shareMessageText = computed(() => {
  if (!props.outing) return ''
  const parts = [`Hey! Join our "${props.outing.title}" plan on SquadSplit`]
  if (props.outing.location) {
    parts.push(`at ${props.outing.location}`)
  }
  return `${parts.join(' ')} to RSVP and split expenses: ${inviteUrl.value}`
})

const whatsappShareUrl = computed(() => {
  if (!props.outing) return '#'
  return `https://wa.me/?text=${encodeURIComponent(shareMessageText.value)}`
})

async function handleToggleQr() {
  showQrCode.value = !showQrCode.value
  if (showQrCode.value && !qrDataUrl.value && inviteUrl.value) {
    qrDataUrl.value = await QRCode.toDataURL(inviteUrl.value, {
      width: 240,
      margin: 2,
    })
  }
}

watch(
  () => [isOpen.value, props.outing?.inviteCode] as const,
  ([opened]) => {
    if (!opened) {
      showQrCode.value = false
    } else {
      qrDataUrl.value = ''
    }
  },
)

async function handleCopyLink() {
  if (!inviteUrl.value) return
  await copy(inviteUrl.value)
  toast.add({
    title: 'Invite Link Copied!',
    description: 'Paste it in your WhatsApp group or chat to notify friends.',
    variant: 'success',
  })
}

async function handleNativeShare() {
  if (!props.outing || !inviteUrl.value || !supportsNativeShare.value) return
  try {
    await navigator.share({
      title: props.outing.title,
      text: `Join "${props.outing.title}" on SquadSplit to RSVP and split expenses`,
      url: inviteUrl.value,
    })
  } catch (err: any) {
    // Ignore user-cancelled native share dialog
    if (err?.name !== 'AbortError') {
      await handleCopyLink()
    }
  }
}
</script>

<template>
  <Dialog v-model:open="isOpen">
    <DialogContent class="sm:max-w-lg space-y-4">
      <DialogHeader>
        <div class="flex items-center gap-2.5">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <LucideIcon :name="justCreated ? 'party-popper' : 'share-2'" class="w-5 h-5" />
          </div>
          <div class="min-w-0">
            <DialogTitle class="text-base sm:text-lg font-bold tracking-tight truncate">
              {{ justCreated ? 'Outing Plan Created — Notify Your Squad!' : 'Share Outing Plan' }}
            </DialogTitle>
            <DialogDescription class="text-xs truncate">
              {{ outing?.title || 'Invite friends to RSVP and split expenses together.' }}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <!-- Auto-Notified vs Needs-Link Squad Summary -->
      <div
        v-if="autoNotifiedFriends.length > 0 || unclaimedFriends.length > 0"
        class="space-y-2 rounded-2xl border border-border bg-secondary/35 p-3 text-xs"
      >
        <div
          v-if="autoNotifiedFriends.length > 0"
          class="flex items-start gap-2 text-emerald-700 dark:text-emerald-400"
        >
          <LucideIcon name="check-circle-2" class="w-4 h-4 shrink-0 mt-0.5" />
          <p class="leading-relaxed">
            <strong>Notified in-app automatically:</strong>
            {{ autoNotifiedFriends.map((f) => f.displayName).join(', ') }}
            <span class="text-muted-foreground">
              — this plan already appears on their SquadSplit dashboard.
            </span>
          </p>
        </div>

        <div
          v-if="unclaimedFriends.length > 0"
          class="flex items-start gap-2 text-amber-700 dark:text-amber-400"
        >
          <LucideIcon name="user-plus" class="w-4 h-4 shrink-0 mt-0.5" />
          <p class="leading-relaxed">
            <strong>Send the link to join:</strong>
            {{ unclaimedFriends.map((f) => f.displayName).join(', ') }}
            <span class="text-muted-foreground">
              — they can tap the link below to claim their name in 2 seconds.
            </span>
          </p>
        </div>
      </div>

      <!-- Primary 1-Tap Share Actions -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <a
          :href="whatsappShareUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors"
        >
          <LucideIcon name="message-circle" class="w-4 h-4" />
          <span>Share on WhatsApp</span>
        </a>

        <Button
          v-if="supportsNativeShare"
          type="button"
          variant="default"
          size="md"
          icon="share-2"
          class="font-bold"
          @click="handleNativeShare"
        >
          Share via Apps…
        </Button>

        <Button
          v-else
          type="button"
          :variant="copied ? 'success' : 'default'"
          size="md"
          :icon="copied ? 'check' : 'copy'"
          class="font-bold"
          @click="handleCopyLink"
        >
          {{ copied ? 'Invite Link Copied!' : 'Copy Invite Link' }}
        </Button>
      </div>

      <!-- Invite Link Box + Copy & QR Toggle -->
      <div class="space-y-2">
        <label class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Direct Invite Link
        </label>
        <div class="flex items-center gap-2">
          <div class="min-w-0 flex-1 rounded-xl border border-input bg-secondary/50 px-3 py-2 text-xs font-mono text-foreground truncate select-all">
            {{ inviteUrl }}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            :icon="copied ? 'check' : 'copy'"
            @click="handleCopyLink"
          >
            {{ copied ? 'Copied' : 'Copy' }}
          </Button>
          <Button
            type="button"
            :variant="showQrCode ? 'default' : 'outline'"
            size="sm"
            icon="qr-code"
            title="Show QR code for friends nearby"
            @click="handleToggleQr"
          >
            QR
          </Button>
        </div>
      </div>

      <!-- Inline QR Code Preview -->
      <div
        v-if="showQrCode && qrDataUrl"
        class="flex flex-col items-center gap-2 rounded-2xl border border-border bg-background p-4 text-center"
      >
        <img
          :src="qrDataUrl"
          alt="Outing invite QR code"
          class="h-48 w-48 rounded-xl border border-border bg-white p-2"
        />
        <p class="text-xs text-muted-foreground">
          Friends nearby can scan this QR code with their phone camera to join.
        </p>
      </div>

      <div class="flex justify-end pt-1">
        <Button type="button" variant="ghost" size="sm" @click="isOpen = false">
          Done
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
