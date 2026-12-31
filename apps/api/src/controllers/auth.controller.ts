import type { Request, Response } from 'express'
import * as arctic from 'arctic'
import { nanoid } from 'nanoid'
import { env } from '../config/env.js'
import { ensureSchemaExtensions } from '../db/index.js'
import { UserModel } from '../models/index.js'
import { AuthView } from '../views/index.js'
import type {
  CheckEmailInput,
  EmailLoginInput,
  EmailRegisterInput,
  GuestAuthInput,
} from '@squadsplit/shared'
import { createHttpError } from '../utils/errors.js'
import { mergeGuestIntoRegisteredUser } from '../utils/mergeGuest.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import {
  createSession,
  destroySession,
  extractRawToken,
} from '../utils/session.js'

function getGoogleOAuthClient(): arctic.Google {
  if (!env.google.clientId || !env.google.clientSecret) {
    throw createHttpError(
      503,
      'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
    )
  }
  return new arctic.Google(
    env.google.clientId,
    env.google.clientSecret,
    env.google.callbackUrl,
  )
}

function isUniqueConstraintError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  const e = err as { code?: string; cause?: { code?: string } }
  return e.code === '23505' || e.cause?.code === '23505'
}

export function getMe(req: Request, res: Response): void {
  res.json(AuthView.renderMeResponse(req.user))
}

export async function checkEmail(req: Request, res: Response): Promise<void> {
  const body = req.body as CheckEmailInput
  const existing = await UserModel.findRegisteredUserMetaByEmail(body.email)
  res.json(AuthView.renderCheckEmailResponse(existing))
}

export async function guestSignIn(req: Request, res: Response): Promise<void> {
  const body = req.body as GuestAuthInput

  if (req.user?.id && req.user.authProvider === 'guest') {
    const updatedUser = await UserModel.updateUserById(req.user.id, {
      name: body.name,
      phone: body.phone || null,
    })

    if (updatedUser) {
      const existingToken = extractRawToken(req)
      const token = existingToken || (await createSession(updatedUser.id, res))
      res.json(AuthView.renderAuthResponse(updatedUser, token))
      return
    }
  }

  const newUser = await UserModel.createUser({
    id: `usr_${nanoid(12)}`,
    name: body.name,
    phone: body.phone || null,
    authProvider: 'guest',
  })

  const token = await createSession(newUser.id, res)
  res.status(201).json(AuthView.renderAuthResponse(newUser, token))
}

export async function register(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const body = req.body as EmailRegisterInput
  const normalizedEmail = body.email.trim().toLowerCase()

  const existingByEmail = await UserModel.findUserByEmail(normalizedEmail)
  if (existingByEmail) {
    throw createHttpError(
      409,
      'An account with this email already exists. Please sign in instead.',
    )
  }

  const passwordHash = await hashPassword(body.password)

  try {
    if (req.user?.id && req.user.authProvider === 'guest') {
      const upgradedUser = await UserModel.updateUserById(req.user.id, {
        name: body.name,
        email: normalizedEmail,
        passwordHash,
        phone: body.phone || req.user.phone || null,
        authProvider: 'email',
      })

      if (upgradedUser) {
        const existingToken = extractRawToken(req)
        const token = existingToken || (await createSession(upgradedUser.id, res))
        res.json(
          AuthView.renderAuthResponse(upgradedUser, token, { upgradedFromGuest: true }),
        )
        return
      }
    }

    const newUser = await UserModel.createUser({
      id: `usr_${nanoid(12)}`,
      name: body.name,
      email: normalizedEmail,
      passwordHash,
      phone: body.phone || null,
      authProvider: 'email',
    })

    const token = await createSession(newUser.id, res)
    res
      .status(201)
      .json(AuthView.renderAuthResponse(newUser, token, { upgradedFromGuest: false }))
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw createHttpError(
        409,
        'An account with this email already exists. Please sign in instead.',
      )
    }
    throw err
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const body = req.body as EmailLoginInput
  const normalizedEmail = body.email.trim().toLowerCase()

  const user = await UserModel.findUserByEmail(normalizedEmail)
  if (!user || !user.passwordHash) {
    throw createHttpError(401, 'Invalid email or password.')
  }

  const isValid = await verifyPassword(user.passwordHash, body.password)
  if (!isValid) {
    throw createHttpError(401, 'Invalid email or password.')
  }

  // Safely merge temporary guest outings/memberships/starred friends into the existing account
  if (req.user?.id && req.user.authProvider === 'guest' && req.user.id !== user.id) {
    await mergeGuestIntoRegisteredUser(req.user.id, user.id)
    await destroySession(req, res)
  }

  const token = await createSession(user.id, res)
  res.json(AuthView.renderAuthResponse(user, token))
}

export async function logout(req: Request, res: Response): Promise<void> {
  await destroySession(req, res)
  res.json(AuthView.renderLogoutResponse())
}

export function googleAuthStart(_req: Request, res: Response): void {
  const google = getGoogleOAuthClient()
  const state = arctic.generateState()
  const codeVerifier = arctic.generateCodeVerifier()
  const url = google.createAuthorizationURL(state, codeVerifier, [
    'openid',
    'profile',
    'email',
  ])

  const oauthCookieOpts = {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 1000 * 60 * 10,
  }

  res.cookie('google_oauth_state', state, oauthCookieOpts)
  res.cookie('google_oauth_verifier', codeVerifier, oauthCookieOpts)
  res.redirect(url.toString())
}

export async function googleAuthCallback(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  const code = typeof req.query.code === 'string' ? req.query.code : ''
  const state = typeof req.query.state === 'string' ? req.query.state : ''
  const storedState =
    typeof req.cookies?.google_oauth_state === 'string'
      ? req.cookies.google_oauth_state
      : ''
  const codeVerifier =
    typeof req.cookies?.google_oauth_verifier === 'string'
      ? req.cookies.google_oauth_verifier
      : ''

  res.clearCookie('google_oauth_state', { path: '/' })
  res.clearCookie('google_oauth_verifier', { path: '/' })

  if (!code || !state || !storedState || !codeVerifier || state !== storedState) {
    res.redirect(`${env.frontendUrl}/login?error=google_oauth_failed`)
    return
  }

  try {
    const google = getGoogleOAuthClient()
    const tokens = await google.validateAuthorizationCode(code, codeVerifier)
    const claims = arctic.decodeIdToken(tokens.idToken()) as {
      email?: string
      name?: string
      picture?: string
    }

    const email = claims.email?.trim().toLowerCase()

    // 1. Case-insensitive lookup for an existing user with this Google email
    let existingUser = email ? await UserModel.findUserByEmail(email) : undefined

    // Merge guest outings cleanly if an existing user signs in via Google while holding a guest session
    if (
      existingUser &&
      req.user?.id &&
      req.user.authProvider === 'guest' &&
      req.user.id !== existingUser.id
    ) {
      await mergeGuestIntoRegisteredUser(req.user.id, existingUser.id)
    }

    // 2. If currently a Quick Guest and email is not taken, upgrade Guest in-place
    if (!existingUser && req.user?.id && req.user.authProvider === 'guest') {
      existingUser = await UserModel.updateUserById(req.user.id, {
        name: claims.name || req.user.name,
        email: email || null,
        avatarUrl: claims.picture || null,
        authProvider: 'google',
      })
    }

    // 3. Otherwise create a new Google-authenticated user
    if (!existingUser) {
      existingUser = await UserModel.createUser({
        id: `usr_${nanoid(12)}`,
        name: claims.name || 'Friend',
        email: email || null,
        avatarUrl: claims.picture || null,
        authProvider: 'google',
      })
    }

    if (req.user?.id && req.user.id !== existingUser.id) {
      await destroySession(req, res)
    }
    await createSession(existingUser.id, res)

    res.redirect(`${env.frontendUrl}/`)
  } catch (error) {
    console.error('Google OAuth Error:', error)
    res.redirect(`${env.frontendUrl}/login?error=google_oauth_failed`)
  }
}
