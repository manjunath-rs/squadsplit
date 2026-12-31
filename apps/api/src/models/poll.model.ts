import { and, asc, eq } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { db, schema } from '../db/index.js'
import type { CreatePollInput } from '@squadsplit/shared'

export type PollRecord = typeof schema.polls.$inferSelect
export type PollOptionRecord = typeof schema.pollOptions.$inferSelect
export type PollVoteRecord = typeof schema.pollVotes.$inferSelect

export interface EnrichedPollOption extends PollOptionRecord {
  votes: PollVoteRecord[]
}

export interface EnrichedPoll extends PollRecord {
  options: EnrichedPollOption[]
}

export async function findPollById(pollId: string): Promise<PollRecord | undefined> {
  const [poll] = await db
    .select()
    .from(schema.polls)
    .where(eq(schema.polls.id, pollId))
    .limit(1)
  return poll
}

export async function listPollOptions(pollId: string): Promise<PollOptionRecord[]> {
  return db
    .select()
    .from(schema.pollOptions)
    .where(eq(schema.pollOptions.pollId, pollId))
}

export async function listPollVotes(pollId: string): Promise<PollVoteRecord[]> {
  return db.select().from(schema.pollVotes).where(eq(schema.pollVotes.pollId, pollId))
}

export async function getEnrichedPollById(pollId: string): Promise<EnrichedPoll | undefined> {
  const poll = await findPollById(pollId)
  if (!poll) return undefined

  const [options, votes] = await Promise.all([
    listPollOptions(pollId),
    listPollVotes(pollId),
  ])

  return {
    ...poll,
    options: options.map((opt) => ({
      ...opt,
      votes: votes.filter((v) => v.optionId === opt.id),
    })),
  }
}

export async function listEnrichedPollsByOuting(outingId: string): Promise<EnrichedPoll[]> {
  const pollsList = await db
    .select()
    .from(schema.polls)
    .where(eq(schema.polls.outingId, outingId))
    .orderBy(asc(schema.polls.createdAt))

  return Promise.all(
    pollsList.map(async (poll) => {
      const [options, votes] = await Promise.all([
        listPollOptions(poll.id),
        listPollVotes(poll.id),
      ])

      return {
        ...poll,
        options: options.map((opt) => ({
          ...opt,
          votes: votes.filter((v) => v.optionId === opt.id),
        })),
      }
    }),
  )
}

export async function createPollWithOptions(
  outingId: string,
  createdByMemberId: string,
  body: CreatePollInput,
): Promise<EnrichedPoll> {
  const pollId = `pol_${nanoid(10)}`

  return db.transaction(async (tx) => {
    const [poll] = await tx
      .insert(schema.polls)
      .values({
        id: pollId,
        outingId,
        createdByMemberId,
        title: body.title,
        pollType: body.pollType,
        allowMultiple: body.allowMultiple,
        isClosed: false,
      })
      .returning()

    const uniqueOptions = Array.from(new Set(body.options.map((o) => o.trim())))

    const insertedOptions = await tx
      .insert(schema.pollOptions)
      .values(
        uniqueOptions.map((label) => ({
          id: `opt_${nanoid(10)}`,
          pollId,
          label,
        })),
      )
      .returning()

    return {
      ...poll!,
      options: insertedOptions.map((opt) => ({
        ...opt,
        votes: [],
      })),
    }
  })
}

export async function castPollVoteAndSyncRsvp(
  poll: PollRecord,
  memberId: string,
  selectedOptionIds: string[],
  validOptionMap: Map<string, PollOptionRecord>,
): Promise<EnrichedPoll> {
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.pollVotes)
      .where(
        and(eq(schema.pollVotes.pollId, poll.id), eq(schema.pollVotes.memberId, memberId)),
      )

    await tx.insert(schema.pollVotes).values(
      selectedOptionIds.map((optionId) => ({
        id: `vot_${nanoid(10)}`,
        pollId: poll.id,
        optionId,
        memberId,
      })),
    )

    if (poll.pollType === 'rsvp' && selectedOptionIds.length === 1) {
      const chosenOption = validOptionMap.get(selectedOptionIds[0]!)
      const normalized = chosenOption?.label.toLowerCase() || ''
      let nextRsvp: 'going' | 'maybe' | 'not_going' | null = null

      if (normalized.includes('not going') || normalized === 'no') {
        nextRsvp = 'not_going'
      } else if (normalized.includes('going') || normalized === 'yes') {
        nextRsvp = 'going'
      } else if (normalized.includes('maybe')) {
        nextRsvp = 'maybe'
      }

      if (nextRsvp) {
        await tx
          .update(schema.outingMembers)
          .set({ rsvpStatus: nextRsvp })
          .where(eq(schema.outingMembers.id, memberId))
      }
    }
  })

  const updatedVotes = await listPollVotes(poll.id)
  const validOptions = Array.from(validOptionMap.values())

  return {
    ...poll,
    options: validOptions.map((opt) => ({
      ...opt,
      votes: updatedVotes.filter((v) => v.optionId === opt.id),
    })),
  }
}

export async function updatePollClosed(pollId: string, isClosed: boolean): Promise<void> {
  await db.update(schema.polls).set({ isClosed }).where(eq(schema.polls.id, pollId))
}

export async function addPollOption(pollId: string, label: string): Promise<void> {
  await db.insert(schema.pollOptions).values({
    id: `opt_${nanoid(10)}`,
    pollId,
    label: label.trim(),
  })
}
