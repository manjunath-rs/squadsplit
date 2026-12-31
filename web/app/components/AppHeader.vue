<script setup lang="ts">
import { emailLoginSchema, emailRegisterSchema, guestAuthSchema, looksLikeEmail } from '~~/shared/schemas/auth'

const authStore = useAuthStore()
const notificationsStore = useNotificationsStore()
const joinModal = useJoinModal()
const toast = useToast()
const colorMode = useColorMode()
const route = useRoute()
const router = useRouter()
const runtimeConfig = useRuntimeConfig()
const isGoogleAuthEnabled = computed(() => Boolean(runtimeConfig.public.googleAuthEnabled))
const googleAuthUrl = useApiUrl('/api/auth/google')

const userInitials = computed(() => {
  const name = authStore.user?.name?.trim() || 'U'
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('')
})

const joinCodeInput = ref('')

async function handleJoinFromModal() {
  const code = extractInviteCode(joinCodeInput.value)
  if (!code) {
    toast.add({
      title: 'Invite code required',
      description: 'Paste an 8-character invite code or full /join/... link.',
      variant: 'warning',
    })
    return
  }
  joinModal.close()
  joinCodeInput.value = ''
  await router.push(`/join/${encodeURIComponent(code)}`)
}

const isScrolled = ref(false)

function handleScroll() {
  isScrolled.value = window.scrollY > 8
}

onMounted(() => {
  handleScroll()
  window.addEventListener('scroll', handleScroll, { passive: true })
  if (authStore.loggedIn) {
    authStore.syncAccount()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleScroll)
})

const isDark = computed({
  get() {
    return colorMode.value === 'dark'
  },
  set(_isDark: boolean) {
    colorMode.preference = _isDark ? 'dark' : 'light'
  },
})

const activeTab = ref<'upgrade' | 'login' | 'guest'>('login')
const showLoginPassword = ref(false)
const showRegisterPassword = ref(false)

const registerState = reactive({
  name: authStore.user?.name || '',
  email: '',
  password: '',
  phone: authStore.user?.phone || '',
})

const loginState = reactive({
  email: '',
  password: '',
})

const guestState = reactive({
  name: '',
  phone: '',
})

watch(
  () => authStore.user,
  (u) => {
    if (u?.name) {
      registerState.name = u.name
    }
  },
  { immediate: true },
)

const guestNameLooksLikeEmail = computed(() => looksLikeEmail(guestState.name))

function switchGuestEmailTo(target: 'login' | 'upgrade') {
  const email = guestState.name.trim().toLowerCase()
  if (target === 'login') {
    loginState.email = email
  } else {
    registerState.email = email
    registerState.name = ''
  }
  guestState.name = ''
  activeTab.value = target
}

watch(
  () => authStore.isAuthModalOpen,
  (opened) => {
    if (!opened) {
      showLoginPassword.value = false
      showRegisterPassword.value = false
    } else if (authStore.isGuest) {
      activeTab.value = authStore.authModalTab === 'login' ? 'login' : 'upgrade'
      if (authStore.user?.name) {
        if (looksLikeEmail(authStore.user.name)) {
          registerState.email = authStore.user.name.trim().toLowerCase()
          registerState.name = ''
        } else {
          registerState.name = authStore.user.name
        }
      }
    } else {
      activeTab.value = authStore.authModalTab
    }
  },
)

watch(
  () => joinModal.isOpen.value,
  (opened) => {
    if (!opened) {
      joinCodeInput.value = ''
    }
  },
)

watch(activeTab, () => {
  showLoginPassword.value = false
  showRegisterPassword.value = false
})

async function handleRegister() {
  try {
    const parsed = emailRegisterSchema.parse(registerState)
    const res = await authStore.registerOrUpgradeWithEmail(parsed)
    toast.add({
      title: res.upgradedFromGuest ? 'Guest Account Upgraded!' : 'Account Created!',
      description: res.upgradedFromGuest
        ? 'Your outings and expenses are now permanently linked to your email.'
        : `Welcome, ${res.user.name}!`,
      variant: 'success',
    })
  } catch (err: any) {
    const statusCode = err?.statusCode || err?.response?.status
    if (statusCode === 409) {
      loginState.email = registerState.email.trim().toLowerCase()
      activeTab.value = 'login'
      toast.add({
        title: 'Email Already Registered',
        description: authStore.isGuest
          ? 'Sign in below to link your guest outings to your existing account.'
          : 'An account with this email already exists. Please sign in below.',
        variant: 'warning',
      })
      return
    }
    toast.add({
      title: 'Could not save account',
      description:
        err?.data?.statusMessage || err?.issues?.[0]?.message || err?.message || 'Please check your details.',
      variant: 'destructive',
    })
  }
}

async function handleLogin() {
  try {
    const parsed = emailLoginSchema.parse(loginState)
    const user = await authStore.loginWithEmail(parsed)
    toast.add({
      title: 'Signed in',
      description: `Welcome back, ${user.name}!`,
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Sign in failed',
      description: err?.data?.statusMessage || err?.message || 'Invalid credentials.',
      variant: 'destructive',
    })
  }
}

async function handleGuestJoin() {
  try {
    const parsed = guestAuthSchema.parse(guestState)
    const user = await authStore.signInAsGuest(parsed)
    authStore.isAuthModalOpen = false
    toast.add({
      title: 'Quick Guest Session Ready',
      description: `Joined as ${user.name}. You can link an email anytime.`,
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Invalid Name',
      description:
        err?.data?.statusMessage || err?.issues?.[0]?.message || err?.message || 'Please enter your name.',
      variant: 'destructive',
    })
  }
}

async function handleLogout() {
  notificationsStore.clear()
  await authStore.logout()
  toast.add({
    title: 'Signed out',
    description: 'You have been signed out and returned to the home page.',
    variant: 'default',
  })
}
</script>

<template>
  <header
    class="sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200"
    :class="
      isScrolled
        ? 'border-border bg-card/95 backdrop-blur-sm shadow-xs'
        : 'border-transparent bg-transparent'
    "
  >
    <div
      class="h-[3px] w-full bg-gradient-to-r from-ink from-5% via-teal-500/85 via-50% to-ink to-95% dark:from-background dark:via-teal-400/80 dark:to-background transition-opacity duration-200"
      :class="isScrolled ? 'opacity-100' : 'opacity-0'"
    />
    <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex h-14 items-center justify-between gap-4">
      <!-- Left: Brand Logo Only -->
      <NuxtLink to="/" class="flex items-center group shrink-0">
        <AppLogo size="md" />
      </NuxtLink>

      <!-- Right Actions: Theme, Primary Action, Notifications & Avatar Dropdown -->
      <div class="flex items-center gap-2">
        <!-- Theme Mode Toggle Button -->
        <ClientOnly v-if="!colorMode?.forced">
          <Button
            :icon="isDark ? 'sun' : 'moon'"
            variant="ghost"
            size="icon"
            class="h-8 w-8 text-muted-foreground hover:text-foreground"
            :aria-label="`Switch to ${isDark ? 'light' : 'dark'} mode`"
            :title="`Switch to ${isDark ? 'light' : 'dark'} mode`"
            @click="isDark = !isDark"
          />
          <template #fallback>
            <div class="h-8 w-8" />
          </template>
        </ClientOnly>

        <template v-if="authStore.loggedIn && authStore.user">
          <Button
            v-if="route.path !== '/outings/new'"
            to="/outings/new"
            size="sm"
            variant="default"
            icon="plus"
            class="hidden sm:inline-flex font-semibold"
          >
            New Outing
          </Button>

          <NotificationBell />

          <!-- User Avatar Dropdown Menu -->
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <button
                type="button"
                aria-label="Open workspace menu"
                class="flex items-center gap-2 rounded-full border border-border bg-secondary/60 pl-1 pr-2.5 py-1 text-xs transition-all hover:border-primary/50 hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
              >
                <div class="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-bold overflow-hidden">
                  <img
                    v-if="authStore.user.avatarUrl"
                    :src="authStore.user.avatarUrl"
                    :alt="authStore.user.name"
                    class="h-full w-full object-cover"
                  />
                  <span v-else>{{ userInitials }}</span>
                  <span
                    v-if="authStore.isGuest"
                    class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-card"
                    title="Guest session"
                  />
                </div>
                <span class="hidden sm:inline font-semibold text-foreground truncate max-w-[110px]">
                  {{ authStore.user.name }}
                </span>
                <LucideIcon name="chevron-down" class="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent class="w-60">
              <DropdownMenuLabel class="space-y-0.5 py-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-foreground truncate">{{ authStore.user.name }}</span>
                  <Badge
                    v-if="authStore.isGuest"
                    variant="warning"
                    class="px-1.5 py-0 text-[10px] shrink-0"
                  >
                    Guest
                  </Badge>
                </div>
                <p class="text-[11px] font-normal text-muted-foreground truncate">
                  {{ authStore.user.email || 'Quick Guest session' }}
                </p>
              </DropdownMenuLabel>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                :class="route.path === '/' ? 'bg-primary/10 text-primary font-semibold' : ''"
                @select="router.push('/')"
              >
                <LucideIcon name="calendar-days" class="h-4 w-4 shrink-0" />
                <span class="flex-1">My Outings</span>
                <span v-if="route.path === '/'" class="h-1.5 w-1.5 rounded-full bg-primary" />
              </DropdownMenuItem>

              <DropdownMenuItem
                :class="route.path === '/friends' ? 'bg-primary/10 text-primary font-semibold' : ''"
                @select="router.push('/friends')"
              >
                <LucideIcon name="users" class="h-4 w-4 shrink-0" />
                <span class="flex-1">Frequent Friends</span>
                <span v-if="route.path === '/friends'" class="h-1.5 w-1.5 rounded-full bg-primary" />
              </DropdownMenuItem>

              <DropdownMenuItem @select="joinModal.open()">
                <LucideIcon name="qr-code" class="h-4 w-4 shrink-0" />
                <span class="flex-1">Join with Code</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                v-if="authStore.isGuest"
                class="text-amber-700 dark:text-amber-400 font-semibold"
                @select="authStore.openUpgradeModal('upgrade')"
              >
                <LucideIcon name="user-check" class="h-4 w-4 shrink-0" />
                <span class="flex-1">Save / Upgrade Account</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                :class="route.path === '/account' ? 'bg-primary/10 text-primary font-semibold' : ''"
                @select="router.push('/account')"
              >
                <LucideIcon name="shield-check" class="h-4 w-4 shrink-0" />
                <span class="flex-1">Account &amp; Security</span>
                <span v-if="route.path === '/account'" class="h-1.5 w-1.5 rounded-full bg-primary" />
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                class="text-destructive focus:bg-destructive/10 focus:text-destructive data-[highlighted]:bg-destructive/10 data-[highlighted]:text-destructive"
                @select="handleLogout()"
              >
                <LucideIcon name="log-out" class="h-4 w-4 shrink-0" />
                <span class="flex-1">Sign Out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </template>

        <template v-else>
          <Button
            size="sm"
            variant="ghost"
            icon="qr-code"
            class="text-muted-foreground hover:text-foreground"
            @click="joinModal.open()"
          >
            <span class="hidden sm:inline">Join</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon="log-in"
            @click="authStore.openUpgradeModal('login')"
          >
            Sign In
          </Button>
          <Button
            size="sm"
            variant="default"
            icon="sparkles"
            class="hidden sm:inline-flex font-semibold"
            @click="authStore.openUpgradeModal('upgrade')"
          >
            Get Started
          </Button>
        </template>
      </div>
    </div>

    <!-- Center-highlighted header bottom gradient (visible at top, disappears on scroll) -->
    <div
      aria-hidden="true"
      class="pointer-events-none absolute inset-x-0 top-full -mt-px transition-opacity duration-200"
      :class="isScrolled ? 'opacity-0' : 'opacity-100'"
    >
      <div class="h-[1.5px] w-full bg-gradient-to-r from-transparent from-5% via-primary/60 via-50% to-transparent to-95% dark:via-teal-400/65" />
      <div class="mx-auto h-4 w-3/5 max-w-2xl bg-gradient-to-b from-primary/12 to-transparent blur-md dark:from-teal-400/14" />
    </div>

    <!-- Save / Link Account & Auth Dialog -->
    <Dialog v-model:open="authStore.isAuthModalOpen">
      <DialogContent class="sm:max-w-md space-y-4">
        <DialogHeader>
          <DialogTitle class="text-lg font-bold tracking-tight">
            {{
              authStore.isGuest
                ? 'Save & Link Your Guest Account'
                : 'Sign In or Continue as Guest'
            }}
          </DialogTitle>
          <DialogDescription>
            {{
              authStore.isGuest
                ? 'Link an email to access your outings, votes, and split balances across all your devices.'
                : 'Join with just your name in 2 seconds or sign in with your email.'
            }}
          </DialogDescription>
        </DialogHeader>

        <!-- Mode Switcher Segmented Control: 1. Sign In, 2. Register/Save Account, 3. Quick Guest -->
        <div
          class="grid gap-1 rounded-lg bg-secondary p-1 text-xs font-semibold"
          :class="authStore.isGuest ? 'grid-cols-2' : 'grid-cols-3'"
        >
          <button
            type="button"
            class="rounded-md py-1.5 transition-all text-center cursor-pointer"
            :class="activeTab === 'login' ? 'bg-card shadow-2xs text-foreground' : 'text-muted-foreground hover:text-foreground'"
            @click="activeTab = 'login'"
          >
            {{ authStore.isGuest ? 'Existing Account' : 'Sign In' }}
          </button>
          <button
            type="button"
            class="rounded-md py-1.5 transition-all text-center cursor-pointer"
            :class="activeTab === 'upgrade' ? 'bg-card shadow-2xs text-foreground' : 'text-muted-foreground hover:text-foreground'"
            @click="activeTab = 'upgrade'"
          >
            {{ authStore.isGuest ? 'Save Account' : 'Register' }}
          </button>
          <button
            v-if="!authStore.isGuest"
            type="button"
            class="rounded-md py-1.5 transition-all text-center cursor-pointer"
            :class="activeTab === 'guest' ? 'bg-card shadow-2xs text-foreground' : 'text-muted-foreground hover:text-foreground'"
            @click="activeTab = 'guest'"
          >
            Quick Guest
          </button>
        </div>

        <!-- Tab 1: Register / Upgrade Guest -->
        <form v-if="activeTab === 'upgrade'" class="space-y-3.5" @submit.prevent="handleRegister">
          <div
            v-if="authStore.isGuest && authStore.user"
            class="flex items-start gap-2.5 rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs"
          >
            <LucideIcon name="shield-check" class="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <p class="text-muted-foreground leading-relaxed">
              Upgrading guest account <strong class="text-foreground">{{ authStore.user.name }}</strong> — all your current outings, expenses &amp; friends will be permanently linked to your email.
            </p>
          </div>
          <div class="space-y-1.5">
            <Label required>Your Name</Label>
            <Input
              v-model="registerState.name"
              icon="user"
              placeholder="e.g. Rahul Sharma"
              class="w-full"
            />
          </div>
          <div class="space-y-1.5">
            <Label required>Email Address</Label>
            <Input
              v-model="registerState.email"
              type="email"
              icon="mail"
              placeholder="you@example.com"
              class="w-full"
            />
          </div>
          <div class="space-y-1.5">
            <Label required>Password (min 6 chars)</Label>
            <Input
              v-model="registerState.password"
              :type="showRegisterPassword ? 'text' : 'password'"
              autocomplete="new-password"
              icon="lock"
              placeholder="••••••••"
              class="w-full"
            >
              <template #trailing>
                <button
                  type="button"
                  class="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  :aria-label="showRegisterPassword ? 'Hide password' : 'Show password'"
                  :title="showRegisterPassword ? 'Hide password' : 'Show password'"
                  @click="showRegisterPassword = !showRegisterPassword"
                >
                  <LucideIcon :name="showRegisterPassword ? 'eye-off' : 'eye'" class="h-4 w-4" />
                </button>
              </template>
            </Input>
          </div>
          <div class="space-y-1.5">
            <Label>Phone (optional)</Label>
            <Input
              v-model="registerState.phone"
              icon="phone"
              placeholder="+91 98765 43210"
              class="w-full"
            />
          </div>

          <div class="pt-2 space-y-2">
            <Button
              type="submit"
              variant="default"
              block
              size="lg"
              icon="check-circle"
              :loading="authStore.isSubmitting"
            >
              {{ authStore.isGuest ? 'Save Account & Keep Outings' : 'Create Account' }}
            </Button>
            <Button
              v-if="isGoogleAuthEnabled"
              :to="googleAuthUrl"
              external
              variant="outline"
              block
              size="md"
              icon="globe"
            >
              Continue with Google
            </Button>
          </div>
        </form>

        <!-- Tab 2: Email Login -->
        <form v-else-if="activeTab === 'login'" class="space-y-3.5" @submit.prevent="handleLogin">
          <div class="space-y-1.5">
            <Label required>Email Address</Label>
            <Input
              v-model="loginState.email"
              type="email"
              icon="mail"
              placeholder="you@example.com"
              class="w-full"
            />
          </div>
          <div class="space-y-1.5">
            <Label required>Password</Label>
            <Input
              v-model="loginState.password"
              :type="showLoginPassword ? 'text' : 'password'"
              autocomplete="current-password"
              icon="lock"
              placeholder="••••••••"
              class="w-full"
            >
              <template #trailing>
                <button
                  type="button"
                  class="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  :aria-label="showLoginPassword ? 'Hide password' : 'Show password'"
                  :title="showLoginPassword ? 'Hide password' : 'Show password'"
                  @click="showLoginPassword = !showLoginPassword"
                >
                  <LucideIcon :name="showLoginPassword ? 'eye-off' : 'eye'" class="h-4 w-4" />
                </button>
              </template>
            </Input>
          </div>

          <div class="pt-2 space-y-2">
            <Button
              type="submit"
              variant="default"
              block
              size="lg"
              icon="log-in"
              :loading="authStore.isSubmitting"
            >
              Sign In
            </Button>
            <Button
              v-if="isGoogleAuthEnabled"
              :to="googleAuthUrl"
              external
              variant="outline"
              block
              size="md"
              icon="globe"
            >
              Sign In with Google
            </Button>
          </div>
        </form>

        <!-- Tab 3: Quick Guest Join -->
        <form v-else class="space-y-3.5" @submit.prevent="handleGuestJoin">
          <div class="rounded-lg bg-secondary p-3 text-xs text-muted-foreground space-y-1">
            <p class="font-semibold text-foreground flex items-center gap-1.5">
              <LucideIcon name="zap" class="w-3.5 h-3.5 text-primary" /> Instant Guest Access
            </p>
            <p>
              Enter your name to start creating outings or voting on polls immediately—no password required.
            </p>
          </div>
          <div class="space-y-1.5">
            <Label required>Display Name</Label>
            <Input
              v-model="guestState.name"
              icon="user"
              placeholder="Enter your name (e.g. Vikram)"
              class="w-full"
            />
            <div
              v-if="guestNameLooksLikeEmail"
              class="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs space-y-2"
            >
              <p class="text-foreground font-medium">
                That looks like an email address. Use Sign In or Register to avoid duplicate guest accounts:
              </p>
              <div class="flex flex-wrap gap-1.5">
                <Button type="button" size="xs" variant="default" icon="log-in" @click="switchGuestEmailTo('login')">
                  Sign In with Email
                </Button>
                <Button type="button" size="xs" variant="outline" icon="user-plus" @click="switchGuestEmailTo('upgrade')">
                  Register with Email
                </Button>
              </div>
            </div>
          </div>
          <div class="space-y-1.5">
            <Label>Phone (optional)</Label>
            <Input
              v-model="guestState.phone"
              icon="phone"
              placeholder="+91 98765 43210"
              class="w-full"
            />
          </div>
          <div class="pt-2">
            <Button
              type="submit"
              variant="default"
              block
              size="lg"
              icon="arrow-right"
              :loading="authStore.isSubmitting"
            >
              Continue as Guest
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>

    <!-- Quick Join Outing by Invite Code Dialog -->
    <Dialog v-model:open="joinModal.isOpen.value">
      <DialogContent class="sm:max-w-md space-y-4">
        <DialogHeader>
          <div class="flex items-center gap-2.5">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <LucideIcon name="qr-code" class="h-5 w-5" />
            </div>
            <div>
              <DialogTitle class="text-base font-bold tracking-tight">
                Join a Friend's Outing
              </DialogTitle>
              <DialogDescription class="text-xs">
                Paste an invite link or 8-character code shared with you.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form class="space-y-3" @submit.prevent="handleJoinFromModal">
          <div class="space-y-1.5">
            <Label required>Invite Code or Link</Label>
            <Input
              v-model="joinCodeInput"
              icon="link"
              placeholder="e.g. GOA2026X or https://.../join/GOA2026X"
              class="w-full"
              autofocus
            />
          </div>

          <div class="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              @click="joinModal.close()"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="default"
              size="sm"
              icon="arrow-right"
              class="font-semibold"
            >
              Open Outing Invite
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </header>
</template>
