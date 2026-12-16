import type { GameShare, GameWins, RosterMemberResponse } from '@/api/types'
import { hash32 } from '@/lib/hash32'

/** Capitals as in production: they are wider, and a label has to fit them. */
const PLAYERS: [shortName: string, bgColorHex: string][] = [
  ['LEEL', '#7b4fa3'],
  ['FRY', '#e4572e'],
  ['BNDR', '#8a9aa8'],
  ['AMY', '#f48fb1'],
  ['HRMS', '#2e7d4f'],
  ['DRZD', '#d94f4f'],
  ['PRFR', '#9ad1d4'],
  ['ZPBR', '#b3261e'],
  ['KFKR', '#7fb069'],
  ['NBLR', '#3d3d3d'],
  ['MOM', '#5c4b99'],
  ['SCRF', '#c9a227'],
  ['LUCI', '#f2c14e'],
  ['CALC', '#1f7a8c'],
  ['HYPN', '#b8de6f'],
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
