import type { Request, Response } from 'express'
import { UserModel } from '../models/index.js'
import { AccountView } from '../views/index.js'
import type { ChangeMyPasswordInput, UpdateMyProfileInput } from '@squadsplit/shared'
import { requireAuthUser } from '../middleware/auth.js'
import { createHttpError } from '../utils/errors.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import { destroySession } from '../utils/session.js'

export async function getAccountMe(req: Request, res: Response): Promise<void> {
  const sessionUser = requireAuthUser(req)

  const dbUser = await UserModel.findUserById(sessionUser.id)
  if (!dbUser) {
    await destroySession(req, res)
    throw createHttpError(401, 'Your account could not be found. Please sign in again.')
  }

  const stats = await UserModel.getUserAccountStats(dbUser.id)
  res.json(AccountView.renderAccountMe(dbUser, stats))
}

export async function updateProfile(req: Request, res: Response): Promise<void> {
  const sessionUser = requireAuthUser(req)
  const body = req.body as UpdateMyProfileInput

  const updated = await UserModel.updateUserById(sessionUser.id, {
    name: body.name,
    phone: body.phone?.trim() || null,
  })

  if (!updated) {
    throw createHttpError(404, 'User account not found.')
  }

  res.json(AccountView.renderAccountProfile(updated))
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  const sessionUser = requireAuthUser(req)
  const body = req.body as ChangeMyPasswordInput

  const dbUser = await UserModel.findUserById(sessionUser.id)
  if (!dbUser) {
    throw createHttpError(404, 'User account not found.')
  }

  if (dbUser.authProvider === 'guest' || !dbUser.email) {
    throw createHttpError(
      400,
      'Link an email address to your guest account before setting a password.',
    )
  }

  if (dbUser.passwordHash) {
    if (!body.currentPassword) {
      throw createHttpError(400, 'Please enter your current password.')
    }

    const isValid = await verifyPassword(dbUser.passwordHash, body.currentPassword)
    if (!isValid) {
      throw createHttpError(401, 'Current password is incorrect.')
    }
  }

  const nextHash = await hashPassword(body.newPassword)
  await UserModel.updateUserById(dbUser.id, { passwordHash: nextHash })

  res.json(AccountView.renderPasswordUpdated())
}
