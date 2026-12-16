import type { PointsHistory, RosterMemberResponse } from '@/api/types'
import { hash32 } from '@/lib/hash32'

/** 0 to 1, scattered, but the same on every visit. */
const roll = (key: string) => (hash32(key) % 1000) / 1000

/**
 * An invented edition of `count` finished rounds by the real award rules: a point for everybody who
 * makes it, then, over the last quarter, 2, 3, 4 … for the best one only.
 */
export function samplePointsHistory(count: number, members: RosterMemberResponse[]): PointsHistory {
  const phaseTwoFrom = count - Math.floor(count / 4)
  const points = Object.fromEntries(
    members.map((m) => [m.userId, new Array<number>(count).fill(0)]),
  )

  const rounds = Array.from({ length: count }, (_, r) => {
    const made = members.filter(
      ({ userId }) => roll(`${userId}:${r}`) < 0.3 + 0.45 * roll(`skill:${userId}`),
    )
    if (r < phaseTwoFrom) {
      for (const m of made) points[m.userId]![r] = 1
      return { number: r - count, awardRule: 'ALL_QUALIFYING' as const }
    }

    const best = made.sort((a, b) => roll(`${r}:${a.userId}`) - roll(`${r}:${b.userId}`))[0]
    if (best) points[best.userId]![r] = r - phaseTwoFrom + 2
    return { number: r - count, awardRule: 'CLOSEST_ONLY' as const }
  })

  return { rounds, points }
}
