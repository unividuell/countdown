/** The statistics in the order the carousel shows them; `id` names the slot, `label` the dot. */
export const statisticsCards = [
  { id: 'points', label: 'Punkteverlauf' },
  { id: 'games', label: 'Spielverteilung' },
  { id: 'wins', label: 'Spielstärken' },
  { id: 'calendar', label: 'Punktekalender' },
  { id: 'records', label: 'Rekorde' },
] as const

export type StatisticId = (typeof statisticsCards)[number]['id']

/** In front of them while the countdown runs. */
export const countdownCard = { id: 'countdown', label: 'Countdown' }
