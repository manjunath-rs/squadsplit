import type { OutingListItem, OutingRecord } from '../models/outing.model.js'
import type { MemberRecord } from '../models/member.model.js'
import type { EnrichedPoll } from '../models/poll.model.js'

export function renderOutingsList(outings: OutingListItem[]) {
  return { outings }
}

export function renderOuting(outing: OutingRecord | undefined) {
  return { outing }
}

export function renderOutingHub(params: {
  outing: OutingRecord
  members: MemberRecord[]
  myMember: MemberRecord
  polls: EnrichedPoll[]
  totalSpent: number
}) {
  const { outing, members, myMember, polls, totalSpent } = params

  return {
    outing,
    members,
    myMember,
    polls,
    summary: {
      totalSpent,
      memberCount: members.filter(
        (m) => m.joinStatus !== 'rejected' && m.rsvpStatus !== 'not_going',
      ).length,
      goingCount: members.filter(
        (m) => m.rsvpStatus === 'going' && m.joinStatus !== 'rejected',
      ).length,
      pendingApprovalCount: members.filter((m) => m.joinStatus === 'pending_approval').length,
      unclaimedCount: members.filter((m) => m.joinStatus === 'unclaimed').length,
    },
  }
}

export function renderOutingDeleted(id: string) {
  return { deleted: true, id }
}

export function renderOutingDeleteCancelled(outing: OutingRecord | undefined) {
  return { deleted: false, outing }
}

export function renderOutingDeletePending(outing: OutingRecord | undefined) {
  return { deleted: false, deletePending: true, outing }
}

export function renderMember(
  member: MemberRecord | undefined,
  outingStatus?: OutingRecord['status'],
) {
  return {
    member,
    ...(outingStatus !== undefined ? { outingStatus } : {}),
  }
}
