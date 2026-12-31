import type { RosterMemberResponse } from '@/api/types'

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
