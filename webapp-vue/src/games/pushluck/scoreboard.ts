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
  /** Rolls drawn, the bursting one included; `null` when the outcome is not readable. */
  clicks: number | null
  burst: boolean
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
      burst: outcome?.burst ?? false,
      trail: trailOf(rolls, input.stepPercent),
    }
  })

  // Points, then a secured run before a burst one, then the longer run.
  rows.sort(
    (a, b) =>
      (b.points ?? -1) - (a.points ?? -1) ||
      Number(a.burst) - Number(b.burst) ||
      (b.clicks ?? -1) - (a.clicks ?? -1) ||
      a.userId.localeCompare(b.userId),
  )

  return withTicks(rows, input.mineUserId)
}

/**
 * The highest level a run cleared: every click survived, so a burst run stops one short of its
 * clicks. E.g. secured after 7 → 7, burst on click 26 → 25. `null` when the outcome is unreadable.
 */
export function levelOf(row: Pick<ScoreRow, 'clicks' | 'burst'>): number | null {
  if (row.clicks === null) return null

  return row.burst ? row.clicks - 1 : row.clicks
}
