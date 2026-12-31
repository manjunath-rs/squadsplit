import type { Request, Response, NextFunction } from 'express'
import type { ZodType } from 'zod'

/**
 * Validates `req.body` against a Zod schema and replaces `req.body` with the parsed output.
 * ZodErrors thrown here are automatically caught by Express 5 and formatted by `errorHandler`.
 */
export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    req.body = schema.parse(req.body)
    next()
  }
}
