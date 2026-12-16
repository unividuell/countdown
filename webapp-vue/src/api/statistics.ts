import { apiFetch } from '@/api/client'
import type { GameShare, GameWins } from '@/api/types'

export const getGameShares = (slug: string) =>
  apiFetch<GameShare[]>(`/api/communities/${slug}/statistics/games`)

export const getGameWins = (slug: string) =>
  apiFetch<GameWins[]>(`/api/communities/${slug}/statistics/wins`)
