import type { Request, Response } from 'express'
import { sql } from 'drizzle-orm'
import { db } from '../db/index.js'
import { HealthView } from '../views/index.js'

export async function getHealth(_req: Request, res: Response): Promise<void> {
  try {
    await db.execute(sql`SELECT 1`)
    res.json(HealthView.renderHealthResponse('connected'))
  } catch {
    res.status(503).json(HealthView.renderHealthResponse('disconnected'))
  }
}
