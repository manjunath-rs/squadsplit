export function renderHealthResponse() {
  return {
    status: 'ok',
    service: 'squadsplit-backend',
    timestamp: new Date().toISOString(),
  }
}
