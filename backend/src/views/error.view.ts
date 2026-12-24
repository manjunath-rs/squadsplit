export function renderErrorResponse(
  statusCode: number,
  statusMessage: string,
  extra?: { data?: unknown; issues?: unknown },
) {
  return {
    statusCode,
    statusMessage,
    ...(extra?.data !== undefined ? { data: extra.data } : {}),
    ...(extra?.issues !== undefined ? { issues: extra.issues } : {}),
  }
}
