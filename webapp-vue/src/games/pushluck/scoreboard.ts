/**
 * The ranking of „Drückeberger“: which rows exist and in which order. Pure, without a clock.
 */
import type { AwardRule } from '@/api/types'
import type { GameEntry } from '@/games/GameEntry'
import { withTicks } from '@/games/ranking'
import { rowHead } from '@/games/scoreboardColumns'
import type { ScoreboardRow } from '@/games/scoreboardColumns'
import { trailOf } from './trail'
import type { TrailDot } from './trail'
import { asPushLuckOutcome, asPushLuckStep } from './types'

export interface ScoreRow extends ScoreboardRow {
  /** Rolls drawn, the one that blew included; `null` when the outcome is not readable. */
  clicks: number | null
  blown: boolean
  /** The run, for the reveal to draw; from the stored steps, so it survives an unreadable outcome. */
  trail: TrailDot[]
}

export function scoreRows(input: {
  entries: readonly GameEntry[]
  awardRule: AwardRule | null
  mineUserId: string | null
  stepPercent: number
}): ScoreRow[] {
  const rows = input.entries.map((entry) => {
    const outcome = asPushLuckOutcome(entry.outcome)
    const rolls = (entry.steps ?? []).flatMap((step) => asPushLuckStep(step)?.roll ?? [])

    return {
      ...rowHead(entry, input.awardRule),
      clicks: outcome?.clicks ?? null,
      blown: outcome?.blown ?? false,
      trail: trailOf(rolls, input.stepPercent),
    }
  })

  // Points, then a secured run before a blown one, then the longer run.
  rows.sort(
    (a, b) =>
      (b.points ?? -1) - (a.points ?? -1) ||
      Number(a.blown) - Number(b.blown) ||
      (b.clicks ?? -1) - (a.clicks ?? -1) ||
      a.userId.localeCompare(b.userId),
  )

  return withTicks(rows, input.mineUserId)
}

/**
 * The level a run kept: its clicks, secured or reached. A blown run kept nothing — its trail shows
 * how far it got. `null` for a blown run or an unreadable outcome. E.g. secured after 7 → 7.
 */
export function levelOf(row: Pick<ScoreRow, 'clicks' | 'blown'>): number | null {
  return row.blown ? null : row.clicks
}
