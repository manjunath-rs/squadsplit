import { Router } from 'express'
import { JoinController } from '../controllers/index.js'
import { validateBody } from '../middleware/validate.js'
import { joinOutingByCodeSchema } from '../schemas/outing.js'

const router = Router()

router.get('/:code', JoinController.getInvitePreview)
router.post('/:code', validateBody(joinOutingByCodeSchema), JoinController.joinByInviteCode)

export default router
