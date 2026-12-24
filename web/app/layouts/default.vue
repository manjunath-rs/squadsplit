<script setup lang="ts">
const authStore = useAuthStore()
const joinModal = useJoinModal()
const route = useRoute()
</script>

<template>
  <div class="min-h-screen flex flex-col bg-background bg-logo-texture text-foreground pb-16 md:pb-0">
    <AppHeader />

    <main class="flex-1">
      <slot />
    </main>

    <!-- Compact App Footer (Desktop) -->
    <footer class="hidden md:block border-t border-border bg-card py-4 mt-12">
      <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex items-center justify-between text-xs text-muted-foreground">
        <div class="flex items-center gap-2">
          <img src="/favicon.svg?v=2" alt="SquadSplit" class="h-5 w-5 rounded-md" />
          <span class="tracking-tight text-sm leading-none">
            <strong class="font-extrabold text-foreground">Squad</strong><strong class="font-black bg-gradient-to-r from-primary to-emerald-500 bg-clip-text text-transparent">Split</strong>
          </span>
          <span>•</span>
          <span>Squad dinners, trips &amp; smart bill splitting</span>
        </div>

        <div v-if="authStore.loggedIn" class="flex items-center gap-4">
          <NuxtLink to="/" class="hover:text-foreground transition-colors">My Outings</NuxtLink>
          <NuxtLink to="/friends" class="hover:text-foreground transition-colors">Frequent Friends</NuxtLink>
          <NuxtLink to="/outings/new" class="hover:text-foreground transition-colors">New Outing</NuxtLink>
          <NuxtLink to="/account" class="hover:text-foreground transition-colors">Account</NuxtLink>
        </div>
        <div v-else class="flex items-center gap-4">
          <NuxtLink to="/" class="hover:text-foreground transition-colors">Home</NuxtLink>
          <NuxtLink to="/outings/new" class="hover:text-foreground transition-colors">New Outing</NuxtLink>
          <button
            type="button"
            class="hover:text-foreground transition-colors cursor-pointer"
            @click="joinModal.open()"
          >
            Join with Code
          </button>
          <button
            type="button"
            class="hover:text-foreground transition-colors cursor-pointer"
            @click="authStore.openUpgradeModal('login')"
          >
            Sign In
          </button>
        </div>
      </div>
    </footer>

    <!-- Mobile Sticky Bottom Navigation Bar -->
    <nav class="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md">
      <!-- Logged-in mobile workspace bar -->
      <div v-if="authStore.loggedIn" class="grid grid-cols-4 h-14">
        <NuxtLink
          to="/"
          class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
          :class="route.path === '/' ? 'text-primary font-semibold' : 'text-muted-foreground'"
        >
          <LucideIcon name="calendar-days" class="h-4 w-4" />
          <span>Outings</span>
        </NuxtLink>

        <NuxtLink
          to="/friends"
          class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
          :class="route.path === '/friends' ? 'text-primary font-semibold' : 'text-muted-foreground'"
        >
          <LucideIcon name="users" class="h-4 w-4" />
          <span>Friends</span>
        </NuxtLink>

        <NuxtLink
          to="/outings/new"
          class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
          :class="route.path === '/outings/new' ? 'text-primary font-semibold' : 'text-muted-foreground'"
        >
          <LucideIcon name="plus-circle" class="h-4 w-4" />
          <span>New Outing</span>
        </NuxtLink>

        <NuxtLink
          to="/account"
          class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
          :class="route.path === '/account' ? 'text-primary font-semibold' : 'text-muted-foreground'"
        >
          <LucideIcon name="user" class="h-4 w-4" />
          <span class="truncate max-w-[75px]">
            {{ authStore.user?.name || 'Account' }}
          </span>
        </NuxtLink>
      </div>

      <!-- Logged-out visitor mobile bar -->
      <div v-else class="grid grid-cols-4 h-14">
        <NuxtLink
          to="/"
          class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
          :class="route.path === '/' ? 'text-primary font-semibold' : 'text-muted-foreground'"
        >
          <LucideIcon name="home" class="h-4 w-4" />
          <span>Home</span>
        </NuxtLink>

        <button
          type="button"
          class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          @click="joinModal.open()"
        >
          <LucideIcon name="qr-code" class="h-4 w-4" />
          <span>Join</span>
        </button>

        <NuxtLink
          to="/outings/new"
          class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
          :class="route.path === '/outings/new' ? 'text-primary font-semibold' : 'text-muted-foreground'"
        >
          <LucideIcon name="plus-circle" class="h-4 w-4" />
          <span>New Outing</span>
        </NuxtLink>

        <button
          type="button"
          class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          @click="authStore.openUpgradeModal('login')"
        >
          <LucideIcon name="log-in" class="h-4 w-4" />
          <span>Sign In</span>
        </button>
      </div>
    </nav>
  </div>
</template>
