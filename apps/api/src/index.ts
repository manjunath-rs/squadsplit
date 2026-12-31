import { createApp } from './app.js'
import { env } from './config/env.js'
import { ensureSchemaExtensions, pool } from './db/index.js'

async function start() {
  await ensureSchemaExtensions()

  const app = createApp()
  const server = app.listen(env.port, env.host, () => {
    console.log(
      `[squadsplit-backend] Express 5 API listening on http://${env.host}:${env.port} (${env.nodeEnv})`,
    )
  })

  const shutdown = async (signal: string) => {
    console.log(`[squadsplit-backend] Received ${signal}, shutting down gracefully...`)
    server.close(async () => {
      await pool.end()
      process.exit(0)
    })
  }

  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

start().catch((err) => {
  console.error('[squadsplit-backend] Failed to start:', err)
  process.exit(1)
})
