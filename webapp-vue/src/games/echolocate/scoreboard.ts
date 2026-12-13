/**
 * The ranking of `echo-locate`: which rows exist, in which order, what each cell says. Pure, like the
 * other games' `scoreboard.ts`.
 */
import type { AwardRule } from '@/api/types'
import type { GameEntry } from '@/games/GameEntry'
import { rankByClock, withTicks } from '@/games/ranking'
import { rowHead } from '@/games/scoreboardColumns'
import type { ScoreboardRow } from '@/games/scoreboardColumns'
import { asEchoLocateGuess, asEchoLocateOutcome, asPing } from './types'
import type { EchoLocateGuess, EchoLocatePayload, Point } from './types'

export interface ScoreRow extends ScoreboardRow {
  /** The distance in cells, e.g. `2,35` or `Ø 2,35`; `null` for a row without a readable play. */
  distanceLabel: string | null
  /** The player's pins and rings; `null` for a row that gave up or cannot be read. */
  guess: EchoLocateGuess | null
  /** Where the player pinged, in ping order; empty for a row without a readable play. */
  pings: Point[]
  /** `pinOf[i]` is the pin assigned to clip `i`; `null` for a row without a readable play. */
  pinOf: number[] | null
  /** Every ping the player sent, readable or not; `null` for a row without a readable play. */
  pingCount: number | null
  /** Every pin within its clip's circle: what ranks a hit before a miss on the clock. */
  correct: boolean
}

const twoDecimals = new Intl.NumberFormat('de-DE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** `2.345` → `2,35`; the mean of two clips is marked, `Ø 2,35`. */
export function formatDistance(distance: number, clips: number): string {
  const label = twoDecimals.format(distance)

  return clips > 1 ? `Ø ${label}` : label
}

/** All pings or none: dropping one would shift the others off the rings that belong to them. */
function pingsOf(steps: readonly unknown[] | undefined, grid: number): Point[] {
  const pings: Point[] = []
  for (const step of steps ?? []) {
    const ping = asPing(step, grid)
    if (ping === null) return []

    pings.push(ping)
  }

  return pings
}

/**
 * Every entry of the round as a row. Phase one: the nearest to the clips first. Phase two runs on
 * the clock: points, a hit before a miss, the faster time — as in `turn-pipes`. A row that cannot be
 * shown goes last and ties go by user id, so a reload shows the same picture.
 *
 * Such a row — a give-up, or a guess or outcome that cannot be read — stays, but says nothing
 * about distance and brings no pins, rings or pings: half a play is not drawn.
 */
export function scoreRows(input: {
  entries: readonly GameEntry[]
  awardRule: AwardRule | null
  /** Passed through to `tickOfRow`, which decides when my own row may land. */
  mineUserId: string | null
  /** The round's: it says how many clips, how big the field is, how many pings there are. */
  payload: EchoLocatePayload
}): ScoreRow[] {
  const { payload } = input

  function rowOf(entry: GameEntry): { distance: number | null; row: Omit<ScoreRow, 'tick'> } {
    const outcome = asEchoLocateOutcome(entry.outcome, payload.clips)
    const guess = asEchoLocateGuess(entry.guess, payload)
    const shown = outcome !== null && guess !== null

    return {
      distance: shown ? outcome.distance : null,
      row: {
        ...rowHead(entry, input.awardRule),
        distanceLabel: shown ? formatDistance(outcome.distance, payload.clips) : null,
        guess: shown ? guess : null,
        pings: shown ? pingsOf(entry.steps, payload.grid) : [],
        pinOf: shown ? outcome.pinOf : null,
        pingCount: shown ? (entry.steps?.length ?? 0) : null,
        correct: shown && outcome.withinTolerance === true,
      },
    }
  }

  // Only a timed round's entries carry a clock.
  if (input.entries.some((entry) => entry.durationMs != null)) {
    return rankByClock(input.entries, input.mineUserId, (entry) => rowOf(entry).row)
  }

  const ranked = input.entries.map(rowOf)

  ranked.sort(
    (a, b) =>
      Number(a.distance === null) - Number(b.distance === null) ||
      (a.distance ?? 0) - (b.distance ?? 0) ||
      a.row.userId.localeCompare(b.row.userId),
  )

  return withTicks(
    ranked.map(({ row }) => row),
    input.mineUserId,
  )
}
