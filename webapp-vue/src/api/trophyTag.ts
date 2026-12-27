import { apiFetch } from '@/api/client'
import type { TagDrawing } from '@/api/types'

const path = (slug: string) => `/api/communities/${slug}/me/trophy-tag`

/** `undefined`: none stored. */
export const getTrophyTag = (slug: string) => apiFetch<TagDrawing | undefined>(path(slug))

export const putTrophyTag = (slug: string, drawing: TagDrawing) =>
  apiFetch<void>(path(slug), { method: 'PUT', body: JSON.stringify(drawing) })

export const deleteTrophyTag = (slug: string) => apiFetch<void>(path(slug), { method: 'DELETE' })
