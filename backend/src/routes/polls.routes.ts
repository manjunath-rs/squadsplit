import { Router } from 'express'
import { PollController } from '../controllers/index.js'
import { validateBody } from '../middleware/validate.js'
import { castPollVoteSchema, updatePollSchema } from '../schemas/poll.js'

const router = Router()

router.post('/:pollId/vote', validateBody(castPollVoteSchema), PollController.castPollVote)
router.patch('/:pollId', validateBody(updatePollSchema), PollController.updatePoll)

export default router
