import type { Request, Response } from 'express'
import { HealthView } from '../views/index.js'

export function getHealth(_req: Request, res: Response): void {
  res.json(HealthView.renderHealthResponse())
}
