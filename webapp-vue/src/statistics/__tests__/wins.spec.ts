import { describe, expect, it } from 'vitest'
import type { PointsHistory } from '@/api/types'
import { gameWins } from '../wins'

const round = (number: number, game: string, awardRule: 'ALL_QUALIFYING' | 'CLOSEST_ONLY') => ({
  number,
  game,
  awardRule,
})

describe('gameWins', () => {
  const history: PointsHistory = {
    rounds: [
      round(-5, 'Songblitz', 'ALL_QUALIFYING'),
      round(-4, 'Augenmaß', 'ALL_QUALIFYING'),
      round(-2, 'Songblitz', 'CLOSEST_ONLY'),
      round(-1, 'Mische', 'CLOSEST_ONLY'),
    ],
    points: { 'u-fry': [1, 0, 58, 0], 'u-leela': [1, 1, 0, 0] },
  }

  it('counts the rounds with points, however many they brought', () => {
    const songblitz = gameWins(history).find((g) => g.game === 'Songblitz')!
    expect(songblitz).toEqual({ game: 'Songblitz', rounds: 2, wins: { 'u-fry': 2, 'u-leela': 1 } })
  })

  it('lists the games by name, one nobody won included', () => {
    expect(gameWins(history).map((g) => [g.game, g.rounds])).toEqual([
      ['Augenmaß', 1],
      ['Mische', 1],
      ['Songblitz', 2],
    ])
    expect(gameWins(history)[1]!.wins).toEqual({})
  })

  it('is empty before the first round is finished', () => {
    expect(gameWins({ rounds: [], points: {} })).toEqual([])
  })
})
