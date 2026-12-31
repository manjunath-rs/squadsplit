import type { UserRecord } from '../models/user.model.js'
import type { SessionUser } from '../utils/session.js'

/**
 * Whitelists public user fields so sensitive columns (`passwordHash`) are never exposed.
 */
export function renderSessionUser(user: UserRecord | SessionUser): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? null,
    phone: user.phone ?? null,
    avatarUrl: user.avatarUrl ?? null,
    authProvider: user.authProvider,
  }
}

export function renderMeResponse(user: SessionUser | undefined) {
  return { user: user ? renderSessionUser(user) : null }
}

export function renderCheckEmailResponse(
  meta: { authProvider: 'guest' | 'google' | 'email'; hasPassword: boolean } | null,
) {
  if (!meta) {
    return {
      exists: false,
      authProvider: null,
      hasPassword: false,
    }
  }
  return {
    exists: true,
    authProvider: meta.authProvider,
    hasPassword: meta.hasPassword,
  }
}

export function renderAuthResponse(
  user: UserRecord | SessionUser,
  token: string,
  extra?: { upgradedFromGuest?: boolean },
) {
  return {
    user: renderSessionUser(user),
    token,
    ...(extra?.upgradedFromGuest !== undefined
      ? { upgradedFromGuest: extra.upgradedFromGuest }
      : {}),
  }
}

export function renderLogoutResponse() {
  return { success: true }
}
