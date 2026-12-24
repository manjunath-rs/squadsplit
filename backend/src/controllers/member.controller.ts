import type { Request, Response } from 'express'
import { nanoid } from 'nanoid'
import { ensureSchemaExtensions } from '../db/index.js'
import { MemberModel, NotificationModel } from '../models/index.js'
import type { NewMemberRecord } from '../models/member.model.js'
import { OutingView } from '../views/index.js'
import type { AddManualMemberInput, UpdateMemberInput } from '../schemas/outing.js'
import { requireOutingMember } from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'
import {
  matchKnownFriend,
  resolveKnownFriendUserMap,
} from '../utils/friendLinking.js'
import { createNotifications } from '../utils/notifications.js'

export async function addManualMember(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  const { user, member: requesterMember, outing } = await requireOutingMember(
    req,
    outingId,
  )

  const body = req.body as AddManualMemberInput
  const normalizedTargetName = body.displayName.trim().toLowerCase()

  const existingMembers = await MemberModel.listMembersByOuting(outingId)

  const knownFriendMap = await resolveKnownFriendUserMap(user.id)
  const matchedFriend = matchKnownFriend(
    {
      displayName: body.displayName,
      userId: body.userId || null,
      upiId: body.upiId || null,
    },
    knownFriendMap,
  )

  const duplicateMember = existingMembers.find(
    (m) =>
      m.displayName.trim().toLowerCase() === normalizedTargetName ||
      (matchedFriend && m.userId && m.userId === matchedFriend.userId),
  )

  if (duplicateMember) {
    if (duplicateMember.joinStatus !== 'rejected') {
      throw createHttpError(
        409,
        `${duplicateMember.displayName} is already in this outing.`,
      )
    }

    const reactivatedUserId = duplicateMember.userId || matchedFriend?.userId || null
    const isLinkedReactivation = Boolean(reactivatedUserId)

    const reactivatedMember = await MemberModel.updateMemberById(duplicateMember.id, {
      displayName: body.displayName.trim(),
      userId: reactivatedUserId,
      upiId: body.upiId || duplicateMember.upiId || matchedFriend?.upiId || null,
      joinStatus: isLinkedReactivation ? 'joined' : 'unclaimed',
      rsvpStatus: isLinkedReactivation ? 'pending' : body.rsvpStatus || 'going',
    })

    if (reactivatedUserId && reactivatedUserId !== user.id) {
      await createNotifications([
        {
          userId: reactivatedUserId,
          actorUserId: user.id,
          outingId,
          type: 'outing_invite',
          title: `Invited to ${outing.title || 'an outing'}`,
          body: `${requesterMember.displayName} added you to "${outing.title || 'an outing'}". Tap to accept or decline.`,
          actionUrl: `/outings/${outingId}`,
        },
      ])
    }

    res.json(OutingView.renderMember(reactivatedMember))
    return
  }

  const alreadyLinkedUserIds = new Set(
    existingMembers
      .filter((m) => m.joinStatus !== 'rejected' && m.userId)
      .map((m) => m.userId!),
  )
  const linkedFriend =
    matchedFriend && !alreadyLinkedUserIds.has(matchedFriend.userId)
      ? matchedFriend
      : null

  const newMember = await MemberModel.createMember({
    id: `mem_${nanoid(10)}`,
    outingId,
    userId: linkedFriend ? linkedFriend.userId : null,
    displayName: body.displayName.trim(),
    upiId: body.upiId || linkedFriend?.upiId || null,
    role: 'member',
    joinStatus: linkedFriend ? 'joined' : 'unclaimed',
    rsvpStatus: linkedFriend ? 'pending' : body.rsvpStatus,
  })

  if (linkedFriend && newMember) {
    await createNotifications([
      {
        userId: linkedFriend.userId,
        actorUserId: user.id,
        outingId,
        type: 'outing_invite',
        title: `Invited to ${outing.title || 'an outing'}`,
        body: `${requesterMember.displayName} added you to "${outing.title || 'an outing'}". Tap to RSVP.`,
        actionUrl: `/outings/${outingId}`,
      },
    ])
  }

  res.status(201).json(OutingView.renderMember(newMember))
}

export async function updateMember(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  const targetMemberId = String(req.params.memberId)
  const { user, member: requesterMember, outing } = await requireOutingMember(
    req,
    outingId,
  )
  const body = req.body as UpdateMemberInput

  const targetMember = await MemberModel.findMemberById(outingId, targetMemberId)
  if (!targetMember) {
    throw createHttpError(404, 'Member not found in this outing.')
  }

  const isOrganizer = requesterMember.role === 'organizer'
  const isSelf = requesterMember.id === targetMember.id

  if (body.joinStatus !== undefined && !isOrganizer) {
    throw createHttpError(
      403,
      'Only the outing organizer can approve or reject join requests.',
    )
  }

  if (!isOrganizer && !isSelf && targetMember.joinStatus !== 'unclaimed') {
    throw createHttpError(
      403,
      'You can only update your own profile or unclaimed members.',
    )
  }

  const updateFields: Partial<NewMemberRecord> = {}
  if (body.displayName !== undefined) updateFields.displayName = body.displayName
  if (body.upiId !== undefined) updateFields.upiId = body.upiId
  if (body.joinStatus !== undefined) updateFields.joinStatus = body.joinStatus
  if (body.rsvpStatus !== undefined) updateFields.rsvpStatus = body.rsvpStatus

  const updated = await MemberModel.updateMemberById(targetMemberId, updateFields)

  // Clean up stale invite notifications when an organizer removes a member
  if (body.joinStatus === 'rejected' && targetMember.userId) {
    try {
      await NotificationModel.deleteInviteNotifications(targetMember.userId, outingId)
    } catch {
      // Non-fatal cleanup error
    }
  }

  // When an invited member responds to their pending RSVP, mark invite read & notify organizer
  if (
    isSelf &&
    targetMember.rsvpStatus === 'pending' &&
    body.rsvpStatus &&
    body.rsvpStatus !== 'pending'
  ) {
    try {
      await NotificationModel.markInviteNotificationsRead(user.id, outingId)
    } catch {
      // Non-fatal cleanup error
    }

    if (outing.organizerId && outing.organizerId !== user.id) {
      const verbMap = {
        going: 'accepted your invite to',
        maybe: 'marked Maybe for',
        not_going: 'declined your invite to',
      } as const
      const actionPhrase = verbMap[body.rsvpStatus]

      await createNotifications([
        {
          userId: outing.organizerId,
          actorUserId: user.id,
          outingId,
          type: 'rsvp_updated',
          title: `${targetMember.displayName} responded to ${outing.title}`,
          body: `${targetMember.displayName} ${actionPhrase} "${outing.title}".`,
          actionUrl: `/outings/${outingId}`,
        },
      ])
    }
  }

  const outingStatus = await MemberModel.maybeAutoActivateOuting(outingId, outing.status)

  res.json(OutingView.renderMember(updated, outingStatus))
}
