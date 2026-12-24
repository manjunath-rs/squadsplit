import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { env } from './config/env.js'
import { HealthController } from './controllers/index.js'
import { attachSession } from './middleware/auth.js'
import { errorHandler } from './middleware/errorHandler.js'
import { ErrorView } from './views/index.js'
import authRoutes from './routes/auth.routes.js'
import accountRoutes from './routes/account.routes.js'
import joinRoutes from './routes/join.routes.js'
import outingsRoutes from './routes/outings.routes.js'
import pollsRoutes from './routes/polls.routes.js'
import friendsRoutes from './routes/friends.routes.js'
import notificationsRoutes from './routes/notifications.routes.js'

export function createApp() {
  const app = express()

  app.set('trust proxy', 1)

  app.use(helmet())
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true)
          return
        }
        if (env.allowedOrigins.includes(origin) || env.allowedOrigins.includes('*')) {
          callback(null, true)
          return
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`))
      },
      credentials: true,
    }),
  )

  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())
  app.use(attachSession)

  // Health Check
  app.get('/api/health', HealthController.getHealth)

  // API Routers
  app.use('/api/auth', authRoutes)
  app.use('/api/account', accountRoutes)
  app.use('/api/join', joinRoutes)
  app.use('/api/outings', outingsRoutes)
  app.use('/api/polls', pollsRoutes)
  app.use('/api/friends', friendsRoutes)
  app.use('/api/notifications', notificationsRoutes)

  // 404 Fallback for unmatched API routes
  app.use((_req, res) => {
    res.status(404).json(ErrorView.renderErrorResponse(404, 'Route not found.'))
  })

  // Express 5 Centralized Error Handler
  app.use(errorHandler)

  return app
}
