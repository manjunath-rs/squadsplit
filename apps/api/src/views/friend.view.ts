import type { FrequentFriendDto } from '../models/friend.model.js'

export function renderFriendsList(friends: FrequentFriendDto[]) {
  return { friends }
}
