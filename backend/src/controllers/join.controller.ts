import type { Request, Response } from 'express'
import { nanoid } from 'nanoid'
import { ensureSchemaExtensions } from '../db/index.js'
import {
  MemberModel,
  NotificationModel,
  OutingModel,
  UserModel,
} from '../models/index.js'
import { AuthView, JoinView } from '../views/index.js'
import { looksLikeEmail } from '../schemas/auth.js'
import type { JoinOutingByCodeInput } from '../schemas/outing.js'
import { createHttpError } from '../utils/errors.js'
import { findRegisteredNameConflict } from '../utils/inviteMatch.js'
import { createNotifications } from '../utils/notifications.js'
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

  const existingMembers = await MemberModel.listMembersByOuting(outing.id)

  let currentUser: SessionUser | undefined = req.user
  let issuedToken: string | undefined

  if (!currentUser) {
    let displayName = body.guestName?.trim()

    if (!displayName && body.claimMemberId) {
      const claimedPlaceholder = existingMembers.find((m) => m.id === body.claimMemberId)
      displayName = claimedPlaceholder?.displayName
    }

    if (!displayName || displayName.length < 2) {
      throw createHttpError(400, 'Please enter your name to join this outing.')
    }

    if (looksLikeEmail(displayName)) {
      throw createHttpError(
        400,
        'Please enter your display name (not your email address), or sign in with your email first.',
      )
    }

    // Prevent silently creating a duplicate Guest user when the typed name matches a registered user
    if (!body.forceNewGuest) {
      const outingLinkedUserIds = Array.from(
        new Set(
          existingMembers
            .filter((m) => m.joinStatus !== 'rejected' && m.userId)
            .map((m) => m.userId!),
        ),
      )

      const { outingLinkedUsers, globalNameUsers } =
        await UserModel.findUsersForConflictCheck(outingLinkedUserIds, displayName)

      const conflict = findRegisteredNameConflict(
        displayName,
        outingLinkedUsers,
        globalNameUsers,
      )

      if (conflict) {
        throw createHttpError(
          409,
          `A registered account already exists for ${conflict.matchedName}. Sign in so this outing links to your saved account.`,
          {
            requiresSignIn: true,
            matchedName: conflict.matchedName,
            maskedEmail: conflict.maskedEmail,
          },
        )
      }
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

  // 2. Check if user is already linked to a member slot in this outing (unless testing as another friend)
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

    if (body.rsvpStatus && body.rsvpStatus !== 'pending') {
      try {
        await NotificationModel.markInviteNotificationsRead(currentUser.id, outing.id)
      } catch {
        // Non-fatal
      }

      if (
        existingByUserId.rsvpStatus === 'pending' &&
        outing.organizerId &&
        outing.organizerId !== currentUser.id
      ) {
        const verbMap = {
          going: 'accepted your invite to',
          maybe: 'marked Maybe for',
          not_going: 'declined your invite to',
        } as const
        await createNotifications([
          {
            userId: outing.organizerId,
            actorUserId: currentUser.id,
            outingId: outing.id,
            type: 'rsvp_updated',
            title: `${existingByUserId.displayName} responded to ${outing.title}`,
            body: `${existingByUserId.displayName} ${verbMap[body.rsvpStatus]} "${outing.title}".`,
            actionUrl: `/outings/${outing.id}`,
          },
        ])
      }
    }

    const outingStatus = await MemberModel.maybeAutoActivateOuting(
      outing.id,
      outing.status,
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

  // Determine whether the matched slot can be claimed/linked to currentUser
  let canUseMatchedSlot = Boolean(matchedExistingSlot)
  let nextUserIdForMatchedSlot: string | null = null

  if (matchedExistingSlot) {
    if (!matchedExistingSlot.userId) {
      // Unclaimed placeholder slot — link to currentUser (unless testing as another friend)
      nextUserIdForMatchedSlot = body.asAnotherFriend ? null : currentUser.id
    } else if (matchedExistingSlot.userId === currentUser.id) {
      nextUserIdForMatchedSlot = currentUser.id
    } else if (!body.asAnotherFriend && currentUser.authProvider !== 'guest') {
      // If a registered user accepts an invite matching a slot owned by a temporary guest user,
      // upgrade/link that slot to the registered account so it appears on their dashboard.
      const existingSlotOwner = await UserModel.findUserById(matchedExistingSlot.userId)
      if (existingSlotOwner?.authProvider === 'guest') {
        nextUserIdForMatchedSlot = currentUser.id
      } else if (!body.claimMemberId) {
        // Different registered user with the same display name — create a separate member row
        canUseMatchedSlot = false
      } else {
        nextUserIdForMatchedSlot = matchedExistingSlot.userId
      }
    } else if (!body.asAnotherFriend && !body.claimMemberId) {
      // Different user already owns this slot and currentUser is a guest — create a separate member row
      canUseMatchedSlot = false
    } else {
      nextUserIdForMatchedSlot = matchedExistingSlot.userId
    }
  }

  if (matchedExistingSlot && canUseMatchedSlot) {
    const isAlreadyActive =
      matchedExistingSlot.joinStatus === 'joined' ||
      matchedExistingSlot.joinStatus === 'pending_approval'

    const nextJoinStatus = isAlreadyActive
      ? matchedExistingSlot.joinStatus
      : targetJoinStatus

    const updatedMember = await MemberModel.updateMemberById(matchedExistingSlot.id, {
      userId: nextUserIdForMatchedSlot,
      joinStatus: nextJoinStatus,
      rsvpStatus: body.rsvpStatus || matchedExistingSlot.rsvpStatus,
      upiId: body.upiId || matchedExistingSlot.upiId || null,
    })

    const outingStatus = await MemberModel.maybeAutoActivateOuting(
      outing.id,
      outing.status,
    )

    res.json(
      JoinView.renderJoinResult({
        outingId: outing.id,
        outingStatus,
        member: updatedMember || matchedExistingSlot,
        claimedExisting:
          !isAlreadyActive || matchedExistingSlot.userId !== nextUserIdForMatchedSlot,
        alreadyJoined:
          isAlreadyActive && matchedExistingSlot.userId === nextUserIdForMatchedSlot,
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
