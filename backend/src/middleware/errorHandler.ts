import type { Request, Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import { HttpError } from '../utils/errors.js'
import { env } from '../config/env.js'
import { ErrorView } from '../views/index.js'

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof HttpError) {
    res
      .status(err.statusCode)
      .json(
        ErrorView.renderErrorResponse(err.statusCode, err.statusMessage, {
          data: err.data,
        }),
      )
    return
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0]
    res
      .status(400)
      .json(
        ErrorView.renderErrorResponse(
          400,
          firstIssue?.message || 'Validation failed.',
          { issues: err.issues },
        ),
      )
    return
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.parse.failed'
  ) {
    res
      .status(400)
      .json(ErrorView.renderErrorResponse(400, 'Invalid JSON request body.'))
    return
  }

  if (!env.isProd) {
    console.error('[Express Error]', err)
  }

  res.status(500).json(ErrorView.renderErrorResponse(500, 'Internal server error.'))
}
