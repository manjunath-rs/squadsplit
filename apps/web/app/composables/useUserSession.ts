export interface SessionUser {
  id: string
  name: string
  email?: string | null
  phone?: string | null
  avatarUrl?: string | null
  authProvider: 'guest' | 'google' | 'email'
}

export function useUserSession() {
  const user = useState<SessionUser | null>('squadsplit:session-user', () => null)
  const ready = useState<boolean>('squadsplit:session-ready', () => false)
  const loggedIn = computed(() => Boolean(user.value?.id))

  async function fetch() {
    try {
      const data = await apiFetch<{ user: SessionUser | null }>('/api/auth/me')
      user.value = data?.user ?? null
    } catch {
      user.value = null
    } finally {
      ready.value = true
    }
    return user.value
  }

  function setUser(nextUser: SessionUser | null) {
    user.value = nextUser
    ready.value = true
  }

  async function clear() {
    user.value = null
    ready.value = true
  }

  return {
    loggedIn,
    user,
    ready,
    fetch,
    setUser,
    clear,
  }
}
