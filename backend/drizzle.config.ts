import { readFileSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

function normalizeDatabaseUrl(raw: string): string {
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

function getDatabaseUrl(): string {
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
    // Fallback if .env does not exist
  }
  return 'postgresql://postgres:adminuser@localhost:5432/outing_split'
}

const dbUrl = getDatabaseUrl()
const isLocal = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1')

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: dbUrl,
    ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
  },
})
