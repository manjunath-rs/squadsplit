export interface RegisteredCandidate {
  userId: string
  name: string
  email?: string | null
  authProvider: 'guest' | 'google' | 'email'
}

export interface RegisteredNameConflict {
  matchedName: string
  maskedEmail: string | null
}

/**
 * Masks an email address for safe UI hints without exposing full PII
 * (e.g. "aarav@example.com" -> "aa***@example.com").
 */
export function maskEmailAddress(email?: string | null): string | null {
  if (!email) return null
  const trimmed = email.trim()
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 0) return null
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex + 1)
  if (!domain) return null
  const visiblePrefix = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2)
  return `${visiblePrefix}***@${domain}`
}

/**
 * Checks if an unauthenticated visitor's typed displayName matches an already-registered
 * (email/google) user:
 * 1. First checks registered users already belonging to this outing (exact name OR unambiguous first-name match).
 * 2. Otherwise checks registered users matching exact normalized name across accounts.
 */
export function findRegisteredNameConflict(
  typedName: string,
  outingRegisteredCandidates: ReadonlyArray<RegisteredCandidate>,
  globalRegisteredCandidates: ReadonlyArray<RegisteredCandidate>,
): RegisteredNameConflict | null {
  const norm = typedName.trim().toLowerCase()
  if (!norm) return null

  const activeOutingRegistered = outingRegisteredCandidates.filter(
    (c) => c.authProvider !== 'guest',
  )

  // 1a. Exact name match among registered users in this outing
  const exactOutingMatch = activeOutingRegistered.find(
    (c) => c.name.trim().toLowerCase() === norm,
  )
  if (exactOutingMatch) {
    return {
      matchedName: exactOutingMatch.name.trim(),
      maskedEmail: maskEmailAddress(exactOutingMatch.email),
    }
  }

  // 1b. Unambiguous first-name match among registered users in this outing (e.g. "aarav" -> "Aarav Sharma")
  if (!norm.includes(' ')) {
    const firstNameMatches = activeOutingRegistered.filter((c) => {
      const firstToken = c.name.trim().toLowerCase().split(/\s+/)[0]
      return firstToken === norm
    })
    if (firstNameMatches.length === 1) {
      const only = firstNameMatches[0]!
      return {
        matchedName: only.name.trim(),
        maskedEmail: maskEmailAddress(only.email),
      }
    }
  }

  // 2. Exact name match across registered accounts globally
  const exactGlobalMatch = globalRegisteredCandidates.find(
    (c) => c.authProvider !== 'guest' && c.name.trim().toLowerCase() === norm,
  )
  if (exactGlobalMatch) {
    return {
      matchedName: exactGlobalMatch.name.trim(),
      maskedEmail: maskEmailAddress(exactGlobalMatch.email),
    }
  }

  return null
}
