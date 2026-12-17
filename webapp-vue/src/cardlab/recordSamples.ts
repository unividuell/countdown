import type { GameRecords, GameShare, RosterMemberResponse } from '@/api/types'
import { hash32 } from '@/lib/hash32'

/** 0 to 1, scattered, but the same on every visit. */
const roll = (key: string) => (hash32(key) % 1000) / 1000

/** Per game the best to expect and how far off the others are, in the server's raw unit. */
const SPANS: Record<string, [best: number, spread: number]> = {
  'copy-blocks': [95_000, 160_000],
  deduster: [410, 260],
  'echo-locate': [0.06, 1.6],
  'find-pattern': [21_000, 130_000],
  'guess-hue': [0.4, 12],
  'match-scale': [0.01, 0.4],
  'mix-color': [0.5, 7],
  'paint-ratio': [0.002, 0.05],
  'place-patch': [14_000, 50_000],
  'push-luck': [14, -9],
  'song-snippet': [0.1, 0],
  'spot-object': [24_000, 3_200_000],
  'stack-floor': [62, -40],
  'turn-pipes': [28_000, 60_000],
}

/** Invented bests for the games the shares show; every seventh or so is missing. */
export const sampleRecords = (
  shares: GameShare[],
  members: RosterMemberResponse[],
): GameRecords[] =>
  shares
    .filter((s) => s.rounds > 0)
    .map(({ id, displayName }) => {
      const [best, spread] = SPANS[id]!
      const higherIsBetter = spread < 0
      const records = members.flatMap(({ userId }) => {
        const key = `${userId}:${id}`
        if (roll(`absent:${key}`) < 0.15) return []
        if (id === 'song-snippet')
          return [[userId, [0.1, 0.5, 2, 8, 15][hash32(key) % 5]!] as const]

        const value = best + spread * roll(key) ** 2
        return [[userId, higherIsBetter ? Math.round(value) : value] as const]
      })
      return { id, displayName, higherIsBetter, records: Object.fromEntries(records) }
    })
