import type { DateTime } from 'luxon'
import type { EditionResponse, PointsHistory, RosterMemberResponse } from '@/api/types'
import { roundStart } from '@/communities/edition/editionGrid'
import { roundLabel } from '@/ui/ramp/posterText'

/** Round 1 begins at the target. */
export const TARGET = 1

/** One round of the run, or the target at its end. */
export interface CalendarCell {
  round: number
  start: DateTime
  kind: 'finished' | 'running' | 'ahead' | 'target'
  /** Finished rounds with a game only. */
  game?: string
  scored: number
  /** Of a phase-two round: who took it, and the stake. */
  winners: RosterMemberResponse[]
  stake: number
  /** 0 to 1, a phase-one round's share of players who scored. */
  share: number
}

/**
 * The whole run, one cell per round, the target last.
 *
 *     gamesFromRound … finished │ running │ ahead … 0 │ target (1)
 *
 * Phase two shows by the rule of rounds that ran, never by the edition's threshold.
 */
export function calendarCells(run: {
  history: PointsHistory
  members: RosterMemberResponse[]
  edition: EditionResponse
  currentRound: number
}): CalendarCell[] {
  const { targetAt, targetTimezone, gamesFromRound } = run.edition
  const results = resultsOf(run.history, run.members)

  return Array.from({ length: TARGET - gamesFromRound + 1 }, (_, i) => {
    const round = gamesFromRound + i
    return {
      round,
      start: roundStart(targetAt, targetTimezone, round).setLocale('de'),
      kind: kindOf(round, run.currentRound),
      ...(results.get(round) ?? { scored: 0, winners: [], stake: 0, share: 0 }),
    }
  })
}

function kindOf(round: number, currentRound: number): CalendarCell['kind'] {
  if (round === TARGET) return 'target'
  if (round === currentRound) return 'running'
  return round < currentRound ? 'finished' : 'ahead'
}

function resultsOf({ rounds, points }: PointsHistory, members: RosterMemberResponse[]) {
  return new Map(
    rounds.map((r, i) => {
      const scores = Object.entries(points)
        .map(([userId, list]) => ({ userId, points: list[i] ?? 0 }))
        .filter((s) => s.points > 0)
      const closestOnly = r.awardRule === 'CLOSEST_ONLY'
      return [
        r.number,
        {
          game: r.game,
          scored: scores.length,
          // Whoever left the roster has no colour here; their round falls back to the chart's own.
          winners: closestOnly
            ? members.filter((m) => scores.some((s) => s.userId === m.userId))
            : [],
          stake: closestOnly ? (scores[0]?.points ?? 0) : 0,
          share: closestOnly
            ? Number(scores.length > 0)
            : Math.min(1, scores.length / Math.max(1, members.length)),
        },
      ] as const
    }),
  )
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const day = (cell: CalendarCell) => cell.start.toFormat('EEE, d. MMM')
/** Without the weekday: its row names it, and the round and its game need the width. */
const date = (cell: CalendarCell) => cell.start.toFormat('d. MMM')

/** "5 Punkte", in phase two who took them: "Leel +6". */
function outcome(cell: CalendarCell): string {
  if (cell.game === undefined) return 'kein Spiel'
  if (cell.scored === 0) return '0 Punkte'
  if (cell.stake === 0) return plural(cell.scored, 'Punkt', 'Punkte')

  const named = cell.winners.length === cell.scored && cell.scored <= 2
  const who = named ? cell.winners.map((m) => m.shortName).join(', ') : `${cell.scored} Sieger`
  return `${who} +${cell.stake}`
}

/** The card's head for a selected cell. */
export function headOf(cell: CalendarCell): [title: string, detail: string] {
  if (cell.kind === 'target') return ['Ziel', cell.start.toFormat('EEEE, d. MMMM, HH:mm')]

  const round = `Runde ${roundLabel(cell.round)}`
  if (cell.kind === 'finished') {
    // Two names leave no room for the date beside the longest game, and the cell's place tells it.
    const detail = cell.winners.length > 1 ? outcome(cell) : `${date(cell)} · ${outcome(cell)}`
    return [cell.game ? `${round}: ${cell.game}` : round, detail]
  }
  return [round, cell.kind === 'running' ? 'läuft gerade' : date(cell)]
}

/** All of a cell in words, for a screen reader. */
export function spoken(cell: CalendarCell): string {
  if (cell.kind === 'target') return `Ziel, ${day(cell)}`

  const parts = [`Runde ${roundLabel(cell.round)}`, day(cell)]
  if (cell.kind === 'running') parts.push('läuft gerade')
  if (cell.kind === 'finished') parts.push(...(cell.game ? [cell.game] : []), outcome(cell))
  return parts.join(', ')
}
