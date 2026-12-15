import { apiFetch } from '@/api/client'
import type { GameShare } from '@/api/types'

export const getGameShares = (slug: string) =>
  apiFetch<GameShare[]>(`/api/communities/${slug}/statistics/games`)
