<script setup lang="ts">
import { emailRegisterSchema, looksLikeEmail } from '~~/shared/schemas/auth'
import { changeMyPasswordSchema, updateMyProfileSchema } from '~~/shared/schemas/user'

interface AccountProfileResponse {
  user: {
    id: string
    name: string
    email?: string | null
    phone?: string | null
    avatarUrl?: string | null
    authProvider: 'guest' | 'google' | 'email'
    hasPassword: boolean
    createdAt: string
    outingsCount: number
    organizedCount: number
  }
}

const authStore = useAuthStore()
const toast = useToast()

const isLoading = ref(false)
const isSavingProfile = ref(false)
const isChangingPassword = ref(false)
const accountData = ref<AccountProfileResponse['user'] | null>(null)

const profileForm = reactive({
  name: '',
  phone: '',
})

const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const showCurrentPassword = ref(false)
const showNewPassword = ref(false)
const showConfirmPassword = ref(false)

const saveAccountForm = reactive({
  name: '',
  email: '',
  password: '',
  phone: '',
})
const showSaveAccountPassword = ref(false)
const isSavingGuestAccount = ref(false)

async function loadAccount() {
  if (!authStore.loggedIn) {
    accountData.value = null
    return
  }
  try {
    isLoading.value = true
    const res = await apiFetch<AccountProfileResponse>('/api/account/me')
    accountData.value = res.user
    profileForm.name = res.user.name || ''
    profileForm.phone = res.user.phone || ''
    if (res.user.authProvider === 'guest') {
      if (looksLikeEmail(res.user.name || '')) {
        saveAccountForm.email = (res.user.name || '').trim().toLowerCase()
        saveAccountForm.name = ''
      } else {
        saveAccountForm.name = res.user.name || ''
      }
      saveAccountForm.phone = res.user.phone || ''
    }
    await authStore.refreshSession()
  } catch (err: any) {
    toast.add({
      title: 'Could not load account',
      description: err?.data?.statusMessage || err?.message || 'Please try signing in again.',
      variant: 'destructive',
    })
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  loadAccount()
})

watch(
  () => authStore.loggedIn,
  (logged) => {
    if (logged) {
      loadAccount()
    } else {
      accountData.value = null
    }
  },
)

const userInitials = computed(() => {
  const name = accountData.value?.name || authStore.user?.name || 'U'
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')
})

function formatDate(iso?: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

async function handleSaveProfile() {
  try {
    const parsed = updateMyProfileSchema.parse(profileForm)
    isSavingProfile.value = true
    const res = await apiFetch<{ user: AccountProfileResponse['user'] }>('/api/account/profile', {
      method: 'PATCH',
      body: parsed,
    })
    if (accountData.value) {
      accountData.value = {
        ...accountData.value,
        name: res.user.name,
        phone: res.user.phone,
      }
    }
    await authStore.refreshSession()
    toast.add({
      title: 'Profile updated',
      description: 'Your display name and phone number have been saved.',
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Update failed',
      description: err?.data?.statusMessage || err?.issues?.[0]?.message || err?.message || 'Could not update profile.',
      variant: 'destructive',
    })
  } finally {
    isSavingProfile.value = false
  }
}

async function handleChangePassword() {
  try {
    const parsed = changeMyPasswordSchema.parse(passwordForm)
    isChangingPassword.value = true
    await apiFetch('/api/account/password', {
      method: 'POST',
      body: parsed,
    })
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    showCurrentPassword.value = false
    showNewPassword.value = false
    showConfirmPassword.value = false
    if (accountData.value) {
      accountData.value.hasPassword = true
    }
    toast.add({
      title: 'Password updated',
      description: 'Use your new password the next time you sign in.',
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Password change failed',
      description:
        err?.data?.statusMessage || err?.issues?.[0]?.message || err?.message || 'Could not update password.',
      variant: 'destructive',
    })
  } finally {
    isChangingPassword.value = false
  }
}

async function handleSaveGuestAccount() {
  try {
    const parsed = emailRegisterSchema.parse(saveAccountForm)
    isSavingGuestAccount.value = true
    await authStore.registerOrUpgradeWithEmail(parsed)
    saveAccountForm.password = ''
    showSaveAccountPassword.value = false
    await loadAccount()
    toast.add({
      title: 'Account Saved!',
      description: 'Your guest outings and expenses are now permanently linked to your email.',
      variant: 'success',
    })
  } catch (err: any) {
    const statusCode = err?.statusCode || err?.response?.status
    toast.add({
      title: statusCode === 409 ? 'Email Already Registered' : 'Could not save account',
      description:
        err?.data?.statusMessage ||
        err?.issues?.[0]?.message ||
        err?.message ||
        'Please check your details.',
      variant: statusCode === 409 ? 'warning' : 'destructive',
    })
  } finally {
    isSavingGuestAccount.value = false
  }
}

async function handleLogout() {
  await authStore.logout()
  toast.add({
    title: 'Signed out',
    description: 'You have been signed out.',
    variant: 'default',
  })
}
</script>

<template>
  <div class="mx-auto w-full max-w-2xl px-4 sm:px-6 py-6 sm:py-10 space-y-6">
    <!-- Signed-out State -->
    <Card v-if="!authStore.loggedIn" class="p-8 text-center space-y-4">
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <LucideIcon name="user-circle" class="h-6 w-6" />
      </div>
      <div class="space-y-1">
        <h1 class="text-lg font-bold tracking-tight">Sign in to manage your account</h1>
        <p class="text-xs text-muted-foreground">
          Update your profile details, change your password, or sync your outings across devices.
        </p>
      </div>
      <div class="pt-1">
        <Button icon="log-in" @click="authStore.openUpgradeModal()">
          Sign In / Register
        </Button>
      </div>
    </Card>

    <template v-else>
      <!-- Header & Overview Card -->
      <Card>
        <CardContent class="p-5 sm:p-6">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="flex items-center gap-3.5 min-w-0">
              <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary font-extrabold text-base">
                {{ userInitials }}
              </div>
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h1 class="text-lg font-bold tracking-tight truncate">
                    {{ accountData?.name || authStore.user?.name }}
                  </h1>
                  <Badge :variant="authStore.isGuest ? 'warning' : 'success'" class="text-[10px]">
                    {{ authStore.isGuest ? 'Guest Session' : accountData?.authProvider === 'google' ? 'Google Account' : 'Email Account' }}
                  </Badge>
                </div>
                <p class="text-xs text-muted-foreground truncate">
                  {{ accountData?.email || authStore.user?.email || 'No email linked yet' }}
                </p>
                <p class="text-[11px] text-muted-foreground">
                  Member since {{ formatDate(accountData?.createdAt) }}
                  <span v-if="accountData"> • {{ accountData.outingsCount }} outings • {{ accountData.organizedCount }} organized</span>
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                to="/?filter=created"
                variant="outline"
                size="sm"
                icon="crown"
              >
                My Created Plans
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon="log-out"
                @click="handleLogout"
              >
                Sign Out
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Guest Save Account Card (Inline Upgrade Form) -->
      <Card v-if="authStore.isGuest" class="border-primary/30 bg-primary/5">
        <CardHeader>
          <CardTitle class="text-base flex items-center gap-2">
            <LucideIcon name="user-check" class="h-4 w-4 text-primary" />
            Save Your Guest Account
          </CardTitle>
          <CardDescription>
            Link a unique email and password to permanently save all your current outings, expenses, and balances.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form class="space-y-4" @submit.prevent="handleSaveGuestAccount">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <Label required>Your Name</Label>
                <Input
                  v-model="saveAccountForm.name"
                  icon="user"
                  placeholder="Your full name"
                  class="w-full"
                />
              </div>
              <div class="space-y-1.5">
                <Label required>Email Address</Label>
                <Input
                  v-model="saveAccountForm.email"
                  type="email"
                  icon="mail"
                  placeholder="you@example.com"
                  class="w-full"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <Label required>Password (min 6 chars)</Label>
                <Input
                  v-model="saveAccountForm.password"
                  :type="showSaveAccountPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  icon="lock"
                  placeholder="Create a password"
                  class="w-full"
                >
                  <template #trailing>
                    <button
                      type="button"
                      class="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      :aria-label="showSaveAccountPassword ? 'Hide password' : 'Show password'"
                      @click="showSaveAccountPassword = !showSaveAccountPassword"
                    >
                      <LucideIcon :name="showSaveAccountPassword ? 'eye-off' : 'eye'" class="h-4 w-4" />
                    </button>
                  </template>
                </Input>
              </div>
              <div class="space-y-1.5">
                <Label>Phone (optional)</Label>
                <Input
                  v-model="saveAccountForm.phone"
                  icon="phone"
                  placeholder="+91 98765 43210"
                  class="w-full"
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon="log-in"
                @click="authStore.openUpgradeModal()"
              >
                Already have an account? Sign In
              </Button>
              <Button type="submit" icon="check-circle" :loading="isSavingGuestAccount">
                Save Account &amp; Keep Outings
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <!-- Profile Details Form -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base flex items-center gap-2">
            <LucideIcon name="user-pen" class="h-4 w-4 text-primary" />
            Profile Details
          </CardTitle>
          <CardDescription>Update how your name and contact number appear in SquadSplit.</CardDescription>
        </CardHeader>
        <CardContent>
          <form class="space-y-4" @submit.prevent="handleSaveProfile">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <Label required>Display Name</Label>
                <Input
                  v-model="profileForm.name"
                  icon="user"
                  placeholder="Your full name"
                  class="w-full"
                  :disabled="isLoading"
                />
              </div>
              <div class="space-y-1.5">
                <Label>Phone Number</Label>
                <Input
                  v-model="profileForm.phone"
                  icon="phone"
                  placeholder="+91 98765 43210"
                  class="w-full"
                  :disabled="isLoading"
                />
              </div>
            </div>

            <div class="flex justify-end">
              <Button type="submit" icon="save" :loading="isSavingProfile" :disabled="isLoading">
                Save Profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <!-- Change Password Card (Registered Accounts Only) -->
      <Card v-if="!authStore.isGuest">
        <CardHeader>
          <CardTitle class="text-base flex items-center gap-2">
            <LucideIcon name="key-round" class="h-4 w-4 text-primary" />
            {{ accountData?.hasPassword ? 'Change Password' : 'Set a Password' }}
          </CardTitle>
          <CardDescription>
            {{
              accountData?.hasPassword
                ? 'Choose a strong password of at least 6 characters.'
                : 'Add a password so you can also sign in with your email address.'
            }}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form class="space-y-4" @submit.prevent="handleChangePassword">
            <div v-if="accountData?.hasPassword" class="space-y-1.5">
              <Label required>Current Password</Label>
              <Input
                v-model="passwordForm.currentPassword"
                :type="showCurrentPassword ? 'text' : 'password'"
                autocomplete="current-password"
                icon="lock"
                placeholder="Enter current password"
                class="w-full"
              >
                <template #trailing>
                  <button
                    type="button"
                    class="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    :aria-label="showCurrentPassword ? 'Hide password' : 'Show password'"
                    @click="showCurrentPassword = !showCurrentPassword"
                  >
                    <LucideIcon :name="showCurrentPassword ? 'eye-off' : 'eye'" class="h-4 w-4" />
                  </button>
                </template>
              </Input>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div class="space-y-1.5">
                <Label required>New Password</Label>
                <Input
                  v-model="passwordForm.newPassword"
                  :type="showNewPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  icon="lock"
                  placeholder="Min 6 characters"
                  class="w-full"
                >
                  <template #trailing>
                    <button
                      type="button"
                      class="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      :aria-label="showNewPassword ? 'Hide password' : 'Show password'"
                      @click="showNewPassword = !showNewPassword"
                    >
                      <LucideIcon :name="showNewPassword ? 'eye-off' : 'eye'" class="h-4 w-4" />
                    </button>
                  </template>
                </Input>
              </div>

              <div class="space-y-1.5">
                <Label required>Confirm New Password</Label>
                <Input
                  v-model="passwordForm.confirmPassword"
                  :type="showConfirmPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  icon="lock"
                  placeholder="Repeat new password"
                  class="w-full"
                >
                  <template #trailing>
                    <button
                      type="button"
                      class="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      :aria-label="showConfirmPassword ? 'Hide password' : 'Show password'"
                      @click="showConfirmPassword = !showConfirmPassword"
                    >
                      <LucideIcon :name="showConfirmPassword ? 'eye-off' : 'eye'" class="h-4 w-4" />
                    </button>
                  </template>
                </Input>
              </div>
            </div>

            <div class="flex justify-end">
              <Button type="submit" icon="key-round" :loading="isChangingPassword">
                Update Password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
