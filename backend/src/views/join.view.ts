import type { OutingRecord } from '../models/outing.model.js'
import type { MemberRecord } from '../models/member.model.js'
import type { SessionUser } from '../utils/session.js'

export function renderInvitePreview(params: {
  outing: OutingRecord
  members: MemberRecord[]
  currentUser?: SessionUser
}) {
  const { outing, members, currentUser } = params

  const organizer = members.find((m) => m.role === 'organizer')
  const unclaimedMembers = members
    .filter((m) => m.joinStatus === 'unclaimed' && !m.userId)
    .map((m) => ({
      id: m.id,
      displayName: m.displayName,
      rsvpStatus: m.rsvpStatus,
    }))

  const sessionUserId = currentUser?.id
  const sessionUserName = currentUser?.name?.trim().toLowerCase()

  const existingMyMember = sessionUserId
    ? members.find((m) => m.userId === sessionUserId && m.joinStatus !== 'rejected') ||
      (sessionUserName
        ? members.find(
            (m) =>
              (m.joinStatus === 'joined' || m.joinStatus === 'pending_approval') &&
              m.displayName.trim().toLowerCase() === sessionUserName,
          )
        : null) ||
      null
    : null

  const seenNames = new Set<string>()
  const activeMembers = members.filter((m) => {
    if (m.joinStatus === 'rejected') return false
    const norm = m.displayName.trim().toLowerCase()
    if (seenNames.has(norm)) return false
    seenNames.add(norm)
    return true
  })

  return {
    outing: {
      id: outing.id,
      title: outing.title,
      description: outing.description,
      category: outing.category,
      location: outing.location,
      eventDate: outing.eventDate,
      endDate: outing.endDate,
      travelMode: outing.travelMode,
      estimatedBudget: outing.estimatedBudget,
      currency: outing.currency,
      joinPolicy: outing.joinPolicy,
      status: outing.status,
      organizerName: organizer?.displayName || 'Organizer',
      memberCount: activeMembers.length,
    },
    squadMembers: activeMembers.map((m) => ({
      id: m.id,
      displayName: m.displayName,
      role: m.role,
      joinStatus: m.joinStatus,
      rsvpStatus: m.rsvpStatus,
    })),
    unclaimedMembers,
    existingMyMember: existingMyMember
      ? {
          id: existingMyMember.id,
          displayName: existingMyMember.displayName,
          joinStatus: existingMyMember.joinStatus,
          rsvpStatus: existingMyMember.rsvpStatus,
        }
      : null,
  }
}

export function renderJoinResult(params: {
  outingId: string
  outingStatus: OutingRecord['status']
  member: MemberRecord
  alreadyJoined?: boolean
  claimedExisting?: boolean
  token?: string
}) {
  return {
    outingId: params.outingId,
    outingStatus: params.outingStatus,
    member: params.member,
    ...(params.alreadyJoined !== undefined ? { alreadyJoined: params.alreadyJoined } : {}),
    ...(params.claimedExisting !== undefined
      ? { claimedExisting: params.claimedExisting }
      : {}),
    ...(params.token ? { token: params.token } : {}),
  }
}
