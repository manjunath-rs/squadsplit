export function renderHealthResponse(database: 'connected' | 'disconnected' = 'connected') {
  return {
    status: database === 'connected' ? 'ok' : 'error',
    service: 'squadsplit-backend',
    database,
    timestamp: new Date().toISOString(),
  }
}
