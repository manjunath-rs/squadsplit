import type { Request, Response } from 'express'
import { nanoid } from 'nanoid'
import { MemberModel } from '../models/index.js'
import type { NewMemberRecord } from '../models/member.model.js'
import { OutingView } from '../views/index.js'
import type { AddManualMemberInput, UpdateMemberInput } from '../schemas/outing.js'
import { requireOutingMember } from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'

export async function addManualMember(req: Request, res: Response): Promise<void> {
  const outingId = String(req.params.id)
  await requireOutingMember(req, outingId)

  const body = req.body as AddManualMemberInput
  const normalizedTargetName = body.displayName.trim().toLowerCase()

  const existingMembers = await MemberModel.listMembersByOuting(outingId)
  const duplicateMember = existingMembers.find(
    (m) => m.displayName.trim().toLowerCase() === normalizedTargetName,
  )

  if (duplicateMember) {
    if (duplicateMember.joinStatus !== 'rejected') {
      throw createHttpError(
        409,
        `${duplicateMember.displayName} is already in this outing.`,
      )
    }

    const reactivatedMember = await MemberModel.updateMemberById(duplicateMember.id, {
      displayName: body.displayName.trim(),
      upiId: body.upiId || duplicateMember.upiId || null,
      joinStatus: duplicateMember.userId ? 'joined' : 'unclaimed',
      rsvpStatus: body.rsvpStatus || 'going',
    })

    res.json(OutingView.renderMember(reactivatedMember))
    return
  }

  const newMember = await MemberModel.createMember({
    id: `mem_${nanoid(10)}`,
    outingId,
    userId: null,
    displayName: body.displayName.trim(),
    upiId: body.upiId || null,
    role: 'member',
    joinStatus: 'unclaimed',
    rsvpStatus: body.rsvpStatus,
  })

  res.status(201).json(OutingView.renderMember(newMember))
}

export async function updateMember(req: Request, res: Response): Promise<void> {
  const outingId = String(req.params.id)
  const targetMemberId = String(req.params.memberId)
  const { member: requesterMember, outing } = await requireOutingMember(req, outingId)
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
  const outingStatus = await MemberModel.maybeAutoActivateOuting(
    outingId,
    outing.status,
    false,
  )

  res.json(OutingView.renderMember(updated, outingStatus))
}
