import type { GameShare, GameWins, RosterMemberResponse } from '@/api/types'
import { hash32 } from '@/lib/hash32'

const PLAYERS: [shortName: string, bgColorHex: string][] = [
  ['Leel', '#7b4fa3'],
  ['Fry', '#e4572e'],
  ['Bend', '#8a9aa8'],
  ['Amy', '#f48fb1'],
  ['Herm', '#2e7d4f'],
  ['Zoid', '#d94f4f'],
  ['Prof', '#9ad1d4'],
  ['Zapp', '#b3261e'],
  ['Kif', '#7fb069'],
  ['Nibb', '#3d3d3d'],
  ['Mom', '#5c4b99'],
  ['Scru', '#c9a227'],
  ['Luci', '#f2c14e'],
  ['Calc', '#1f7a8c'],
  ['Hypn', '#b8de6f'],
]

/** The first `count` players, in an invented standings order. */
export const sampleMembers = (count: number): RosterMemberResponse[] =>
  PLAYERS.slice(0, count).map(([shortName, bgColorHex], i) => ({
    userId: `lab-${i}`,
    shortName,
    fullName: shortName,
    bgColorHex,
    points: { stable: 40 - 2 * i },
    streak: 0,
  }))

/** Invented skill per player and game, 0 to 1: scattered, but the same on every visit. */
const skill = (userId: string, game: string) => (hash32(`${userId}:${game}`) % 101) / 100

/** The wins behind the same rounds the shares show; a game without a round is absent, as on the server. */
export const sampleWins = (shares: GameShare[], members: RosterMemberResponse[]): GameWins[] =>
  shares
    .filter((s) => s.rounds > 0)
    .map((s) => {
      const wins = members.map(
        (m) => [m.userId, Math.round(s.rounds * skill(m.userId, s.id))] as const,
      )
      return { ...s, wins: Object.fromEntries(wins.filter(([, n]) => n > 0)) }
    })
