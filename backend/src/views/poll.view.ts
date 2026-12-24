import type { EnrichedPoll } from '../models/poll.model.js'

export function renderPoll(poll: EnrichedPoll | undefined) {
  return { poll }
}
