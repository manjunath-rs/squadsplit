import type { Request, Response } from 'express'
import { nanoid } from 'nanoid'
import { ensureSchemaExtensions } from '../db/index.js'
import { MemberModel, SettlementModel } from '../models/index.js'
import { SettlementView } from '../views/index.js'
import type {
  CreateSettlementInput,
  UpdateSettlementStatusInput,
} from '../schemas/settlement.js'
import { requireOutingMember } from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'

export async function getBalances(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  await requireOutingMember(req, outingId)

  const balances = await SettlementModel.computeOutingBalances(outingId)
  res.json(SettlementView.renderBalances(balances))
}

export async function createSettlement(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  const { member: requesterMember } = await requireOutingMember(req, outingId)
  const body = req.body as CreateSettlementInput

  const members = await MemberModel.listMembersByOuting(outingId)
  const validIds = new Set(members.map((m) => m.id))

  if (!validIds.has(body.fromMemberId) || !validIds.has(body.toMemberId)) {
    throw createHttpError(400, 'Both members must belong to this outing.')
  }

  const payerMember = members.find((m) => m.id === body.fromMemberId)
  const isSelfPayer = requesterMember.id === body.fromMemberId
  const isOrganizerForUnclaimedPayer =
    requesterMember.role === 'organizer' && payerMember?.joinStatus === 'unclaimed'

  if (!isSelfPayer && !isOrganizerForUnclaimedPayer) {
    throw createHttpError(
      403,
      `Only ${payerMember?.displayName || 'the payer'} can initiate this settlement payment.`,
    )
  }

  const initialStatus =
    requesterMember.id === body.toMemberId ? 'confirmed' : 'pending_confirmation'

  const created = await SettlementModel.createSettlementRecord({
    id: `stl_${nanoid(10)}`,
    outingId,
    fromMemberId: body.fromMemberId,
    toMemberId: body.toMemberId,
    amount: body.amount,
    paymentMethod: body.paymentMethod,
    status: initialStatus,
    note: body.note || null,
  })

  const outingStatus = await SettlementModel.recalculateAndUpdateOutingStatus(
    outingId,
    members,
  )

  res.status(201).json(SettlementView.renderSettlement(created, outingStatus))
}

export async function updateSettlementStatus(
  req: Request,
  res: Response,
): Promise<void> {
  await ensureSchemaExtensions()
  const outingId = String(req.params.id)
  const settlementId = String(req.params.settlementId)
  const { member: requesterMember } = await requireOutingMember(req, outingId)
  const body = req.body as UpdateSettlementStatusInput

  const existing = await SettlementModel.findSettlementById(outingId, settlementId)
  if (!existing) {
    throw createHttpError(404, 'Settlement record not found.')
  }

  const isReceiver = requesterMember.id === existing.toMemberId
  const isOrganizer = requesterMember.role === 'organizer'

  if (!isReceiver && !isOrganizer) {
    throw createHttpError(
      403,
      'Only the payment receiver (or outing organizer) can confirm or decline this payment.',
    )
  }

  const updated = await SettlementModel.updateSettlementStatusById(
    settlementId,
    body.status,
  )
  const members = await MemberModel.listMembersByOuting(outingId)
  const outingStatus = await SettlementModel.recalculateAndUpdateOutingStatus(
    outingId,
    members,
  )

  res.json(SettlementView.renderSettlement(updated, outingStatus))
}
