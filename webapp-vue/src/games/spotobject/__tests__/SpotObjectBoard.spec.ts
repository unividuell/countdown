import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import type { Ref } from 'vue'
import SpotObjectBoard from '../SpotObjectBoard.vue'
import { useStreetView } from '../useStreetView'
import type { StreetViewDeps, StreetViewState } from '../useStreetView'
import { saveDraft } from '../draft'
import type { SpotDraft } from '../draft'

// happy-dom has no Google Maps: everything Google lives in `useStreetView`, so the board's own
// spec only ever sees the composable's public shape, never the API it wraps.
vi.mock('../useStreetView', () => ({ useStreetView: vi.fn() }))

enableAutoUnmount(afterEach)

function mockStreetView(overrides: Partial<StreetViewState> = {}): {
  error: Ref<string | null>
  ready: Ref<boolean>
  mount: ReturnType<typeof vi.fn>
  pano: StreetViewState
  noCoverage: Ref<boolean>
  heading: Ref<number | null>
  currentTip: ReturnType<typeof vi.fn>
  currentDraft: ReturnType<typeof vi.fn>
  toWorldMap: ReturnType<typeof vi.fn>
  toPanorama: ReturnType<typeof vi.fn>
  openMiniMap: ReturnType<typeof vi.fn>
  jumpMissed: Ref<boolean>
} {
  const double = {
    error: ref<string | null>(null),
    ready: ref(true),
    mount: vi.fn(),
    pano: reactive<StreetViewState>({ visible: false, panoId: null, ...overrides }),
    noCoverage: ref(false),
    heading: ref<number | null>(null),
    currentTip: vi.fn().mockReturnValue(null),
    currentDraft: vi.fn().mockReturnValue(null),
    toWorldMap: vi.fn(),
    toPanorama: vi.fn(),
    openMiniMap: vi.fn().mockResolvedValue(undefined),
    jumpMissed: ref(false),
  }
  vi.mocked(useStreetView).mockReturnValue(double)
  return double
}

function mountBoard(disabled = false, draftKey: string | null = null) {
  return mount(SpotObjectBoard, { props: { disabled, trailColor: '#8e44ad', draftKey } })
}

const KEY = 'spot-object:draft:u1:1:0badc0de'

const DRAFT: SpotDraft = {
  view: { panoId: 'pano-42', heading: 212, pitch: -3, zoom: 2 },
  inside: true,
  mapZoom: 16,
}

/** What the board handed the composable: how it is told to resume, and where it hears a move. */
function streetViewDeps(): StreetViewDeps {
  return vi.mocked(useStreetView).mock.lastCall![0]
}

describe('SpotObjectBoard', () => {
  beforeEach(() => {
    mockStreetView()
  })

  it('disables „Gefunden“ until a panorama is open', async () => {
    const double = mockStreetView({ visible: false })
    const w = mountBoard()

    expect(w.get('[data-test="spot-guess-button"]').attributes('disabled')).toBeDefined()

    double.pano.visible = true
    double.pano.panoId = 'pano-1'
    await w.vm.$nextTick()

    expect(w.get('[data-test="spot-guess-button"]').attributes('disabled')).toBeUndefined()
  })

  it('emits the view read at the click, not one it kept', async () => {
    const double = mockStreetView({ visible: true, panoId: 'pano-42' })
    double.currentTip.mockReturnValue({ panoId: 'pano-42', heading: 212, pitch: -3, zoom: 2 })
    const w = mountBoard()
    await w.vm.$nextTick()

    await w.get('[data-test="spot-guess-button"]').trigger('click')

    expect(double.currentTip).toHaveBeenCalledOnce()
    expect(w.emitted('guess')).toEqual([[{ panoId: 'pano-42', heading: 212, pitch: -3, zoom: 2 }]])
  })

  it('emits nothing when there is no open panorama to read', async () => {
    mockStreetView({ visible: true, panoId: 'pano-42' })
    const w = mountBoard()

    await w.get('[data-test="spot-guess-button"]').trigger('click')

    expect(w.emitted('guess')).toBeUndefined()
  })

  /** The map has three sizes and the largest one *is* the world map — there is no other way out. */
  it('reaches the world map by growing the mini-map to full screen', async () => {
    const double = mockStreetView({ visible: true })
    const w = mountBoard()
    await w.get('[data-test="spot-mini-open"]').trigger('click')

    await w.get('[data-test="spot-mini-full"]').trigger('click')

    expect(double.toWorldMap).toHaveBeenCalledOnce()
  })

  /**
   * Google's logo is fixed to the bottom-left of both the map and the panorama and cannot be moved
   * or hidden; the „Map data ©… / Terms“ text sits bottom-right. Covering either breaks the terms
   * of service, so the whole bottom band is Google's and our controls live in the top row.
   */
  it('keeps its controls out of Google’s bottom band', () => {
    const w = mountBoard()

    // The row sits inside the stack that is anchored to the top edge, below whatever the slot put
    // there — so what has to hold is that the stack starts at the top and nothing reaches the
    // bottom.
    const stack = w.get('[data-test="spot-actions"]').element.parentElement!
    expect(stack.className).toContain('top-0')
    expect(w.html()).not.toContain('bottom-0')
  })

  /**
   * The term rides over the map while searching; the reveal puts the same band in the card. It
   * shares its row with the two controls now — no layout in happy-dom, so what a spec can hold is
   * that the row is a wrapping one and that all three are in it.
   */
  it('gives the term the row between its two controls', () => {
    const w = mount(SpotObjectBoard, {
      props: { disabled: false, trailColor: '#8e44ad' },
      slots: { default: '<p data-test="slotted">„Rosa Gartenzwerg“</p>' },
    })

    const row = w.get('[data-test="spot-actions"]')
    expect(row.classes()).toContain('flex-wrap')
    expect(row.element.contains(w.get('[data-test="slotted"]').element)).toBe(true)
    expect(row.element.contains(w.get('[data-test="spot-guess-button"]').element)).toBe(true)
  })

  /**
   * The panorama's chrome carries z-indexes in the millions. Without a stacking context around
   * the map element they compete in the root context and win, and the whole overlay row — term,
   * „Zur Weltkarte“, „Gefunden“ — disappears the moment somebody drops the Pegman.
   */
  it('isolates the map element so the panorama cannot paint over the controls', () => {
    const w = mountBoard()

    expect(w.get('[data-test="spot-map"]').classes()).toContain('isolate')
  })

  /**
   * The crosshair is one thing now, not two: the centre the object has to be in before „Gefunden“.
   * On the map it used to be the aim as well, and a press lands where the finger is.
   */
  it('marks the centre of the panorama, and nothing on the map', async () => {
    const double = mockStreetView({ visible: false })
    const w = mountBoard()

    expect(w.find('[data-test="spot-crosshair"]').exists()).toBe(false)

    double.pano.visible = true
    await w.vm.$nextTick()

    expect(w.find('[data-test="spot-crosshair"]').exists()).toBe(true)
  })

  /** North is already up on the world map; in the panorama it is the one thing you cannot see. */
  it('names the direction only where there is a direction to name', async () => {
    const double = mockStreetView({ visible: false })
    const w = mountBoard()

    expect(w.find('[data-test="spot-compass"]').exists()).toBe(false)

    double.pano.visible = true
    double.heading.value = 90
    await w.vm.$nextTick()

    const band = w.get('[data-test="spot-compass"]')
    expect(band.text()).toContain('O')
    // Above the term, which is above the actions: the band is the top edge of the stage.
    expect(band.element.parentElement).toBe(
      w.get('[data-test="spot-actions"]').element.parentElement,
    )
    expect(band.element.previousElementSibling).toBeNull()
  })

  it('says when the aimed point has no panorama to walk into', async () => {
    const double = mockStreetView()
    const w = mountBoard()

    expect(w.find('[data-test="spot-no-coverage"]').exists()).toBe(false)

    double.noCoverage.value = true
    await w.vm.$nextTick()

    expect(w.find('[data-test="spot-no-coverage"]').exists()).toBe(true)
  })

  it('says so when the map could not be loaded', async () => {
    const double = mockStreetView()
    double.error.value = 'boom'
    const w = mountBoard()
    await w.vm.$nextTick()

    expect(w.find('[data-test="spot-error"]').exists()).toBe(true)
    // On white, its on-surface-variant text went light grey on white in the dark.
    expect(w.get('[data-test="spot-error"]').classes()).toContain('bg-surface-container-lowest/95')
  })

  it('stays quiet about a failed load while sealed — the cover already says so', async () => {
    const double = mockStreetView()
    double.error.value = 'boom'
    const w = mount(SpotObjectBoard, {
      props: { disabled: false, trailColor: '#8e44ad', sealed: true },
    })
    await w.vm.$nextTick()

    expect(w.find('[data-test="spot-error"]').exists()).toBe(false)
  })
  /**
   * The row's right-hand end belongs to „Gefunden“, and on the line it wraps onto it is alone
   * there. `justify-end` and not an auto margin: an auto margin would take the free space before
   * the term's `grow` ever saw it, and the term would stop being centred between the controls.
   */
  it('keeps „Gefunden“ at the row’s right-hand end', () => {
    mockStreetView({ visible: true })
    const w = mountBoard()

    expect(w.get('[data-test="spot-actions"]').classes()).toContain('justify-end')
    expect(w.get('[data-test="spot-guess-button"]').classes()).not.toContain('ms-auto')
  })

  /** Submitting stays possible at every size: the map is a view onto the round, not a modal. */
  it('keeps „Gefunden“ while the mini-map is open', async () => {
    mockStreetView({ visible: true, panoId: 'pano-1' })
    const w = mountBoard()

    await w.get('[data-test="spot-mini-open"]').trigger('click')

    expect(w.get('[data-test="spot-guess-button"]').attributes('disabled')).toBeUndefined()
  })

  it('opens the panel from the slot „Weltkarte“ used to hold', async () => {
    const double = mockStreetView({ visible: true })
    const w = mountBoard()

    await w.get('[data-test="spot-mini-open"]').trigger('click')

    expect(double.openMiniMap).toHaveBeenCalledWith(w.get('[data-test="spot-mini-stage"]').element)
    // One control per step: the way down is the panel's own, so this button steps aside.
    expect(w.find('[data-test="spot-mini-open"]').exists()).toBe(false)
  })

  /**
   * No layout in happy-dom, so the structural proxy. The icon shares the term's row; the map at
   * its middle size cannot — the row is where the term is, and a 200px square in it would push
   * everything else off screen — so it opens one row below, out of the control it grows from.
   */
  it('keeps the icon in the term’s row and opens the panel under it', async () => {
    mockStreetView({ visible: true })
    const w = mountBoard()
    const row = w.get('[data-test="spot-actions"]').element
    // Read before the press: the icon steps aside once the panel is open.
    expect(row.contains(w.get('[data-test="spot-mini-open"]').element)).toBe(true)

    await w.get('[data-test="spot-mini-open"]').trigger('click')

    const panel = w.get('[data-test="spot-mini-panel"]').element
    expect(row.contains(panel)).toBe(false)
    expect(row.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('closes the mini-map on its own button', async () => {
    mockStreetView({ visible: true })
    const w = mountBoard()
    await w.get('[data-test="spot-mini-open"]').trigger('click')

    await w.get('[data-test="spot-mini-close"]').trigger('click')

    expect(w.find('[data-test="spot-mini-open"]').exists()).toBe(true)
  })

  /**
   * Shrinking is not re-entering: the panorama was only hidden, so it comes back where it was left
   * rather than wherever a fresh search around the map's centre lands.
   */
  it('shrinks back into the panorama it left, and lands on the panel again', async () => {
    const double = mockStreetView({ visible: true })
    const w = mountBoard()
    await w.get('[data-test="spot-mini-open"]').trigger('click')
    await w.get('[data-test="spot-mini-full"]').trigger('click')

    double.pano.visible = false
    double.pano.panoId = 'pano-1'
    await w.vm.$nextTick()
    await w.get('[data-test="spot-street-view"]').trigger('click')

    expect(double.toPanorama).toHaveBeenCalledOnce()

    double.pano.visible = true
    await w.vm.$nextTick()

    // `v-show`, so presence proves nothing — the panel is in the DOM at every size.
    expect(w.get<HTMLElement>('[data-test="spot-mini-panel"]').element.style.display).not.toBe(
      'none',
    )
  })

  it('has no size to step between before the first panorama', () => {
    mockStreetView({ visible: false, panoId: null })
    const w = mountBoard()

    expect(w.find('[data-test="spot-mini-open"]').exists()).toBe(false)
    expect(w.find('[data-test="spot-street-view"]').exists()).toBe(false)
  })

  describe('draft', () => {
    beforeEach(() => localStorage.clear())
    afterEach(() => vi.useRealTimers())

    it('resumes from the draft under its key', () => {
      saveDraft(localStorage, KEY, DRAFT)
      mountBoard(false, KEY)

      expect(streetViewDeps().resume!()).toEqual(DRAFT)
    })

    it('resumes nothing without a key', () => {
      saveDraft(localStorage, KEY, DRAFT)
      mountBoard()

      expect(streetViewDeps().resume!()).toBeNull()
    })

    it('writes once per stretch of moves, not per frame', () => {
      vi.useFakeTimers()
      const double = mockStreetView({ visible: true, panoId: 'pano-42' })
      double.currentDraft.mockReturnValue(DRAFT)
      mountBoard(false, KEY)

      for (let frame = 0; frame < 10; frame++) streetViewDeps().onMove!()
      expect(localStorage.getItem(KEY)).toBeNull()

      vi.advanceTimersByTime(300)
      expect(double.currentDraft).toHaveBeenCalledOnce()
      expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject(DRAFT)
    })

    it('writes the view before „Gefunden“ hands it on, for a detour through the login', async () => {
      const double = mockStreetView({ visible: true, panoId: 'pano-42' })
      double.currentTip.mockReturnValue(DRAFT.view)
      double.currentDraft.mockReturnValue(DRAFT)
      const w = mountBoard(false, KEY)

      await w.get('[data-test="spot-guess-button"]').trigger('click')

      expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject(DRAFT)
      expect(w.emitted('guess')).toEqual([[DRAFT.view]])
    })

    it('writes what the throttle still holds when the page goes away', () => {
      vi.useFakeTimers()
      const double = mockStreetView({ visible: true, panoId: 'pano-42' })
      double.currentDraft.mockReturnValue(DRAFT)
      mountBoard(false, KEY)

      streetViewDeps().onMove!()
      window.dispatchEvent(new Event('pagehide'))

      expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject(DRAFT)
    })

    it('writes nothing once unmounted — the game has dropped the draft by then', () => {
      vi.useFakeTimers()
      const double = mockStreetView({ visible: true, panoId: 'pano-42' })
      double.currentDraft.mockReturnValue(DRAFT)
      const w = mountBoard(false, KEY)

      streetViewDeps().onMove!()
      w.unmount()
      vi.advanceTimersByTime(300)

      expect(localStorage.getItem(KEY)).toBeNull()
    })

    /** Google's listeners outlive the board: a detached panorama still fires `pano_changed`. */
    it('ignores moves Google reports after the board is gone', () => {
      vi.useFakeTimers()
      const double = mockStreetView({ visible: true, panoId: 'pano-42' })
      double.currentDraft.mockReturnValue(DRAFT)
      const w = mountBoard(false, KEY)

      w.unmount()
      streetViewDeps().onMove!()
      window.dispatchEvent(new Event('pagehide'))
      vi.advanceTimersByTime(300)

      expect(localStorage.getItem(KEY)).toBeNull()
    })
  })
})
