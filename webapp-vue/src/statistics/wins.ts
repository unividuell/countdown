import type { PointsHistory } from '@/api/types'

/** One game, its finished rounds, and how many of them each member won (`userId` → wins). */
export interface GameWins {
  /** The display name. */
  game: string
  rounds: number
  /** Whoever never won is absent. */
  wins: Record<string, number>
}

/**
 * The points history by game, the games by name. A win is a round with points: counted, not summed,
 * as phase two pays dozens of points for one round and would drown phase one.
 */
export function gameWins({ rounds, points }: PointsHistory): GameWins[] {
  const byGame = new Map<string, GameWins>()
  const scores = Object.entries(points)

  rounds.forEach(({ game }, i) => {
    const entry = byGame.get(game) ?? { game, rounds: 0, wins: {} }
    byGame.set(game, entry)

    entry.rounds += 1
    for (const [userId, list] of scores)
      if ((list[i] ?? 0) > 0) entry.wins[userId] = (entry.wins[userId] ?? 0) + 1
  })

  return [...byGame.values()].sort((a, b) => a.game.localeCompare(b.game, 'de'))
}
