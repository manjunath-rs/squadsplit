import type { Request, Response } from 'express'
import { PollModel } from '../models/index.js'
import { PollView } from '../views/index.js'
import type {
  CastPollVoteInput,
  CreatePollInput,
  UpdatePollInput,
} from '../schemas/poll.js'
import { requireOutingMember } from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'

export async function createPoll(req: Request, res: Response): Promise<void> {
  const outingId = String(req.params.id)
  const { member } = await requireOutingMember(req, outingId)
  const body = req.body as CreatePollInput

  const createdPoll = await PollModel.createPollWithOptions(outingId, member.id, body)
  res.status(201).json(PollView.renderPoll(createdPoll))
}

export async function castPollVote(req: Request, res: Response): Promise<void> {
  const pollId = String(req.params.pollId)
  const body = req.body as CastPollVoteInput

  const poll = await PollModel.findPollById(pollId)
  if (!poll) {
    throw createHttpError(404, 'Poll not found.')
  }

  if (poll.isClosed) {
    throw createHttpError(400, 'This poll is closed and no longer accepting votes.')
  }

  const { member } = await requireOutingMember(req, poll.outingId)

  const validOptions = await PollModel.listPollOptions(pollId)
  const validOptionMap = new Map(validOptions.map((o) => [o.id, o]))
  const selectedIds = Array.from(new Set(body.optionIds)).filter((id) =>
    validOptionMap.has(id),
  )

  if (!selectedIds.length) {
    throw createHttpError(400, 'Invalid poll option selected.')
  }

  if (!poll.allowMultiple && selectedIds.length > 1) {
    throw createHttpError(400, 'This poll only allows selecting a single option.')
  }

  const enrichedPoll = await PollModel.castPollVoteAndSyncRsvp(
    poll,
    member.id,
    selectedIds,
    validOptionMap,
  )

  res.json(PollView.renderPoll(enrichedPoll))
}

export async function updatePoll(req: Request, res: Response): Promise<void> {
  const pollId = String(req.params.pollId)
  const body = req.body as UpdatePollInput

  const poll = await PollModel.findPollById(pollId)
  if (!poll) {
    throw createHttpError(404, 'Poll not found.')
  }

  const { member } = await requireOutingMember(req, poll.outingId)

  if (body.isClosed !== undefined) {
    if (member.role !== 'organizer' && member.id !== poll.createdByMemberId) {
      throw createHttpError(
        403,
        'Only the organizer or poll creator can close or reopen this poll.',
      )
    }
    await PollModel.updatePollClosed(pollId, body.isClosed)
  }

  if (body.newOptionLabel && !poll.isClosed) {
    await PollModel.addPollOption(pollId, body.newOptionLabel)
  }

  const updatedPoll = await PollModel.getEnrichedPollById(pollId)
  res.json(PollView.renderPoll(updatedPoll))
}
