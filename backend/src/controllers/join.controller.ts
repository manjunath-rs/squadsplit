import type { Request, Response } from 'express'
import { nanoid } from 'nanoid'
import { ensureSchemaExtensions } from '../db/index.js'
import { MemberModel, OutingModel, UserModel } from '../models/index.js'
import { AuthView, JoinView } from '../views/index.js'
import type { JoinOutingByCodeInput } from '../schemas/outing.js'
import { createHttpError } from '../utils/errors.js'
import { createSession, type SessionUser } from '../utils/session.js'

export async function getInvitePreview(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const inviteCode = String(req.params.code)

  const outing = await OutingModel.findOutingByInviteCode(inviteCode)
  if (!outing || !outing.inviteEnabled) {
    throw createHttpError(
      404,
      'This invite link is invalid or has been disabled by the organizer.',
    )
  }

  const members = await MemberModel.listMembersByOuting(outing.id)

  res.json(
    JoinView.renderInvitePreview({
      outing,
      members,
      currentUser: req.user,
    }),
  )
}

export async function joinByInviteCode(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const inviteCode = String(req.params.code)
  const body = req.body as JoinOutingByCodeInput

  const outing = await OutingModel.findOutingByInviteCode(inviteCode)
  if (!outing || !outing.inviteEnabled) {
    throw createHttpError(404, 'This invite link is invalid or has been disabled.')
  }

  if (outing.status === 'settling' || outing.status === 'completed') {
    throw createHttpError(
      403,
      'This outing has already moved to Settling Up / Completed and is closed to new members.',
    )
  }

  let currentUser: SessionUser | undefined = req.user
  let issuedToken: string | undefined

  if (!currentUser) {
    let displayName = body.guestName?.trim()

    if (!displayName && body.claimMemberId) {
      const claimedPlaceholder = await MemberModel.findMemberById(
        outing.id,
        body.claimMemberId,
      )
      displayName = claimedPlaceholder?.displayName
    }

    if (!displayName || displayName.length < 2) {
      throw createHttpError(400, 'Please enter your name to join this outing.')
    }

    const createdGuest = await UserModel.createUser({
      id: `usr_${nanoid(12)}`,
      name: displayName,
      phone: body.guestPhone || null,
      authProvider: 'guest',
    })

    currentUser = AuthView.renderSessionUser(createdGuest)
    issuedToken = await createSession(currentUser.id, res)
  }

  const existingMembers = await MemberModel.listMembersByOuting(outing.id)

  const existingByUserId = body.asAnotherFriend
    ? undefined
    : existingMembers.find((m) => m.userId === currentUser!.id)

  if (existingByUserId) {
    const updatedByUserId = await MemberModel.updateMemberById(existingByUserId.id, {
      rsvpStatus: body.rsvpStatus || existingByUserId.rsvpStatus,
      upiId: body.upiId || existingByUserId.upiId || null,
      joinStatus:
        existingByUserId.joinStatus === 'rejected'
          ? outing.joinPolicy === 'auto_approve'
            ? 'joined'
            : 'pending_approval'
          : existingByUserId.joinStatus,
    })

    const outingStatus = await MemberModel.maybeAutoActivateOuting(
      outing.id,
      outing.status,
      true,
    )

    res.json(
      JoinView.renderJoinResult({
        outingId: outing.id,
        outingStatus,
        member: updatedByUserId || existingByUserId,
        alreadyJoined: true,
        token: issuedToken,
      }),
    )
    return
  }

  const targetJoinStatus =
    outing.joinPolicy === 'auto_approve' ? ('joined' as const) : ('pending_approval' as const)

  const effectiveDisplayName = (body.guestName?.trim() || currentUser.name || '').trim()
  const normalizedTargetName = effectiveDisplayName.toLowerCase()

  const statusPriority: Record<string, number> = {
    joined: 1,
    pending_approval: 2,
    unclaimed: 3,
    rejected: 4,
  }

  const matchedExistingSlot =
    (body.claimMemberId
      ? existingMembers.find((m) => m.id === body.claimMemberId)
      : undefined) ||
    (normalizedTargetName
      ? [...existingMembers]
          .filter((m) => m.displayName.trim().toLowerCase() === normalizedTargetName)
          .sort(
            (a, b) =>
              (statusPriority[a.joinStatus] || 99) - (statusPriority[b.joinStatus] || 99),
          )[0]
      : undefined)

  if (matchedExistingSlot) {
    const isAlreadyActive =
      matchedExistingSlot.joinStatus === 'joined' ||
      matchedExistingSlot.joinStatus === 'pending_approval'

    const nextJoinStatus = isAlreadyActive
      ? matchedExistingSlot.joinStatus
      : targetJoinStatus

    const nextUserId =
      matchedExistingSlot.userId || (body.asAnotherFriend ? null : currentUser.id)

    const updatedMember = await MemberModel.updateMemberById(matchedExistingSlot.id, {
      userId: nextUserId,
      joinStatus: nextJoinStatus,
      rsvpStatus: body.rsvpStatus || matchedExistingSlot.rsvpStatus,
      upiId: body.upiId || matchedExistingSlot.upiId || null,
    })

    const outingStatus = await MemberModel.maybeAutoActivateOuting(
      outing.id,
      outing.status,
      true,
    )

    res.json(
      JoinView.renderJoinResult({
        outingId: outing.id,
        outingStatus,
        member: updatedMember || matchedExistingSlot,
        claimedExisting: !isAlreadyActive,
        alreadyJoined: isAlreadyActive,
        token: issuedToken,
      }),
    )
    return
  }

  const newMember = await MemberModel.createMember({
    id: `mem_${nanoid(10)}`,
    outingId: outing.id,
    userId: body.asAnotherFriend ? null : currentUser.id,
    displayName: body.guestName?.trim() || currentUser.name,
    upiId: body.upiId || null,
    role: 'member',
    joinStatus: targetJoinStatus,
    rsvpStatus: body.rsvpStatus || 'going',
  })

  const outingStatus = await MemberModel.maybeAutoActivateOuting(
    outing.id,
    outing.status,
    true,
  )

  res.status(201).json(
    JoinView.renderJoinResult({
      outingId: outing.id,
      outingStatus,
      member: newMember,
      claimedExisting: false,
      token: issuedToken,
    }),
  )
}
