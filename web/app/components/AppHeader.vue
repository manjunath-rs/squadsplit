<script setup lang="ts">
import { emailLoginSchema, emailRegisterSchema, guestAuthSchema, looksLikeEmail } from '~~/shared/schemas/auth'

const authStore = useAuthStore()
const notificationsStore = useNotificationsStore()
const toast = useToast()
const colorMode = useColorMode()
const router = useRouter()
const runtimeConfig = useRuntimeConfig()
const isGoogleAuthEnabled = computed(() => Boolean(runtimeConfig.public.googleAuthEnabled))
const googleAuthUrl = useApiUrl('/api/auth/google')

onMounted(() => {
  if (authStore.loggedIn) {
    authStore.syncAccount()
  }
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
      activeTab.value = 'upgrade'
      if (authStore.user?.name) {
        if (looksLikeEmail(authStore.user.name)) {
          registerState.email = authStore.user.name.trim().toLowerCase()
          registerState.name = ''
        } else {
          registerState.name = authStore.user.name
        }
      }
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
  <header class="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md">
    <div class="h-[3px] w-full bg-gradient-to-r from-logo-blue-deep via-logo-blue to-brand" />
    <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 flex h-14 items-center justify-between gap-4">
      <!-- Left: Brand Logo & Main Nav -->
      <div class="flex items-center gap-6">
        <NuxtLink to="/" class="flex items-center gap-2.5 group">
          <img
            src="/favicon.svg?v=2"
            alt="SquadSplit logo"
            class="h-8 w-8 rounded-xl shadow-xs ring-1 ring-primary/20 shrink-0 group-hover:scale-105 transition-transform"
          />
          <div class="flex items-baseline tracking-tight text-lg leading-none select-none">
            <span class="font-extrabold text-foreground">Squad</span>
            <span
              class="font-black bg-gradient-to-r from-primary via-indigo-500 to-emerald-500 bg-clip-text text-transparent"
            >
              Split
            </span>
            <span class="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </div>
        </NuxtLink>

        <nav class="hidden md:flex items-center gap-1 text-sm">
          <NuxtLink
            to="/"
            class="px-3 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            active-class="text-foreground bg-secondary font-semibold"
          >
            My Outings
          </NuxtLink>
          <NuxtLink
            to="/friends"
            class="px-3 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex items-center gap-1.5"
            active-class="text-foreground bg-secondary font-semibold"
          >
            <LucideIcon name="users" class="h-3.5 w-3.5" />
            <span>Friends</span>
          </NuxtLink>
        </nav>
      </div>

      <!-- Right Actions: ColorMode Switch, User Profile / Guest State -->
      <div class="flex items-center gap-2">
        <!-- Theme Mode Toggle Button -->
        <ClientOnly v-if="!colorMode?.forced">
          <Button
            :icon="isDark ? 'sun' : 'moon'"
            variant="outline"
            size="sm"
            :aria-label="`Switch to ${isDark ? 'light' : 'dark'} mode`"
            @click="isDark = !isDark"
          >
            <span class="hidden lg:inline text-xs">{{ isDark ? 'Light' : 'Dark' }}</span>
          </Button>
          <template #fallback>
            <div class="h-8 w-8" />
          </template>
        </ClientOnly>

        <template v-if="authStore.loggedIn && authStore.user">
          <NotificationBell />

          <div
            class="hidden sm:flex items-center gap-1.5 rounded-lg border border-border bg-secondary/60 px-2.5 py-1 text-xs transition-colors cursor-pointer hover:border-primary/50"
            :title="authStore.isGuest ? 'Click to upgrade your guest account' : 'Manage your account profile & password'"
            @click="
              () => {
                if (authStore.isGuest) {
                  activeTab = 'upgrade'
                  authStore.openUpgradeModal()
                } else {
                  router.push('/account')
                }
              }
            "
          >
            <LucideIcon
              :name="authStore.isGuest ? 'user' : 'shield-check'"
              class="h-3.5 w-3.5 text-primary"
            />
            <span class="font-semibold text-foreground truncate max-w-[110px]">{{ authStore.user.name }}</span>
            <Badge :variant="authStore.isGuest ? 'warning' : 'success'" class="px-1.5 py-0 text-[10px]">
              {{ authStore.isGuest ? 'Guest' : 'Saved' }}
            </Badge>
          </div>

          <Button
            v-if="authStore.isGuest"
            size="sm"
            variant="default"
            icon="user-check"
            class="font-semibold"
            @click="
              () => {
                activeTab = 'upgrade'
                authStore.openUpgradeModal()
              }
            "
          >
            <span class="hidden sm:inline">Register / Save Account</span>
            <span class="sm:hidden">Save</span>
          </Button>

          <Button
            size="sm"
            variant="ghost"
            icon="log-out"
            aria-label="Sign out"
            @click="handleLogout"
          />
        </template>

        <template v-else>
          <Button
            size="sm"
            variant="outline"
            icon="user"
            @click="
              () => {
                activeTab = 'login'
                authStore.openUpgradeModal()
              }
            "
          >
            Sign In / Guest
          </Button>
        </template>
      </div>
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
  </header>
</template>
