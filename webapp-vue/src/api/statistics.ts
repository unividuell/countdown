import { apiFetch } from '@/api/client'
import type { GameRecords, GameShare, PointsHistory } from '@/api/types'

export const getGameShares = (slug: string) =>
  apiFetch<GameShare[]>(`/api/communities/${slug}/statistics/games`)

export const getPointsHistory = (slug: string) =>
  apiFetch<PointsHistory>(`/api/communities/${slug}/statistics/points`)

export const getRecords = (slug: string) =>
  apiFetch<GameRecords[]>(`/api/communities/${slug}/statistics/records`)
