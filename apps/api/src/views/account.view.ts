import type { UserRecord } from '../models/user.model.js'
import { renderSessionUser } from './auth.view.js'

export function renderAccountMe(
  user: UserRecord,
  stats: { outingsCount: number; organizedCount: number },
) {
  return {
    user: {
      ...renderSessionUser(user),
      hasPassword: Boolean(user.passwordHash),
      createdAt: user.createdAt,
      outingsCount: stats.outingsCount,
      organizedCount: stats.organizedCount,
    },
  }
}

export function renderAccountProfile(user: UserRecord) {
  return {
    user: {
      ...renderSessionUser(user),
      hasPassword: Boolean(user.passwordHash),
      createdAt: user.createdAt,
    },
  }
}

export function renderPasswordUpdated() {
  return { updated: true }
}
