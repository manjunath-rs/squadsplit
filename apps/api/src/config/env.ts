import 'dotenv/config'
import { readFileSync } from 'node:fs'

export function normalizeDatabaseUrl(raw: string): string {
  const cleaned = raw.trim().replace(/^['"]|['"]$/g, '')
  const protoIdx = cleaned.indexOf('://')
  const lastAtIdx = cleaned.lastIndexOf('@')
  if (protoIdx !== -1 && lastAtIdx > protoIdx + 3) {
    const prefix = cleaned.slice(0, protoIdx + 3)
    const credentials = cleaned.slice(protoIdx + 3, lastAtIdx)
    const hostAndRest = cleaned.slice(lastAtIdx + 1)
    const colonIdx = credentials.indexOf(':')
    if (colonIdx !== -1) {
      const user = credentials.slice(0, colonIdx)
      const pass = credentials.slice(colonIdx + 1).replace(/@/g, '%40')
      return `${prefix}${user}:${pass}@${hostAndRest}`
    }
  }
  return cleaned
}

function resolveDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return normalizeDatabaseUrl(process.env.DATABASE_URL)
  }
  try {
    const envContent = readFileSync('.env', 'utf-8')
    for (const line of envContent.split('\n')) {
      const match = line.match(/^\s*DATABASE_URL\s*=\s*(.+)\s*$/)
      if (match?.[1]) {
        return normalizeDatabaseUrl(match[1])
      }
    }
  } catch {
    // Fallback to default local PostgreSQL URL
  }
  return 'postgresql://postgres:adminuser@localhost:5432/squad-split'
}

const frontendOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  host: process.env.HOST?.trim() || undefined,
  port: Number(process.env.PORT || 4000),
  databaseUrl: resolveDatabaseUrl(),
  frontendUrl: frontendOrigins[0] || 'http://localhost:3000',
  allowedOrigins: frontendOrigins,
  cookieName: process.env.COOKIE_NAME || 'squadsplit_session',
  cookieDomain: process.env.COOKIE_DOMAIN?.trim() || undefined,
  sessionMaxAgeMs: 1000 * 60 * 60 * 24 * 90, // 90 days
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
    callbackUrl:
      process.env.GOOGLE_CALLBACK_URL?.trim() ||
      `http://localhost:${process.env.PORT || 4000}/api/auth/google/callback`,
  },
}
