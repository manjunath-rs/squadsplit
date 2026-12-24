import { Router } from 'express'
import { FriendController } from '../controllers/index.js'

const router = Router()

router.get('/', FriendController.listFriends)

export default router
