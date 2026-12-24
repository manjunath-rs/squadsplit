export interface OutingExpirationInput {
  eventDate?: string | Date | null
  endDate?: string | Date | null
  category?: string | null
  status?: string | null
}

export interface OutingExpirationOptions {
  hasExpenses?: boolean
  now?: Date
}

/**
 * Returns true when an outing is still in `planning` status with no logged expenses
 * and its scheduled date/time has passed.
 * - For `restaurant`: expires immediately after the `eventDate` timestamp.
 * - For `trip`: uses `endDate` (if present) or `eventDate`, expiring after 23:59:59.999 of that day.
 * - For other categories (`party`, `outing`): expires after 23:59:59.999 of `eventDate`.
 */
export function isOutingPlanExpired(
  outing?: OutingExpirationInput | null,
  options: OutingExpirationOptions = {},
): boolean {
  if (!outing || !outing.eventDate || outing.status !== 'planning' || options.hasExpenses) {
    return false
  }

  const targetValue =
    outing.category === 'trip' && outing.endDate ? outing.endDate : outing.eventDate
  const parsed = targetValue instanceof Date ? targetValue : new Date(targetValue)
  if (Number.isNaN(parsed.getTime())) {
    return false
  }

  const now = options.now ?? new Date()
  if (outing.category === 'restaurant') {
    return parsed.getTime() < now.getTime()
  }

  const endOfDay = new Date(parsed)
  endOfDay.setHours(23, 59, 59, 999)
  return endOfDay.getTime() < now.getTime()
}
