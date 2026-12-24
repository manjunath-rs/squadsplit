import type { Request, Response, NextFunction } from 'express'
import { MemberModel, OutingModel } from '../models/index.js'
import { createHttpError } from '../utils/errors.js'
import { getSessionFromRequest, type SessionUser } from '../utils/session.js'

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser
      sessionId?: string
    }
  }
}

export async function attachSession(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const session = await getSessionFromRequest(req)
  if (session) {
    req.user = session.user
    req.sessionId = session.sessionId
  }
  next()
}

export function requireAuthUser(req: Request): SessionUser {
  if (!req.user) {
    throw createHttpError(401, 'Authentication required. Please sign in or join as a guest.')
  }
  return req.user
}

export async function requireOutingMember(req: Request, outingId: string) {
  const user = requireAuthUser(req)

  const outing = await OutingModel.findOutingById(outingId)
  if (!outing) {
    throw createHttpError(404, 'Outing not found.')
  }

  const member = await MemberModel.findMemberByUserId(outingId, user.id)
  if (!member) {
    throw createHttpError(403, 'You are not a member of this outing.')
  }

  if (member.joinStatus !== 'joined') {
    throw createHttpError(
      403,
      member.joinStatus === 'pending_approval'
        ? 'Your request to join this outing is pending organizer approval.'
        : 'You do not have active access to this outing.',
    )
  }

  return { user, member, outing }
}

export async function requireOutingOrganizer(req: Request, outingId: string) {
  const { user, member, outing } = await requireOutingMember(req, outingId)

  if (member.role !== 'organizer') {
    throw createHttpError(403, 'Only the outing organizer can perform this action.')
  }

  return { user, member, outing }
}
