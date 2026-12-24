export class HttpError extends Error {
  public readonly statusCode: number
  public readonly statusMessage: string
  public readonly data?: unknown

  constructor(statusCode: number, statusMessage: string, data?: unknown) {
    super(statusMessage)
    this.name = 'HttpError'
    this.statusCode = statusCode
    this.statusMessage = statusMessage
    this.data = data
  }
}

export function createHttpError(
  statusCode: number,
  statusMessage: string,
  data?: unknown,
): HttpError {
  return new HttpError(statusCode, statusMessage, data)
}
