import { createApp } from './app.js'
import { env } from './config/env.js'
import { ensureSchemaExtensions, pool } from './db/index.js'

async function start() {
  await ensureSchemaExtensions()

  const app = createApp()
  const onListen = () => {
    const displayHost = env.host ?? 'localhost'
    console.log(
      `[squadsplit-backend] Express 5 API listening on http://${displayHost}:${env.port} (${env.nodeEnv})`,
    )
  }

  const server = env.host
    ? app.listen(env.port, env.host, onListen)
    : app.listen(env.port, onListen)

  let shuttingDown = false
  const shutdown = async (signal: string) => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(`[squadsplit-backend] Received ${signal}, shutting down gracefully...`)
    const forceTimer = setTimeout(() => {
      console.error('[squadsplit-backend] Forced shutdown after timeout')
      process.exit(1)
    }, 10_000)
    forceTimer.unref()

    server.close(async () => {
      try {
        await pool.end()
      } finally {
        clearTimeout(forceTimer)
        process.exit(0)
      }
    })
  }

  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('unhandledRejection', (reason) => {
    console.error('[squadsplit-backend] Unhandled promise rejection:', reason)
  })
}

start().catch((err) => {
  console.error('[squadsplit-backend] Failed to start:', err)
  process.exit(1)
})
