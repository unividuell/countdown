import { fingerprint } from '../drafts'
import { asSpotObjectTip } from './types'
import type { SpotObjectTip } from './types'

/**
 * Where the player stood when the tab went away. There is no secret to leak: the term is the whole
 * payload, and the server judges a tip by its shape.
 *
 * No coordinate is kept. Google allows a `panoId` indefinitely but coordinates only for 30 days —
 * see `useWalkMap` — and the world map's centre follows the panorama anyway.
 */
export interface SpotDraft {
  /** The panorama and the view inside it: what „Gefunden“ would submit right now. */
  view: SpotObjectTip
  /** Whether the panorama was open, or hidden behind the full-screen map. */
  inside: boolean
  mapZoom: number
}

/**
 * One draft per player, round and phase:
 *
 *   spot-object:draft:<userId>:<1|2>:<fingerprint of the term>
 *
 * The term is all a round carries, so it names the round. Every access is guarded — storage can be
 * absent, full or denied, and the game plays on without.
 */
const PREFIX = 'spot-object:draft:'

/** The start of every key of one player: what a sweep of that player's drafts goes by. */
export function draftPrefix(userId: string): string {
  return `${PREFIX}${userId}:`
}

export function draftKey(input: { userId: string; term: string; timed: boolean }): string {
  return `${draftPrefix(input.userId)}${input.timed ? 2 : 1}:${fingerprint(input.term)}`
}

/** The saved draft; an entry that cannot be read is removed, not repaired. */
export function loadDraft(storage: Storage | null, key: string): SpotDraft | null {
  if (storage === null) return null

  try {
    const raw = storage.getItem(key)
    if (raw === null) return null

    const draft = readDraft(raw)
    if (draft === null) storage.removeItem(key)

    return draft
  } catch {
    return null
  }
}

function readDraft(raw: string): SpotDraft | null {
  let stored: unknown
  try {
    stored = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof stored !== 'object' || stored === null) return null

  const { v, view, inside, mapZoom } = stored as Record<string, unknown>
  const tip = asSpotObjectTip(view)
  if (v !== 1 || tip === null || typeof inside !== 'boolean') return null
  if (typeof mapZoom !== 'number' || !Number.isFinite(mapZoom)) return null

  return { view: tip, inside, mapZoom }
}

export function saveDraft(
  storage: Storage | null,
  key: string,
  draft: SpotDraft,
  now: number = Date.now(),
): void {
  try {
    storage?.setItem(key, JSON.stringify({ v: 1, at: now, ...draft }))
  } catch {
    // Full or denied: the search goes on, only a reload starts it over.
  }
}
