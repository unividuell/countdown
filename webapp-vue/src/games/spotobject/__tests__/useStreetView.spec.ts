import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import type { Ref } from 'vue'

vi.mock('@/api/client', () => ({ apiFetch: vi.fn() }))
import { apiFetch } from '@/api/client'
import type { SpotDraft } from '../draft'

/**
 * `useStreetView` keeps its shared Maps-script promise in module state on purpose — one script
 * tag for the whole document, however many boards ask for it — so a case that reused the module
 * from a previous case would see an already-resolved load and never touch `document.createElement`
 * again. Reload the module fresh per case, the same way `usePlayback.spec.ts` does for its own
 * module state.
 */
type UseStreetView = typeof import('../useStreetView').useStreetView
let useStreetView: UseStreetView

async function loadModule(): Promise<void> {
  vi.resetModules()
  useStreetView = (await import('../useStreetView')).useStreetView
}

/**
 * A hand-stubbed `google.maps` — just enough surface for the composable to run against, so this
 * suite never loads Google's real script or reaches the network. `StreetViewPanorama` is a bare
 * spy on purpose: the rule under test is that it is never called at all, only `map.getStreetView()`.
 */
class FakePanorama {
  visible = false
  panoIdValue = 'initial-pano'
  positionValue: unknown = { lat: 48, lng: 11 }
  pov = { heading: 0, pitch: 0 }
  zoomValue = 1
  status = 'OK'
  private readonly handlers = new Map<string, Array<() => void>>()

  setOptions = vi.fn()
  setPosition = vi.fn()
  setPano = vi.fn()
  setPov = vi.fn()
  setZoom = vi.fn()
  getPosition = vi.fn(() => this.positionValue)
  getStatus = vi.fn(() => this.status)
  setVisible = vi.fn((value: boolean) => {
    this.visible = value
  })
  getVisible = vi.fn(() => this.visible)
  getPano = vi.fn(() => this.panoIdValue)
  getPov = vi.fn(() => this.pov)
  getZoom = vi.fn(() => this.zoomValue)
  addListener = vi.fn((event: string, callback: () => void) => {
    const list = this.handlers.get(event) ?? []
    list.push(callback)
    this.handlers.set(event, list)
  })

  /** Fires every listener registered for `event` — how the test simulates Google's own events. */
  fire(event: string): void {
    this.handlers.get(event)?.forEach((callback) => callback())
  }
}

class FakeMap {
  static instances: FakeMap[] = []
  readonly panorama = new FakePanorama()
  center: unknown = { lat: 48, lng: 11 }
  private readonly handlers = new Map<string, Array<(event?: unknown) => void>>()

  getStreetView = vi.fn(() => this.panorama)
  getCenter = vi.fn(() => ({ lat: () => 48 }))
  getZoom = vi.fn(() => 17)
  setCenter = vi.fn()
  setZoom = vi.fn()
  addListener = vi.fn((event: string, callback: (event?: unknown) => void) => {
    const list = this.handlers.get(event) ?? []
    list.push(callback)
    this.handlers.set(event, list)
  })

  constructor(
    readonly element: unknown,
    readonly options: Record<string, unknown>,
  ) {
    FakeMap.instances.push(this)
  }

  fire(event: string, payload?: unknown): void {
    this.handlers.get(event)?.forEach((callback) => callback(payload))
  }
}

class FakeCoverageLayer {
  setMap = vi.fn()
}

/** The trail and the mark. Only their existence matters here — `useWalkMap.spec.ts` owns both. */
class FakePolyline {
  setMap = vi.fn()
  setPath = vi.fn()
  setOptions = vi.fn()
}

class FakeMarker {
  setPosition = vi.fn()
  setIcon = vi.fn()
}

/** The lookup a press makes. `panoAt.spec.ts` owns its radius; here it only has to answer. */
const getPanorama = vi.fn()

const streetViewPanoramaCtor = vi.fn()

/** What a mount that breaks mid-build has to call on its way out — see the „releases…“ case below. */
const clearInstanceListeners = vi.fn()

/** Everything the composable is given from the round: a colour, and whether the board is locked. */
function deps(locked = false): { trailColor: Ref<string>; locked: Ref<boolean> } {
  return { trailColor: ref('#8e44ad'), locked: ref(locked) }
}

const DRAFT: SpotDraft = {
  view: { panoId: 'pano-42', heading: 213, pitch: -4, zoom: 2 },
  inside: true,
  mapZoom: 15,
}

/**
 * A press on the map: Google's click, the wait that tells it apart from a double click, and the
 * lookup that answers it. The async form of the clock drains the microtasks the lookup needs.
 */
async function pressMap(map: FakeMap, at: unknown = { lat: 41.4, lng: 2.2 }): Promise<void> {
  map.fire('click', { latLng: at })
  await vi.advanceTimersByTimeAsync(300)
}

function installFakeGoogleMaps(): void {
  FakeMap.instances = []
  vi.stubGlobal('google', {
    maps: {
      Map: FakeMap,
      ControlPosition: { RIGHT_CENTER: 7 },
      StreetViewCoverageLayer: FakeCoverageLayer,
      StreetViewPanorama: streetViewPanoramaCtor,
      Polyline: FakePolyline,
      Marker: FakeMarker,
      StreetViewService: class {
        getPanorama = getPanorama
      },
      SymbolPath: { CIRCLE: 0 },
      event: { clearInstanceListeners },
    },
  } as unknown as typeof google)
}

/**
 * Replaces the one `<script>` the composable ever creates with a plain object: nothing is ever
 * appended to a real document, so nothing ever asks the network for it. `triggerScriptLoad` reads
 * the `callback` query param straight off the assigned `src` and calls it — the same contract a
 * real `<script src=…&callback=…>` load fulfils, minus Google's server.
 */
function stubScriptTag(): { src: string; onerror: (() => void) | null } {
  const script = { src: '', async: false, onerror: null as (() => void) | null }
  const originalCreateElement = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) =>
    tagName === 'script'
      ? (script as unknown as HTMLScriptElement)
      : originalCreateElement(tagName)) as typeof document.createElement)
  vi.spyOn(document.head, 'append').mockImplementation(() => {})
  return script
}

function triggerScriptLoad(script: { src: string }): void {
  const callbackName = new URL(script.src).searchParams.get('callback')
  if (!callbackName) throw new Error('script src carries no callback param')
  const callback = (window as unknown as Record<string, () => void>)[callbackName]
  if (!callback) throw new Error(`no global callback registered as '${callbackName}'`)
  callback()
}

describe('useStreetView', () => {
  let script: { src: string; onerror: (() => void) | null }

  beforeEach(async () => {
    // A press waits out the double click on a timer, and so does the status it asks for.
    vi.useFakeTimers()
    vi.mocked(apiFetch).mockResolvedValue({ mapsApiKey: 'test-key' })
    getPanorama.mockReset()
    getPanorama.mockResolvedValue({ data: { location: { pano: 'found-pano' } } })
    installFakeGoogleMaps()
    streetViewPanoramaCtor.mockClear()
    clearInstanceListeners.mockClear()
    script = stubScriptTag()
    await loadModule()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('takes the map’s own default panorama and never constructs one', async () => {
    const { mount, error } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]
    expect(map?.getStreetView).toHaveBeenCalledOnce()
    expect(streetViewPanoramaCtor).not.toHaveBeenCalled()
    expect(error.value).toBeNull()
  })

  /**
   * Both ways in, side by side. The press is the phone-friendly one — a drag hides the spot being
   * aimed at under the finger — but it reaches only the 50 m `setPosition` is fixed at, so the
   * Pegman has to stay for everything past that.
   */
  it('keeps the Pegman and walks in where the map was pressed', async () => {
    const { mount } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    expect(map.options.streetViewControl).toBe(true)
    expect(map.options.streetViewControlOptions).toEqual({ position: 7 })

    await pressMap(map)

    // The pressed point, not the map's centre: the finger aims, so the map does not have to be
    // panned to aim with it. And the map's own panorama, moved to a known id — never a
    // constructed one.
    expect(getPanorama).toHaveBeenCalledWith({
      location: { lat: 41.4, lng: 2.2 },
      radius: expect.any(Number),
    })
    expect(map.panorama.setPano).toHaveBeenCalledWith('found-pano')
    expect(map.panorama.setVisible).toHaveBeenCalledWith(true)
    expect(streetViewPanoramaCtor).not.toHaveBeenCalled()
  })

  /**
   * A press on the full-screen map is a travel to somewhere new, so the mini-map — opened before
   * going full-screen — must not pop back when the panorama returns. The board collapses it; this
   * is the signal it hangs that on, and it fires only once the entry has found something.
   */
  it('announces a travel when a press enters a panorama', async () => {
    const onTravel = vi.fn()
    const { mount } = useStreetView({ ...deps(), onTravel })

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    await pressMap(map)

    expect(onTravel).toHaveBeenCalledOnce()
  })

  it('announces no travel when a press finds nothing', async () => {
    const onTravel = vi.fn()
    const { mount } = useStreetView({ ...deps(), onTravel })

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    getPanorama.mockRejectedValue(new Error('ZERO_RESULTS'))
    await pressMap(map)

    expect(onTravel).not.toHaveBeenCalled()
  })

  it('takes no press while the round is locked', async () => {
    const { mount } = useStreetView(deps(true))

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    await pressMap(map)

    expect(getPanorama).not.toHaveBeenCalled()
  })

  /**
   * Asked before the panorama is moved, so a press that finds nothing leaves everything as it was
   * — there is no grey „no imagery“ panel to take back, and nothing to hide.
   */
  it('says when a press found nothing, without moving anything', async () => {
    const { mount, noCoverage } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    getPanorama.mockRejectedValue(new Error('ZERO_RESULTS'))
    await pressMap(map)

    expect(noCoverage.value).toBe(true)
    expect(map.panorama.setPano).not.toHaveBeenCalled()
    expect(map.panorama.setVisible).not.toHaveBeenCalled()
  })

  it('withdraws the notice when the map moves, and when it is pressed again', async () => {
    const { mount, noCoverage } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    getPanorama.mockRejectedValue(new Error('ZERO_RESULTS'))
    await pressMap(map)
    expect(noCoverage.value).toBe(true)

    map.fire('center_changed')
    expect(noCoverage.value).toBe(false)

    await pressMap(map)
    expect(noCoverage.value).toBe(true)

    getPanorama.mockResolvedValue({ data: { location: { pano: 'found-pano' } } })
    await pressMap(map)

    expect(noCoverage.value).toBe(false)
  })

  it('turns the motion-tracking control off', async () => {
    const { mount } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    // Offered on anything reporting an orientation sensor, a laptop included, where it is a
    // phone icon in the corner that explains itself to nobody.
    const options = FakeMap.instances[0]!.panorama.setOptions.mock.calls[0]![0]
    expect(options).toMatchObject({ motionTracking: false, motionTrackingControl: false })
  })

  it('fetches the key from the config endpoint rather than a bundled constant', async () => {
    const { mount } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()

    expect(apiFetch).toHaveBeenCalledWith('/api/spot-object/config')
    expect(script.src).toContain('key=test-key')

    triggerScriptLoad(script)
    await pending
  })

  it('tracks which panorama is open, and whether one is', async () => {
    const { mount, pano } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const panorama = FakeMap.instances[0]!.panorama
    panorama.visible = true
    panorama.fire('visible_changed')
    panorama.panoIdValue = 'pano-77'
    panorama.fire('pano_changed')

    expect(pano).toEqual({ visible: true, panoId: 'pano-77' })
  })

  /**
   * The whole game: arrive somewhere, then turn until the object is in frame. Turning fires
   * `pov_changed`, never `pano_changed`, so a tip assembled from what the last `pano_changed`
   * carried would record the direction the player arrived from — a frame that does not show what
   * they found. This case therefore pans and zooms *without* firing `pano_changed`.
   */
  it('reads the view at submit time, so turning after arrival is what gets submitted', async () => {
    const { mount, currentTip } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const panorama = FakeMap.instances[0]!.panorama
    panorama.panoIdValue = 'pano-77'
    panorama.fire('pano_changed')

    panorama.pov = { heading: 212, pitch: -4 }
    panorama.zoomValue = 3

    expect(currentTip()).toEqual({ panoId: 'pano-77', heading: 212, pitch: -4, zoom: 3 })
  })

  it('has no tip to submit while no panorama is open', async () => {
    const { mount, currentTip } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    FakeMap.instances[0]!.panorama.panoIdValue = ''

    expect(currentTip()).toBeNull()
  })

  /** „Versuch es später noch einmal“ has to have a path that can succeed. */
  it('lets a later mount append a new script tag after a failed load', async () => {
    const { mount: first } = useStreetView(deps())
    const pending = first(document.createElement('div'))
    await flushPromises()
    script.onerror?.()
    await pending

    const appends = vi.mocked(document.head.append).mock.calls.length
    const { mount: second, error } = useStreetView(deps())
    const retry = second(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await retry

    expect(vi.mocked(document.head.append).mock.calls.length).toBe(appends + 1)
    expect(error.value).toBeNull()
  })

  /** A retry pressed twice (or `onMounted` racing a fast retry) must not build two Maps. */
  it('joins a mount already in flight instead of racing a second one', async () => {
    const { mount } = useStreetView(deps())
    const element = document.createElement('div')

    const first = mount(element)
    const second = mount(element)
    await flushPromises()
    triggerScriptLoad(script)
    await first
    await second

    expect(second).toBe(first)
    expect(FakeMap.instances.length).toBe(1)
  })

  /**
   * The scenario the guard exists for: a map (and its panorama, both with listeners already
   * registered) got built, then something past that point — here `walk.attach`'s own first
   * `new google.maps.Polyline` — throws. Without release, a retry would build a second Map on
   * the same element while the first one's listeners kept firing underneath it.
   */
  it('releases a map that broke mid-build before recording the error, and builds one clean map on retry', async () => {
    const { mount, error } = useStreetView(deps())
    const element = document.createElement('div')
    const replaceChildren = vi.spyOn(element, 'replaceChildren')

    class ThrowingPolyline {
      constructor() {
        throw new Error('polyline boom')
      }
    }
    const workingPolyline = (google.maps as unknown as Record<string, unknown>).Polyline
    ;(google.maps as unknown as Record<string, unknown>).Polyline = ThrowingPolyline

    const failed = mount(element)
    await flushPromises()
    triggerScriptLoad(script)
    await failed

    const map = FakeMap.instances[0]!
    expect(error.value).toBe('polyline boom')
    // Both the panorama and the map this attempt built, released before the error was recorded.
    expect(clearInstanceListeners).toHaveBeenCalledTimes(2)
    expect(clearInstanceListeners).toHaveBeenCalledWith(map.panorama)
    expect(clearInstanceListeners).toHaveBeenCalledWith(map)
    expect(replaceChildren).toHaveBeenCalledOnce()

    // The retry starts from a clean slate: a working constructor again, exactly one further
    // map, and nothing left over from the one that already went away to release a second time.
    ;(google.maps as unknown as Record<string, unknown>).Polyline = workingPolyline
    clearInstanceListeners.mockClear()

    const retried = mount(element)
    await flushPromises()
    triggerScriptLoad(script)
    await retried

    expect(error.value).toBeNull()
    expect(FakeMap.instances.length).toBe(2)
    expect(clearInstanceListeners).not.toHaveBeenCalled()
  })

  /**
   * The ring around the crosshair sits where a dropped Pegman most often lands, so it has to be
   * gone for the length of that drag. Watched through Google's own class name, which is a coupling
   * that fails harmlessly: no match means the ring simply stays, exactly as it was before.
   */
  /**
   * Google walks and turns on the arrow keys but never cancels them, so the same press scrolled
   * the page out from under the board.
   */
  it('keeps the arrow keys from scrolling the page as well', async () => {
    const element = document.createElement('div')
    const { mount } = useStreetView(deps())
    const pending = mount(element)
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const press = (key: string): boolean => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      element.dispatchEvent(event)
      return event.defaultPrevented
    }

    expect(press('ArrowDown')).toBe(true)
    // Only what scrolls: typing is nobody else's business here, and „Gefunden“ is a button.
    expect(press('Enter')).toBe(false)
  })

  it('returns to the world map by hiding the same panorama, not replacing it', async () => {
    const { mount, toWorldMap } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    toWorldMap()

    expect(FakeMap.instances[0]!.panorama.setVisible).toHaveBeenCalledWith(false)
  })

  /**
   * Shrinking back out of the full-screen map is not a second entry: the panorama was hidden, not
   * dropped, so showing it again asks Google nothing and lands on the panorama the player left.
   */
  it('comes back to the same panorama without looking anything up', async () => {
    const { mount, toWorldMap, toPanorama } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const panorama = FakeMap.instances[0]!.panorama
    toWorldMap()
    panorama.setPosition.mockClear()
    toPanorama()

    expect(panorama.setVisible).toHaveBeenLastCalledWith(true)
    expect(panorama.setPosition).not.toHaveBeenCalled()
  })

  /**
   * The whole point of walking is that you end up somewhere else. Before this, „← Weltkarte“ put
   * the player back at the point they had gone in at, however far they had walked.
   *
   * On `position_changed`, because `pano_changed` carries the new id while the panorama is still
   * standing at the old coordinates — see `useWalkMap`.
   */
  it('walks the world map along, so leaving lands where the walking stopped', async () => {
    const { mount } = useStreetView(deps())

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    map.panorama.positionValue = { lat: 41.4, lng: 2.2 }
    map.panorama.fire('position_changed')

    expect(map.setCenter).toHaveBeenCalledWith({ lat: 41.4, lng: 2.2 })
  })

  /** A reload or a login detour mid-search: the map comes back where the player stood. */
  it('resumes at the draft once the map stands, without a lookup', async () => {
    const resume = vi.fn(() => DRAFT)
    const { mount } = useStreetView({ ...deps(), resume })

    const pending = mount(document.createElement('div'))
    expect(resume).not.toHaveBeenCalled()
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    expect(map.setZoom).toHaveBeenCalledWith(15)
    expect(map.panorama.setPano).toHaveBeenCalledWith('pano-42')
    expect(map.panorama.setPov).toHaveBeenCalledWith({ heading: 213, pitch: -4 })
    expect(map.panorama.setZoom).toHaveBeenCalledWith(2)
    expect(map.panorama.setVisible).toHaveBeenCalledWith(true)
    expect(getPanorama).not.toHaveBeenCalled()
  })

  /** Hidden, the panorama reports no position, and the map would open on its default centre. */
  it('centres the world map on a hidden panorama by asking where it stands', async () => {
    getPanorama.mockResolvedValue({ data: { location: { pano: 'pano-42', latLng: 'at-42' } } })
    const { mount } = useStreetView({ ...deps(), resume: () => ({ ...DRAFT, inside: false }) })

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending
    await flushPromises()

    const map = FakeMap.instances[0]!
    expect(map.panorama.setVisible).toHaveBeenCalledWith(false)
    expect(getPanorama).toHaveBeenCalledWith({ pano: 'pano-42' })
    expect(map.setCenter).toHaveBeenCalledWith('at-42')
  })

  it('starts on the world map without a draft', async () => {
    const { mount } = useStreetView({ ...deps(), resume: () => null })

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    expect(map.panorama.setPano).not.toHaveBeenCalled()
    expect(map.setZoom).not.toHaveBeenCalled()
  })

  it('reports every walk, turn, zoom and exit, and reads the draft off Google', async () => {
    const onMove = vi.fn()
    const { mount, currentDraft } = useStreetView({ ...deps(), onMove })

    const pending = mount(document.createElement('div'))
    await flushPromises()
    triggerScriptLoad(script)
    await pending

    const map = FakeMap.instances[0]!
    for (const event of ['pano_changed', 'pov_changed', 'zoom_changed', 'visible_changed']) {
      map.panorama.fire(event)
    }
    map.fire('zoom_changed')
    expect(onMove).toHaveBeenCalledTimes(5)

    map.panorama.pov = { heading: 90, pitch: 3 }
    map.panorama.visible = true
    expect(currentDraft()).toEqual({
      view: { panoId: 'initial-pano', heading: 90, pitch: 3, zoom: 1 },
      inside: true,
      mapZoom: 17,
    })

    map.panorama.panoIdValue = ''
    expect(currentDraft()).toBeNull()
  })
})
