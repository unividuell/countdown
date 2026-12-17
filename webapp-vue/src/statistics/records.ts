import type { GameRecords, RosterMemberResponse } from '@/api/types'
import { formatDuration } from '@/games/durations'

/** What a game's record counts, and how the raw value reads. */
interface Measure {
  what: string
  format: (value: number) => string
}

const decimals = (n: number) => {
  const nf = new Intl.NumberFormat('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n })
  return (value: number) => nf.format(value)
}
const [whole, tenths, hundredths] = [decimals(0), decimals(1), decimals(2)]

const timeTo = (what: string): Measure => ({ what, format: (ms) => formatDuration(ms) ?? '–' })

/** By game id; the spec asks for an entry for every game there is. */
export const measures: Record<string, Measure> = {
  'copy-blocks': timeTo('Zeit bis zum fertigen Bau'),
  deduster: { what: 'Reaktion im Schnitt', format: (ms) => `${whole(ms)} ms` },
  'echo-locate': { what: 'Abstand in Feldern', format: hundredths },
  'find-pattern': timeTo('Zeit bis zum Treffer'),
  'guess-hue': { what: 'Abstand auf dem Farbkreis', format: (deg) => `${tenths(deg)}°` },
  'match-scale': { what: 'Abstand zur Lösung', format: (share) => `${tenths(share * 100)} %` },
  'mix-color': { what: 'Farbabstand ΔE', format: tenths },
  'paint-ratio': { what: 'Abstand in Prozentpunkten', format: (share) => tenths(share * 100) },
  'place-patch': timeTo('Zeit bis zum Treffer'),
  'push-luck': { what: 'Klicks ohne Knall', format: whole },
  'song-snippet': { what: 'Gehörte Sekunden', format: (s) => `${tenths(s)} s` },
  'spot-object': timeTo('Zeit bis zum Fund'),
  'stack-floor': { what: 'Etagen', format: whole },
  'turn-pipes': timeTo('Zeit bis zum Durchfluss'),
}

const unknown: Measure = { what: '', format: hundredths }

export interface RecordEntry {
  userId: string
  label: string
  /** 1 is the best; players level with each other share a rank. */
  rank: number
  /** 1 for the best, towards 0 the further off: the ratio to the best, so any unit fits. */
  closeness: number
}

export interface RecordRow {
  id: string
  name: string
  what: string
  /** Best first. */
  entries: RecordEntry[]
}

function closenessOf(value: number, best: number, higherIsBetter: boolean): number {
  if (value === best) return 1
  return higherIsBetter ? value / best : best / value
}

/** The games by name, each with the records of [members]; a game none of them has one in is left out. */
export function recordRows(games: GameRecords[], members: RosterMemberResponse[]): RecordRow[] {
  return games
    .map((game) => {
      const { what, format } = measures[game.id] ?? unknown
      const sign = game.higherIsBetter ? -1 : 1
      const own = members
        .flatMap(({ userId }) => {
          const value = game.records[userId]
          return value === undefined ? [] : [{ userId, value }]
        })
        .sort((a, b) => sign * (a.value - b.value))

      const entries = own.map(({ userId, value }) => ({
        userId,
        label: format(value),
        rank: 1 + own.findIndex((o) => o.value === value),
        closeness: closenessOf(value, own[0]!.value, game.higherIsBetter),
      }))
      return { id: game.id, name: game.displayName, what, entries }
    })
    .filter((row) => row.entries.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
}
