import type { Request, Response } from 'express'
import { ensureSchemaExtensions } from '../db/index.js'
import { FriendModel } from '../models/index.js'
import { FriendView } from '../views/index.js'

export async function listFriends(req: Request, res: Response): Promise<void> {
  await ensureSchemaExtensions()
  if (!req.user?.id) {
    res.json(FriendView.renderFriendsList([]))
    return
  }

  const toggleStarKey =
    typeof req.query.toggleStar === 'string'
      ? req.query.toggleStar.trim().toLowerCase()
      : ''

  if (toggleStarKey) {
    await FriendModel.toggleStarredFriend(req.user.id, toggleStarKey)
  }

  const friends = await FriendModel.listFrequentFriendsForUser(
    req.user.id,
    req.user.name || '',
  )

  res.json(FriendView.renderFriendsList(friends))
}
