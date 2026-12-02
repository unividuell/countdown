import { beforeEach, describe, expect, it } from 'vitest'
import { clearDraft, sweepDrafts } from '@/games/drafts'
import { draftKey, draftPrefix, loadDraft, saveDraft } from '@/games/spotobject/draft'
import type { SpotDraft } from '@/games/spotobject/draft'

const KEY = draftKey({ userId: 'u1', term: 'Roter Briefkasten', timed: false })

const DRAFT: SpotDraft = {
  view: { panoId: 'pano-42', heading: 213.5, pitch: -4, zoom: 1.5 },
  inside: true,
  mapZoom: 17,
}

const HOUR = 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 2, 12)

/** A stored draft with one field changed, as the raw text `localStorage` holds. */
function stored(change: Record<string, unknown>): string {
  return JSON.stringify({ v: 1, at: NOW, ...DRAFT, ...change })
}

describe('draft', () => {
  beforeEach(() => localStorage.clear())

  it('is keyed by player, phase and term', () => {
    expect(KEY).toMatch(/^spot-object:draft:u1:1:[0-9a-f]{8}$/)
    expect(draftKey({ userId: 'u1', term: 'Roter Briefkasten', timed: true })).toMatch(
      /^spot-object:draft:u1:2:[0-9a-f]{8}$/,
    )
    expect(draftKey({ userId: 'u2', term: 'Roter Briefkasten', timed: false })).not.toBe(KEY)
    expect(draftKey({ userId: 'u1', term: 'Gelbe Tür', timed: false })).not.toBe(KEY)
  })

  it('gives back what it saved, and nothing once cleared', () => {
    saveDraft(localStorage, KEY, DRAFT)
    expect(loadDraft(localStorage, KEY)).toEqual(DRAFT)

    clearDraft(localStorage, KEY)
    expect(loadDraft(localStorage, KEY)).toBeNull()
  })

  it('stores a panorama id and a view, never a coordinate', () => {
    saveDraft(localStorage, KEY, DRAFT, NOW)

    expect(JSON.parse(localStorage.getItem(KEY) ?? '')).toEqual({ v: 1, at: NOW, ...DRAFT })
  })

  it('discards what it cannot read, rather than repairing it', () => {
    for (const raw of [
      '{',
      '"x"',
      'null',
      stored({ v: 2 }),
      stored({ view: { ...DRAFT.view, panoId: '' } }),
      stored({ view: { ...DRAFT.view, heading: 'north' } }),
      stored({ view: null }),
      stored({ inside: 'yes' }),
      stored({ mapZoom: null }),
    ]) {
      localStorage.setItem(KEY, raw)
      expect(loadDraft(localStorage, KEY)).toBeNull()
      expect(localStorage.getItem(KEY)).toBeNull()
    }
  })

  it("sweeps the same player's old drafts, spares fresh ones and everybody else's", () => {
    const fresh = draftKey({ userId: 'u1', term: 'Gelbe Tür', timed: false })
    const old = draftKey({ userId: 'u1', term: 'Blaue Bank', timed: true })
    const theirs = draftKey({ userId: 'u2', term: 'Blaue Bank', timed: true })
    saveDraft(localStorage, KEY, DRAFT, NOW)
    saveDraft(localStorage, fresh, DRAFT, NOW - 47 * HOUR)
    saveDraft(localStorage, old, DRAFT, NOW - 49 * HOUR)
    saveDraft(localStorage, theirs, DRAFT, NOW - 49 * HOUR)

    sweepDrafts(localStorage, draftPrefix('u1'), KEY, NOW)

    expect(localStorage.getItem(KEY)).not.toBeNull()
    expect(localStorage.getItem(fresh)).not.toBeNull()
    expect(localStorage.getItem(theirs)).not.toBeNull()
    expect(localStorage.getItem(old)).toBeNull()
  })

  it('plays on without a storage that works', () => {
    const denied = () => {
      throw new Error('denied')
    }
    const broken = {
      getItem: denied,
      setItem: denied,
      removeItem: denied,
    } as unknown as Storage

    expect(() => saveDraft(broken, KEY, DRAFT)).not.toThrow()
    expect(loadDraft(broken, KEY)).toBeNull()
    expect(loadDraft(null, KEY)).toBeNull()
  })
})
