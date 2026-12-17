import type { EditionResponse, GameShare, PointsHistory, RosterMemberResponse } from '@/api/types'
import { hash32 } from '@/lib/hash32'

/** 0 to 1, scattered, but the same on every visit. */
const roll = (key: string) => (hash32(key) % 1000) / 1000

/** The run behind [samplePointsHistory]: `count` rounds finished, `left` to go, the running one included. */
export const sampleEdition = (count: number, left: number): EditionResponse => ({
  id: 'lab',
  label: null,
  targetAt: '2027-06-24T09:00:00Z',
  targetTimezone: 'Europe/Berlin',
  phaseTwoStartRound: null,
  gamesFromRound: 1 - left - count,
  gamesUntilRound: 0,
  frozen: true,
})

/**
 * An invented run: the rounds behind `shares` finished, in a scattered order, and `left` to go. By
 * the real award rules: a point for everybody who makes it, then, over the run's last quarter, 2, 3,
 * 4 … for the best one only.
 */
export function samplePointsHistory(
  shares: GameShare[],
  members: RosterMemberResponse[],
  left = 1,
): PointsHistory {
  const games = shares
    .flatMap((s) =>
      Array.from({ length: s.rounds }, (_, i) => ({
        name: s.displayName,
        at: roll(`${s.id}:${i}`),
      })),
    )
    .sort((a, b) => a.at - b.at)
  const count = games.length
  const phaseTwoFrom = count + left - Math.floor((count + left) / 4)
  const points = Object.fromEntries(
    members.map((m) => [m.userId, new Array<number>(count).fill(0)]),
  )

  const rounds = games.map(({ name }, r) => {
    const round = { number: r + 1 - left - count, game: name }
    const made = members.filter(
      ({ userId }) => roll(`${userId}:${r}`) < 0.3 + 0.45 * roll(`skill:${userId}`),
    )
    if (r < phaseTwoFrom) {
      for (const m of made) points[m.userId]![r] = 1
      return { ...round, awardRule: 'ALL_QUALIFYING' as const }
    }

    const best = made.sort((a, b) => roll(`${r}:${a.userId}`) - roll(`${r}:${b.userId}`))[0]
    if (best) points[best.userId]![r] = r - phaseTwoFrom + 2
    return { ...round, awardRule: 'CLOSEST_ONLY' as const }
  })

  return { rounds, points }
}
