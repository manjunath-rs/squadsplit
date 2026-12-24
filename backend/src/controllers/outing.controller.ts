import type { Request, Response } from 'express'
import { nanoid } from 'nanoid'
import { ensureSchemaExtensions } from '../db/index.js'
import { MemberModel, OutingModel, PollModel } from '../models/index.js'
import type { NewOutingRecord } from '../models/outing.model.js'
import { OutingView } from '../views/index.js'
import type { CreateOutingInput, UpdateOutingInput } from '../schemas/outing.js'
import {
  requireAuthUser,
  requireOutingMember,
  requireOutingOrganizer,
} from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'

export async function listOutings(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  if (!req.user?.id) {
    res.json(OutingView.renderOutingsList([]))
    return
  }

  const outings = await OutingModel.listOutingsForUser(req.user.id)
  res.json(OutingView.renderOutingsList(outings))
}

export async function createOuting(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const user = requireAuthUser(req)
  const body = req.body as CreateOutingInput

  const createdOuting = await OutingModel.createOutingWithDefaults(user, body)
  res.status(201).json(OutingView.renderOuting(createdOuting))
}

export async function getOutingById(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const user = requireAuthUser(req)
  const outingId = String(req.params.id)

  const outing = await OutingModel.findOutingById(outingId)
  if (!outing) {
    throw createHttpError(404, 'Outing not found.')
  }

  const members = await MemberModel.listMembersByOuting(outingId)
  const myMember = members.find((m) => m.userId === user.id)
  if (!myMember) {
    throw createHttpError(403, 'You have not joined this outing yet.')
  }

  const [polls, totalSpent] = await Promise.all([
    PollModel.listEnrichedPollsByOuting(outingId),
    OutingModel.getOutingTotalSpent(outingId),
  ])

  res.json(
    OutingView.renderOutingHub({
      outing,
      members,
      myMember,
      polls,
      totalSpent,
    }),
  )
}

export async function updateOuting(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  const body = req.body as UpdateOutingInput

  if (body.cancelDeleteRequest) {
    await requireOutingMember(req, outingId)
    const updated = await OutingModel.updateOutingById(outingId, {
      deleteApprovals: null,
    })
    res.json(OutingView.renderOutingDeleteCancelled(updated))
    return
  }

  if (body.deleteOuting) {
    const { member, outing } = await requireOutingMember(req, outingId)

    if (outing.status === 'settling' || outing.status === 'completed') {
      throw createHttpError(
        403,
        'Outing deletion is disabled during Settling Up and after Completion.',
      )
    }

    if (outing.status === 'planning') {
      if (member.role !== 'organizer') {
        throw createHttpError(
          403,
          'Only the outing organizer can delete a plan during Planning.',
        )
      }
      await OutingModel.deleteOutingCascade(outingId)
      res.json(OutingView.renderOutingDeleted(outingId))
      return
    }

    const allMembers = await MemberModel.listMembersByOuting(outingId)
    const requiredConfirmMembers = allMembers.filter(
      (m) => m.joinStatus === 'joined' && m.rsvpStatus !== 'not_going',
    )

    let currentApprovals: string[] = []
    if (outing.deleteApprovals) {
      try {
        const parsed = JSON.parse(outing.deleteApprovals)
        if (Array.isArray(parsed)) {
          currentApprovals = parsed.filter((id): id is string => typeof id === 'string')
        }
      } catch {
        currentApprovals = []
      }
    }

    if (currentApprovals.length === 0 && member.role !== 'organizer') {
      throw createHttpError(
        403,
        'Only the outing organizer can initiate a request to delete an active outing.',
      )
    }

    const updatedApprovals = Array.from(new Set([...currentApprovals, member.id]))
    const allConfirmed = requiredConfirmMembers.every((m) =>
      updatedApprovals.includes(m.id),
    )

    if (allConfirmed) {
      await OutingModel.deleteOutingCascade(outingId)
      res.json(OutingView.renderOutingDeleted(outingId))
      return
    }

    const updatedOuting = await OutingModel.updateOutingById(outingId, {
      deleteApprovals: JSON.stringify(updatedApprovals),
    })

    res.json(OutingView.renderOutingDeletePending(updatedOuting))
    return
  }

  const { outing: existingOuting } = await requireOutingOrganizer(req, outingId)

  const statusOrder: Record<'planning' | 'active' | 'settling' | 'completed', number> = {
    planning: 0,
    active: 1,
    settling: 2,
    completed: 3,
  }

  if (body.status !== undefined) {
    const currentRank = statusOrder[existingOuting.status] ?? 0
    const nextRank = statusOrder[body.status] ?? 0
    if (nextRank < currentRank) {
      throw createHttpError(
        400,
        `Cannot revert outing status backward from "${existingOuting.status}" to "${body.status}".`,
      )
    }
  }

  const updateData: Partial<NewOutingRecord> = {}
  if (body.title !== undefined) updateData.title = body.title
  if (body.description !== undefined) updateData.description = body.description
  if (body.category !== undefined) updateData.category = body.category
  if (body.travelMode !== undefined) updateData.travelMode = body.travelMode
  if (body.location !== undefined) updateData.location = body.location
  if (body.eventDate !== undefined) {
    updateData.eventDate = body.eventDate ? new Date(body.eventDate) : null
  }
  if (body.endDate !== undefined) {
    updateData.endDate = body.endDate ? new Date(body.endDate) : null
  }
  if (body.estimatedBudget !== undefined) updateData.estimatedBudget = body.estimatedBudget
  if (body.joinPolicy !== undefined) updateData.joinPolicy = body.joinPolicy
  if (body.inviteEnabled !== undefined) updateData.inviteEnabled = body.inviteEnabled
  if (body.status !== undefined) updateData.status = body.status
  if (body.regenerateInviteCode) {
    updateData.inviteCode = nanoid(8)
  }

  const updated = await OutingModel.updateOutingById(outingId, updateData)
  res.json(OutingView.renderOuting(updated))
}

export async function deleteOuting(req: Request, res: Response): Promise<void> {
  const outingId = String(req.params.id)
  await requireOutingMember(req, outingId)
  await OutingModel.deleteOutingCascade(outingId)
  res.json(OutingView.renderOutingDeleted(outingId))
}
