import { Router } from 'express'
import { AccountController } from '../controllers/index.js'
import { validateBody } from '../middleware/validate.js'
import { changeMyPasswordSchema, updateMyProfileSchema } from '@squadsplit/shared'

const router = Router()

router.get('/me', AccountController.getAccountMe)
router.patch('/profile', validateBody(updateMyProfileSchema), AccountController.updateProfile)
router.post('/password', validateBody(changeMyPasswordSchema), AccountController.changePassword)

export default router
