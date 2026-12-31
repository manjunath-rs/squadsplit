import { Router } from 'express'
import { NotificationController } from '../controllers/index.js'
import { validateBody } from '../middleware/validate.js'
import { markNotificationsReadSchema } from '@squadsplit/shared'

const router = Router()

router.get('/', NotificationController.listNotifications)
router.patch(
  '/read',
  validateBody(markNotificationsReadSchema),
  NotificationController.markNotificationsRead,
)

export default router
