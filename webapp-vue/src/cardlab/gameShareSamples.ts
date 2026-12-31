import type { GameShare } from '@/api/types'

/*
 * Shares after the first 5, 42 and 140 rounds of one simulated edition over the 14 games
 * (`NotRecentlyPlayed`, song-snippet often, turn-pipes rare), most played first.
 */
const ROUNDS_5: GameShare[] = [
  { id: 'place-patch', displayName: 'Ausschnitt', rounds: 1 },
  { id: 'copy-blocks', displayName: 'Blockbau', rounds: 1 },
  { id: 'stack-floor', displayName: 'Hochstapler', rounds: 1 },
  { id: 'find-pattern', displayName: 'Muster', rounds: 1 },
  { id: 'turn-pipes', displayName: 'Rohrbruch', rounds: 1 },
  { id: 'match-scale', displayName: 'Augenmaß', rounds: 0 },
  { id: 'deduster', displayName: 'Entstauber', rounds: 0 },
  { id: 'guess-hue', displayName: 'Farbgespür', rounds: 0 },
  { id: 'paint-ratio', displayName: 'Farbgewicht', rounds: 0 },
  { id: 'push-luck', displayName: 'Klick!', rounds: 0 },
  { id: 'mix-color', displayName: 'Mische', rounds: 0 },
  { id: 'echo-locate', displayName: 'Peilung', rounds: 0 },
  { id: 'song-snippet', displayName: 'Songblitz', rounds: 0 },
  { id: 'spot-object', displayName: 'Spürsinn', rounds: 0 },
]
const ROUNDS_42: GameShare[] = [
  { id: 'song-snippet', displayName: 'Songblitz', rounds: 6 },
  { id: 'place-patch', displayName: 'Ausschnitt', rounds: 4 },
  { id: 'copy-blocks', displayName: 'Blockbau', rounds: 3 },
  { id: 'deduster', displayName: 'Entstauber', rounds: 3 },
  { id: 'guess-hue', displayName: 'Farbgespür', rounds: 3 },
  { id: 'paint-ratio', displayName: 'Farbgewicht', rounds: 3 },
  { id: 'stack-floor', displayName: 'Hochstapler', rounds: 3 },
  { id: 'find-pattern', displayName: 'Muster', rounds: 3 },
  { id: 'echo-locate', displayName: 'Peilung', rounds: 3 },
  { id: 'spot-object', displayName: 'Spürsinn', rounds: 3 },
  { id: 'match-scale', displayName: 'Augenmaß', rounds: 2 },
  { id: 'push-luck', displayName: 'Klick!', rounds: 2 },
  { id: 'mix-color', displayName: 'Mische', rounds: 2 },
  { id: 'turn-pipes', displayName: 'Rohrbruch', rounds: 2 },
]
const ROUNDS_140: GameShare[] = [
  { id: 'song-snippet', displayName: 'Songblitz', rounds: 19 },
  { id: 'match-scale', displayName: 'Augenmaß', rounds: 10 },
  { id: 'place-patch', displayName: 'Ausschnitt', rounds: 10 },
  { id: 'copy-blocks', displayName: 'Blockbau', rounds: 10 },
  { id: 'deduster', displayName: 'Entstauber', rounds: 10 },
  { id: 'guess-hue', displayName: 'Farbgespür', rounds: 10 },
  { id: 'paint-ratio', displayName: 'Farbgewicht', rounds: 10 },
  { id: 'stack-floor', displayName: 'Hochstapler', rounds: 10 },
  { id: 'echo-locate', displayName: 'Peilung', rounds: 10 },
  { id: 'spot-object', displayName: 'Spürsinn', rounds: 10 },
  { id: 'push-luck', displayName: 'Klick!', rounds: 9 },
  { id: 'mix-color', displayName: 'Mische', rounds: 9 },
  { id: 'find-pattern', displayName: 'Muster', rounds: 9 },
  { id: 'turn-pipes', displayName: 'Rohrbruch', rounds: 4 },
]

/** Round count -> the shares after that many rounds. */
export const gameShareSamples: Record<number, GameShare[]> = {
  5: ROUNDS_5,
  42: ROUNDS_42,
  140: ROUNDS_140,
}
