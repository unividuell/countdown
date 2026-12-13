/**
 * The contract between a game and the shared scoreboard — see `RevealScoreboard.vue`.
 */
import type { AwardRule } from '@/api/types'
import { isProvisional } from '@/games/awards'
import { formatDuration } from '@/games/durations'
import type { GameEntry } from '@/games/GameEntry'
import { readableTextColor } from '@/ui/readableTextColor'

/** What every game's row has to say before the table can rank it, colour it and time it. */
export interface ScoreboardRow {
  userId: string
  name: string
  /** The player's own colour — the row's ground, the same one their avatar has above the card. */
  colorHex: string
  /** Ink that reads against [colorHex]. */
  ink: string
  points: number | null
  /** Whether [points] can still be overtaken — see `isProvisional` in `@/games/awards`. */
  provisional: boolean
  /** `mm:ss`; absent or `null` where the round did not score on time. */
  durationLabel?: string | null
  /**
   * Which tick of the reveal cascade this row's timing comes from: the viewer's own first, the
   * others in rank order — see `tickOfRow`.
   */
  tick: number
}

/** The part of a row every game reads off the entry the same way. */
export type RowHead = Required<Omit<ScoreboardRow, 'tick'>>

/**
 * The row's head, for a game to spread before its own cells:
 * `{ ...rowHead(entry, awardRule), correct }`. Opt-in — a row may also say all this itself.
 */
export function rowHead(entry: GameEntry, awardRule: AwardRule | null): RowHead {
  return {
    userId: entry.userId,
    name: entry.username,
    colorHex: entry.avatar.bgColorHex,
    ink: readableTextColor(entry.avatar.bgColorHex),
    points: entry.points,
    provisional: isProvisional(entry.points, awardRule),
    durationLabel: formatDuration(entry.durationMs),
  }
}

/**
 * One column between „Name“ and „Pkt“, which the table frames but never fills: what a tip *is*
 * differs per game — a number, a chip row, a play button — and lives in the `cell-<key>` slot.
 */
export interface ScoreboardColumn<Row extends ScoreboardRow> {
  /** Names the slot that fills this column's body cells: `cell-<key>`. */
  key: string
  label: string
  /**
   * The unit of the column's numbers, `cm` — the table prints `[cm]` in a band row beneath the
   * whole table, so neither the label nor every cell has to carry it. Omitted, no unit cell.
   */
  unit?: string
  /** A word before the bracket, where the sign alone is unclear: `Faktor[×]`. Needs [unit]. */
  unitName?: string
  /** CSS width for the `<col>`. Omitted, the column takes what the fixed ones leave over. */
  width?: string
  align?: 'start' | 'end'
  /** `tabular-nums`, so a column of numbers keeps one axis. */
  numeric?: boolean
  /**
   * Label of a fact about the round, shown in the head block over this column — „Lösung“ over the
   * tips, `deduster`'s „Max“ over „⌀“. Its value comes from the `fact-<key>` slot, into a
   * bare cell: the value brings its own surface and alignment.
   */
  fact?: string
  /**
   * The cell's own surface, where it differs from the row's — `guess-hue` paints the guess
   * itself. Returning `null` leaves the cell bare, ground and padding both, for content that
   * brings its own (`find-pattern`'s chips are a pattern, not a row of cells).
   */
  ground?: (row: Row) => { backgroundColor: string; color: string } | null
}
