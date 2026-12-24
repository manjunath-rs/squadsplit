import { defineStore } from 'pinia'
import type { GuestAuthInput, EmailLoginInput, EmailRegisterInput } from '~~/shared/schemas/auth'
import type { SessionUser } from '~/composables/useUserSession'

export const useAuthStore = defineStore('auth', () => {
  const { loggedIn, user, fetch: refreshSession, setUser, clear } = useUserSession()
  const isAuthModalOpen = ref(false)
  const authModalTab = ref<'login' | 'upgrade' | 'guest'>('login')
  const isSubmitting = ref(false)

  const isGuest = computed(() => loggedIn.value && user.value?.authProvider === 'guest')
  const isFullAccount = computed(
    () =>
      loggedIn.value &&
      (user.value?.authProvider === 'email' || user.value?.authProvider === 'google'),
  )
  const hasSyncedAccount = ref(false)

  async function syncAccount(force = false) {
    if (!loggedIn.value) return null
    if (hasSyncedAccount.value && !force) return user.value
    try {
      const res = await apiFetch<{ user: SessionUser }>('/api/account/me')
      if (res.user) {
        setUser({
          id: res.user.id,
          name: res.user.name,
          email: res.user.email ?? null,
          phone: res.user.phone ?? null,
          avatarUrl: res.user.avatarUrl ?? null,
          authProvider: res.user.authProvider,
        })
      }
      hasSyncedAccount.value = true
      return res.user
    } catch {
      return null
    }
  }

  async function signInAsGuest(payload: GuestAuthInput) {
    isSubmitting.value = true
    try {
      const response = await apiFetch<{ user: SessionUser; token?: string }>('/api/auth/guest', {
        method: 'POST',
        body: payload,
      })
      setUser(response.user)
      await refreshSession()
      return response.user
    } finally {
      isSubmitting.value = false
    }
  }

  async function registerOrUpgradeWithEmail(payload: EmailRegisterInput) {
    isSubmitting.value = true
    try {
      const response = await apiFetch<{
        user: SessionUser
        token?: string
        upgradedFromGuest?: boolean
      }>('/api/auth/register', {
        method: 'POST',
        body: payload,
      })
      setUser(response.user)
      await refreshSession()
      isAuthModalOpen.value = false
      return response
    } finally {
      isSubmitting.value = false
    }
  }

  async function loginWithEmail(payload: EmailLoginInput) {
    isSubmitting.value = true
    try {
      const response = await apiFetch<{ user: SessionUser; token?: string }>('/api/auth/login', {
        method: 'POST',
        body: payload,
      })
      setUser(response.user)
      await refreshSession()
      isAuthModalOpen.value = false
      return response.user
    } finally {
      isSubmitting.value = false
    }
  }

  async function logout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Ignore network errors on logout and still clear client session
    }
    await clear()
    hasSyncedAccount.value = false
    const notificationsStore = useNotificationsStore()
    notificationsStore.clear()
    const outingStore = useOutingStore()
    outingStore.outings = []
    outingStore.currentOuting = null
    outingStore.members = []
    outingStore.expenses = []
    outingStore.frequentFriends = []
    outingStore.memberBalances = []
    outingStore.suggestedSettlements = []
    outingStore.settlementHistory = []
    await navigateTo('/', { replace: true })
  }

  function openUpgradeModal(tab?: 'login' | 'upgrade' | 'guest') {
    authModalTab.value = tab ?? (isGuest.value ? 'upgrade' : 'login')
    isAuthModalOpen.value = true
  }

  return {
    loggedIn,
    user,
    isGuest,
    isFullAccount,
    isAuthModalOpen,
    authModalTab,
    isSubmitting,
    refreshSession,
    syncAccount,
    signInAsGuest,
    registerOrUpgradeWithEmail,
    loginWithEmail,
    logout,
    openUpgradeModal,
  }
})
