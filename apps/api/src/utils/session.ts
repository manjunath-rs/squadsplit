import { createHash, randomBytes } from 'node:crypto'
import type { Request, Response, CookieOptions } from 'express'
import { nanoid } from 'nanoid'
import { env } from '../config/env.js'
import * as SessionModel from '../models/session.model.js'

export interface SessionUser {
  id: string
  name: string
  email?: string | null
  phone?: string | null
  avatarUrl?: string | null
  authProvider: 'guest' | 'google' | 'email'
}

export interface ActiveSession {
  sessionId: string
  user: SessionUser
}

export function hashSessionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex')
}

export function getSessionCookieOptions(maxAgeMs = env.sessionMaxAgeMs): CookieOptions {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
    ...(env.cookieDomain ? { domain: env.cookieDomain } : {}),
  }
}

export function extractRawToken(req: Request): string | null {
  const authHeader = req.headers.authorization
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim()
    if (bearer.length > 0) return bearer
  }

  const cookieToken = req.cookies?.[env.cookieName]
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return cookieToken.trim()
  }

  return null
}

export async function createSession(
  userId: string,
  res: Response,
  maxAgeMs = env.sessionMaxAgeMs,
): Promise<string> {
  const rawToken = randomBytes(32).toString('base64url')
  const tokenHash = hashSessionToken(rawToken)
  const expiresAt = new Date(Date.now() + maxAgeMs)

  await SessionModel.insertSession({
    id: `ses_${nanoid(16)}`,
    userId,
    tokenHash,
    expiresAt,
  })

  res.cookie(env.cookieName, rawToken, getSessionCookieOptions(maxAgeMs))
  return rawToken
}

export async function getSessionFromRequest(req: Request): Promise<ActiveSession | null> {
  const rawToken = extractRawToken(req)
  if (!rawToken) return null

  const tokenHash = hashSessionToken(rawToken)
  return SessionModel.findActiveSessionWithUser(tokenHash, new Date())
}

export async function destroySession(req: Request, res: Response): Promise<void> {
  const rawToken = extractRawToken(req)
  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken)
    await SessionModel.deleteSessionByTokenHash(tokenHash)
  }

  res.clearCookie(env.cookieName, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    ...(env.cookieDomain ? { domain: env.cookieDomain } : {}),
  })
}
