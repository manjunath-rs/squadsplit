<script setup lang="ts">
const inviteStore = useInviteStore()
const { code, busy, outing, error } = storeToRefs(inviteStore)
</script>

<template>
  <div class="min-h-screen bg-surface text-ink font-sans text-[17px] antialiased">
    <main class="mx-auto max-w-[420px] px-7 pt-[15vh] pb-12 break-words">
      <strong class="text-xl font-bold text-brand">SquadSplit</strong>
      <h1 class="mt-10 mb-6 text-3xl font-bold tracking-tight text-ink">
        Preview an outing
      </h1>

      <form class="grid gap-3" @submit.prevent="inviteStore.preview">
        <label for="code" class="text-sm font-medium text-ink">Invite code</label>
        <input
          id="code"
          v-model.trim="code"
          required
          :disabled="busy"
          placeholder="Enter invite code"
          class="min-w-0 rounded-xl border border-border-muted bg-white px-4 py-3.5 text-ink placeholder:text-ink/50 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:opacity-65"
          @input="inviteStore.clearResult"
        >
        <button
          :disabled="busy || !code"
          class="cursor-pointer rounded-xl bg-brand-strong px-4 py-3.5 font-medium text-white transition hover:bg-brand disabled:cursor-not-allowed disabled:opacity-65"
        >
          {{ busy ? 'Checking…' : 'View outing' }}
        </button>
      </form>

      <section aria-live="polite" class="mt-6">
        <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {{ error }}
        </p>
        <div
          v-if="outing"
          class="rounded-2xl border border-border-muted/60 bg-white p-5 shadow-xs"
        >
          <h2 class="text-xl font-bold text-ink">{{ outing.title }}</h2>
          <p class="mt-1.5 text-sm text-ink/80">
            Hosted by {{ outing.organizerName }} · Group size {{ outing.memberCount }}
          </p>
        </div>
      </section>
    </main>
  </div>
</template>
