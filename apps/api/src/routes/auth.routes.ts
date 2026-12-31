import { Router } from 'express'
import { AuthController } from '../controllers/index.js'
import { validateBody } from '../middleware/validate.js'
import {
  checkEmailSchema,
  emailLoginSchema,
  emailRegisterSchema,
  guestAuthSchema,
} from '@squadsplit/shared'

const router = Router()

router.get('/me', AuthController.getMe)
router.post('/check-email', validateBody(checkEmailSchema), AuthController.checkEmail)
router.post('/guest', validateBody(guestAuthSchema), AuthController.guestSignIn)
router.post('/register', validateBody(emailRegisterSchema), AuthController.register)
router.post('/login', validateBody(emailLoginSchema), AuthController.login)
router.post('/logout', AuthController.logout)
router.get('/google', AuthController.googleAuthStart)
router.get('/google/callback', AuthController.googleAuthCallback)

export default router
