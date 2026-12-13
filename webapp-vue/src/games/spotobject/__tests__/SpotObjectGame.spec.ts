import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import type { Ref } from 'vue'
import RevealCover from '@/ui/RevealCover.vue'
import SpotObjectBoard from '../SpotObjectBoard.vue'
import SpotObjectGame from '../SpotObjectGame.vue'
import SpotObjectReviewRules from '../SpotObjectReviewRules.vue'
import SpotObjectRules from '../SpotObjectRules.vue'
import type { GameProps } from '@/games/GameProps'
import { gameEntry, gameProps } from '@/games/__tests__/gameFixtures'
import { draftKey, saveDraft } from '../draft'

// happy-dom has no Google Maps: SpotObjectBoard delegates everything Google to `useStreetView`,
// so this spec only ever sees the composable's public shape, exactly like `SpotObjectBoard.spec.ts`.
vi.mock('../useStreetView', () => ({ useStreetView: vi.fn() }))

import { useStreetView } from '../useStreetView'

function mockStreetView(over: Partial<{ ready: Ref<boolean>; error: Ref<string | null> }> = {}) {
  const mount = vi.fn()
  vi.mocked(useStreetView).mockReturnValue({
    error: ref<string | null>(null),
    ready: ref(true),
    mount,
    pano: reactive({ visible: true, panoId: 'pano-42' }),
    noCoverage: ref(false),
    heading: ref<number | null>(null),
    currentTip: () => ({ panoId: 'pano-42', heading: 12, pitch: -3, zoom: 2 }),
    currentDraft: () => null,
    toWorldMap: vi.fn(),
    toPanorama: vi.fn(),
    openMiniMap: vi.fn().mockResolvedValue(undefined),
    jumpMissed: ref(false),
    ...over,
  })
  return { mount }
}

const PAYLOAD = { term: 'Roter Briefkasten' }

const MINE = gameEntry({
  userId: 'mine',
  username: 'Leela',
  guess: { panoId: 'pano-1', heading: 0, pitch: 0, zoom: 1 },
  outcome: { country: 'DE' },
  points: 1,
})

function mountGame(over: Partial<GameProps> = {}, global: Record<string, unknown> = {}) {
  return mount(SpotObjectGame, {
    props: gameProps({
      payload: PAYLOAD,
      awardRule: 'ALL_QUALIFYING',
      awardPoints: 1,
      review: {
        open: true,
        canOverride: false,
        vote: vi.fn().mockResolvedValue(undefined),
        override: vi.fn().mockResolvedValue(undefined),
      },
      ...over,
    }),
    global,
  })
}

describe('SpotObjectGame', () => {
  it('shows the board while there is no entry of one’s own', () => {
    mockStreetView()
    const wrapper = mountGame()

    expect(wrapper.find('[data-test="spot-map"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="tip-grid"]').exists()).toBe(false)
  })

  it('switches to the reveal once the viewer has played', () => {
    mockStreetView()
    const wrapper = mountGame({ entries: [MINE], mineUserId: 'mine' })

    expect(wrapper.find('[data-test="tip-grid"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="spot-map"]').exists()).toBe(false)
  })

  /**
   * The server opens a closed round's payload and everyone's tips to every viewer, played or not.
   * Without this the board would be the face a non-player gets on a finished round: the tips they
   * are entitled to are unreachable, and `RoundHistory` mounts one billed Maps JS load per card.
   */
  it('shows the reveal on a closed round to someone who did not play it', () => {
    mockStreetView()
    const wrapper = mountGame({ entries: [MINE], mineUserId: null, closed: true })

    expect(wrapper.find('[data-test="tip-grid"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="spot-map"]').exists()).toBe(false)
  })

  /**
   * Searching and judging are the same round, so the term has to read the same in both faces and
   * in the same place — otherwise a reviewer re-reads it against a different frame than the
   * player searched under.
   */
  it('carries the term above the board and above the reveal alike', () => {
    mockStreetView()

    const playing = mountGame()
    expect(playing.get('[data-test="spot-term"]').text()).toContain('Roter Briefkasten')

    const reviewing = mountGame({ entries: [MINE], mineUserId: 'mine' })
    expect(reviewing.get('[data-test="spot-term"]').text()).toContain('Roter Briefkasten')
  })

  /**
   * Two boxes, one per face: how to play while playing, how to judge while judging. Asserted on
   * which box is mounted, not on a phrase inside it — the wording of a rule is meant to be
   * polished, and a test that quotes it turns every polish into a red build.
   */
  it('explains the game on the board and the review on the reveal', () => {
    mockStreetView()

    const playing = mountGame()
    expect(playing.findComponent(SpotObjectRules).exists()).toBe(true)
    expect(playing.findComponent(SpotObjectReviewRules).exists()).toBe(false)

    const reviewing = mountGame({ entries: [MINE], mineUserId: 'mine' })
    expect(reviewing.findComponent(SpotObjectReviewRules).exists()).toBe(true)
    // The game master's override stays out of the rules on purpose.
    expect(reviewing.text()).not.toContain('Spielleiter')
  })

  /** Rules for a control that is not there are just more to read past. */
  it('drops the review box for a viewer who has no ballot to cast', () => {
    mockStreetView()

    const wrapper = mountGame({ entries: [MINE], mineUserId: null, closed: true })

    expect(wrapper.find('[data-test="tip-grid"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Daumen')
  })

  it('emits the tip the board produced', async () => {
    mockStreetView()
    const wrapper = mountGame()

    await wrapper.get('[data-test="spot-guess-button"]').trigger('click')

    expect(wrapper.emitted('guess')).toEqual([
      [{ panoId: 'pano-42', heading: 12, pitch: -3, zoom: 2 }],
    ])
  })

  it('keys the board’s draft by player, phase and term', () => {
    mockStreetView()

    const w = mountGame({ entries: [{ ...MINE, guess: null }], mineUserId: 'mine' })

    expect(w.getComponent(SpotObjectBoard).props('draftKey')).toBe(
      draftKey({ userId: 'mine', term: PAYLOAD.term, timed: false }),
    )
  })

  it('keeps no draft for a viewer without a player', () => {
    mockStreetView()

    const w = mountGame({ mineUserId: null })

    expect(w.getComponent(SpotObjectBoard).props('draftKey')).toBeNull()
  })

  it('drops the draft once the tip is in', () => {
    mockStreetView()
    const key = draftKey({ userId: 'mine', term: PAYLOAD.term, timed: false })
    saveDraft(localStorage, key, {
      view: { panoId: 'pano-1', heading: 0, pitch: 0, zoom: 1 },
      inside: true,
      mapZoom: 17,
    })

    mountGame({ entries: [MINE], mineUserId: 'mine' })

    expect(localStorage.getItem(key)).toBeNull()
  })

  it('says so for a payload it cannot read', () => {
    mockStreetView()
    const wrapper = mountGame({ payload: { nonsense: true } })

    expect(wrapper.find('[data-test="spot-map"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="tip-grid"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('lässt sich hier nicht anzeigen')
  })

  /** The trail is the player's own walk, so it is drawn in the colour that is theirs everywhere. */
  it('hands the board the player’s own colour for the trail', () => {
    mockStreetView()

    const w = mountGame({ entries: [{ ...MINE, guess: null }], mineUserId: 'mine' })

    expect(w.getComponent(SpotObjectBoard).props('trailColor')).toBe('#7c3aed')
  })

  it('falls back to neutral until an entry of one’s own exists', () => {
    mockStreetView()

    const w = mountGame()

    expect(w.getComponent(SpotObjectBoard).props('trailColor')).toBe('#404040')
  })

  // `judge()` gives everyone here `qualifies = true` — the hurdle is not correctness but the
  // other players striking the tip afterwards. The box has to say so.
  it('names the strike, not a correctness gate', () => {
    mockStreetView()
    const w = mountGame({ awardRule: 'CLOSEST_ONLY', awardPoints: 4 })

    expect(w.text()).toContain('Winner takes it all: 4 Punkte')
    expect(w.text()).toContain('kürzeste Zeit')
    expect(w.text()).toContain('stehen lassen')
  })

  describe('sealed', () => {
    const sealed = (over: Record<string, unknown> = {}, global: Record<string, unknown> = {}) =>
      mountGame({ payload: null, sealed: true, ...over }, global)

    it('mounts the map under the cover instead of refusing the round', () => {
      mockStreetView()
      const w = sealed()

      expect(w.text()).not.toContain('Diese Runde lässt sich hier nicht anzeigen.')
      expect(w.find('[data-test="spot-map"]').exists()).toBe(true)
      expect(w.find('[data-test="reveal-cover"]').exists()).toBe(true)
    })

    it('makes the map inert and leaves the rules outside the cover', () => {
      mockStreetView()
      const w = sealed()
      const rules = w.getComponent(SpotObjectRules).element

      expect(w.get('[data-test="spot-play"]').attributes('inert')).toBeDefined()
      expect(rules.closest('[inert]')).toBeNull()
      expect(rules.closest('[data-test="reveal-cover"]')).toBeNull()
    })

    it('tells the cover the map is still being set up', () => {
      mockStreetView({ ready: ref(false) })

      expect(sealed().getComponent(RevealCover).props('state')).toBe('preparing')
    })

    it('tells the cover once the map stands', async () => {
      mockStreetView()

      const w = sealed()
      // `scene-state` fires during the board's own setup, a sibling render away from the cover —
      // Vue only picks that up on the next tick, same as any other cross-component prop update.
      await w.vm.$nextTick()

      expect(w.getComponent(RevealCover).props('state')).toBe('ready')
    })

    it('turns a failed load into a retry that mounts the map again', async () => {
      const { mount } = mockStreetView({ ready: ref(false), error: ref('boom') })
      const w = sealed()
      await w.vm.$nextTick()
      expect(w.getComponent(RevealCover).props('state')).toBe('failed')

      w.getComponent(RevealCover).vm.$emit('retry')

      expect(mount).toHaveBeenCalledTimes(2)
      expect(w.emitted('reveal')).toBeUndefined()
    })

    it('asks for the reveal when the cover starts', () => {
      mockStreetView()
      const w = sealed()

      w.getComponent(RevealCover).vm.$emit('start')

      expect(w.emitted('reveal')).toHaveLength(1)
    })

    it('shows no term under the cover, and drops the cover in the render the term arrives in, not behind a transition', async () => {
      mockStreetView()
      // Unstubbed so a `<Transition>` wrapped around the cover would actually run instead of
      // vanishing instantly under VTU's default stub — a regression the stub would hide.
      const w = sealed({}, { stubs: { transition: false } })
      expect(w.text()).not.toContain(PAYLOAD.term)

      await w.setProps({ sealed: false, payload: PAYLOAD })

      expect(w.find('[data-test="reveal-cover"]').exists()).toBe(false)
      expect(w.text()).toContain(PAYLOAD.term)
    })
  })
})
