/**
 * The Maps JavaScript API, loaded once per document and shared.
 *
 * The one rule that must not be broken here: **never construct a `StreetViewPanorama`.** The map's
 * own default panorama (`map.getStreetView()`) costs nothing — measured — while every constructed
 * panorama object is a billed Dynamic Street View event. Walking around is the whole game, so the
 * difference is not marginal.
 *
 * The key comes from `/api/spot-object/config` rather than from a build-time variable: the SPA
 * bundle is identical on staging and production, so the bundle cannot know its environment — the
 * server does.
 */
/// <reference types="google.maps" />
import { reactive, ref } from 'vue'
import type { Ref } from 'vue'
import { apiFetch } from '@/api/client'
import { onMapPress } from './mapPress'
import { panoAt } from './panoAt'
import type { SpotDraft } from './draft'
import type { SpotObjectTip } from './types'
import { useWalkMap } from './useWalkMap'

/**
 * What the board renders: whether a panorama is open at all, and which one. The *view* inside it
 * is deliberately not here — see `currentTip`.
 */
export interface StreetViewState {
  visible: boolean
  panoId: string | null
}

const CALLBACK_NAME = '__spotObjectMapsReady'

/** One script tag for the whole document, however many boards ask for it. */
let mapsPromise: Promise<void> | null = null

function loadMapsApi(apiKey: string): Promise<void> {
  mapsPromise ??= new Promise<void>((resolve, reject) => {
    const global = window as typeof window & Record<string, () => void>
    global[CALLBACK_NAME] = () => resolve()
    const script = document.createElement('script')
    // `loading=async` is the half Google warns about when it is missing; `script.async` alone
    // does not satisfy it. The callback contract is unchanged — that is what this pattern is for.
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
      `&loading=async&callback=${CALLBACK_NAME}`
    script.async = true
    script.onerror = () => reject(new Error('failed to load the Google Maps script'))
    document.head.append(script)
  }).catch((err: unknown) => {
    // Only a *successful* load may be cached: a rejected promise kept here would answer every
    // later mount instantly without appending a script tag, and the error face's
    // „Versuch es später noch einmal“ would have no path that can succeed.
    mapsPromise = null
    throw err
  })
  return mapsPromise
}

/**
 * Arrow keys walk and turn inside Street View, and pan the map — Google handles them on its own
 * element without cancelling them, so the same press also scrolls the page out from under the
 * board. Cancelled here, on the way out: Google's handler has already run by then, so only the
 * browser's own scroll is taken away, and only for a press that started inside the map.
 */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

function swallowScrollKeys(element: HTMLElement): void {
  element.addEventListener('keydown', (event) => {
    if (SCROLL_KEYS.has(event.key)) event.preventDefault()
  })
}

export interface UseStreetView {
  error: Ref<string | null>
  /**
   * The scene stands: config and script loaded, the map built. Not „the map is idle“ — Google
   * streams tiles on every pan anyway, mid-play included, and refuses them outright on `localhost`,
   * where an idle map would never arrive.
   */
  ready: Ref<boolean>
  mount: (element: HTMLElement) => Promise<void>
  pano: StreetViewState
  /** True while the last attempt found nothing and the map has not been moved since. */
  noCoverage: Ref<boolean>
  /**
   * The direction the open panorama faces, for the compass to read. Display only — a tip still
   * takes its heading from `currentTip` at the moment of the click.
   */
  heading: Ref<number | null>
  /** The tip for the view on screen right now, or `null` while no panorama is open. */
  currentTip: () => SpotObjectTip | null
  /** Where the player stands, open panorama or not; `null` before the first panorama. */
  currentDraft: () => SpotDraft | null
  toWorldMap: () => void
  /** Back into the panorama that is still loaded, exactly where it was left. */
  toPanorama: () => void
  /** Builds the mini-map into `element` on the first open — see `useWalkMap`. */
  openMiniMap: (element: HTMLElement) => Promise<void>
  /** True while the last tap on the mini-map found nothing. */
  jumpMissed: Ref<boolean>
}

export interface StreetViewDeps {
  /** The player's own colour, which only the round knows. */
  trailColor: Ref<string>
  /** The board is locked — a press must not walk into anything. */
  locked: Ref<boolean>
  /** Where a reloaded search picks up. Asked once the map stands, not at setup. */
  resume?: () => SpotDraft | null
  /** The player walked, turned, zoomed or left the panorama: `currentDraft` has changed. */
  onMove?: () => void
  /**
   * A press on the full-screen map walked into somewhere new. The board collapses the mini-map on
   * it: a travel is a fresh start, so the panel opened before going full-screen must not pop back.
   */
  onTravel?: () => void
}

export function useStreetView({
  trailColor,
  locked,
  resume,
  onMove,
  onTravel,
}: StreetViewDeps): UseStreetView {
  const error = ref<string | null>(null)
  const ready = ref(false)
  const pano = reactive<StreetViewState>({ visible: false, panoId: null })
  const noCoverage = ref(false)
  const heading = ref<number | null>(null)
  let map: google.maps.Map | null = null
  let panorama: google.maps.StreetViewPanorama | null = null
  const walk = useWalkMap(trailColor)

  /** A mount already in flight — `retry()` while one is running joins it, rather than racing it. */
  let mounting: Promise<void> | null = null

  function mount(element: HTMLElement): Promise<void> {
    mounting ??= attemptMount(element).finally(() => {
      mounting = null
    })
    return mounting
  }

  async function attemptMount(element: HTMLElement): Promise<void> {
    try {
      error.value = null
      const config = await apiFetch<{ mapsApiKey: string }>('/api/spot-object/config')
      await loadMapsApi(config.mapsApiKey)

      map = new google.maps.Map(element, {
        center: { lat: 20, lng: 0 },
        zoom: 2,
        gestureHandling: 'greedy',
        // Kept beside the press on the map rather than replaced by it: `setPosition` searches a
        // fixed 50 m, so below the zoom where the blue lines are drawn a press finds nothing and
        // the Pegman is the only way in. Half way down the right edge rather than the API's
        // bottom-right default: on a phone held in the right hand that corner is under the thumb's
        // own knuckle. `position` is the only option this control accepts — `sources: [OUTDOOR]`
        // is rejected outright ("OUTDOOR source not supported on StreetViewControlOptions") and
        // takes the whole control down with it, leaving a map with no way into Street View at all.
        streetViewControl: true,
        streetViewControlOptions: { position: google.maps.ControlPosition.RIGHT_CENTER },
        mapTypeControl: false,
        fullscreenControl: false,
      })

      // Coverage stays on permanently: saying „ich suche jetzt in Barcelona“ needs to see where
      // there is anything to walk into — and it is what a press is aimed at, which reaches only
      // 50 m. Takes no options of its own.
      new google.maps.StreetViewCoverageLayer().setMap(map)

      // The map's own default panorama — never `new google.maps.StreetViewPanorama(...)`.
      panorama = map.getStreetView()
      panorama.setOptions({
        addressControl: false,
        showRoadLabels: false,
        panControl: false,
        enableCloseButton: false,
        fullscreenControl: false,
        // The phone-shaped control, offered on anything that reports an orientation sensor —
        // a laptop with a lid sensor included. Tilting a device to look around is not this
        // game's gesture, and the control sits in the corner explaining itself to nobody.
        motionTracking: false,
        motionTrackingControl: false,
      })

      panorama.addListener('visible_changed', () => {
        pano.visible = panorama?.getVisible() ?? false
      })
      panorama.addListener('pano_changed', () => {
        pano.panoId = panorama?.getPano() || null
        heading.value = panorama?.getPov().heading ?? null
      })

      // The world map walks along underneath, so „← Weltkarte“ comes out where the player stopped
      // rather than where they went in. Not on `pano_changed`: that announces the new id while the
      // panorama is still standing at the old coordinates — see `useWalkMap`.
      panorama.addListener('position_changed', () => {
        const position = panorama?.getPosition()
        if (position) map?.setCenter(position)
      })

      // Turning fires this and nothing else, which is why the compass cannot ride on `pano_changed`.
      panorama.addListener('pov_changed', () => {
        heading.value = panorama?.getPov().heading ?? null
      })

      // „Hier“ is the whole of that notice, so moving the map is what withdraws it.
      map.addListener('center_changed', () => {
        noCoverage.value = false
      })

      walk.attach({ map, panorama })

      // Both maps take the same press, and this is the board's own. It replaces a ring floating
      // over the map's centre: aiming with a finger beats aiming by panning, and Google's own
      // click event needs none of the pointer arithmetic that ring did.
      onMapPress(map, (at) => void enterAt(at))

      // Every change a draft would notice; the board decides when to write it.
      if (onMove) {
        for (const event of ['pano_changed', 'pov_changed', 'zoom_changed', 'visible_changed']) {
          panorama.addListener(event, onMove)
        }
        map.addListener('zoom_changed', onMove)
      }

      swallowScrollKeys(element)
      resumeAt(resume?.() ?? null)
      ready.value = true
    } catch (err) {
      // A prior attempt may already have built a map (`new google.maps.Map` succeeded, then a
      // listener registration or `walk.attach` threw) — release it before recording the error, or
      // a later mount() builds a second Map with the first one's listeners still live on top of
      // it. `google` can still be undefined here if this attempt failed before the script loaded.
      if (map) {
        if (typeof google !== 'undefined' && google.maps) {
          if (panorama) google.maps.event.clearInstanceListeners(panorama)
          google.maps.event.clearInstanceListeners(map)
        }
        element.replaceChildren()
        map = null
        panorama = null
      }
      error.value = err instanceof Error ? err.message : 'failed to load the map'
    }
  }

  /**
   * Asked once, at the click on „Gefunden“ — never assembled from mirrored state. Panning fires
   * `pov_changed` and zooming fires `zoom_changed`, so any mirror is exactly as current as the set
   * of events it subscribes to; a getter cannot be stale. The player turns to face what they found
   * *after* arriving, and that turn is the whole point of the tip.
   *
   * `heading` is such a mirror and is deliberately not read here: it exists for the compass, where
   * being a frame behind costs nothing, and a tip is not the place to find out it was wrong.
   */
  function currentTip(): SpotObjectTip | null {
    const panoId = panorama?.getPano()
    if (!panorama || !panoId) return null
    const pov = panorama.getPov()
    return { panoId, heading: pov.heading, pitch: pov.pitch, zoom: panorama.getZoom() }
  }

  function currentDraft(): SpotDraft | null {
    const view = currentTip()
    if (!map || !panorama || !view) return null

    return { view, inside: panorama.getVisible(), mapZoom: map.getZoom() ?? 2 }
  }

  /**
   * Back where a reloaded search stood. `setPano` on a known id needs no lookup, and the map's
   * centre follows the panorama's position on its own.
   */
  function resumeAt(draft: SpotDraft | null): void {
    if (!map || !panorama || !draft) return

    map.setZoom(draft.mapZoom)
    panorama.setPano(draft.view.panoId)
    panorama.setPov({ heading: draft.view.heading, pitch: draft.view.pitch })
    panorama.setZoom(draft.view.zoom)
    panorama.setVisible(draft.inside)
    if (!draft.inside) void centreOn(draft.view.panoId)
  }

  /**
   * A hidden panorama never fires `position_changed`, so the map would stay at its opening centre.
   * The lookup is the one `panoAt` already makes, by id instead of by place.
   */
  async function centreOn(panoId: string): Promise<void> {
    const found = await new google.maps.StreetViewService()
      .getPanorama({ pano: panoId })
      .catch(() => null)

    const at = found?.data.location?.latLng
    if (at) map?.setCenter(at)
  }

  /**
   * Into Street View where the map was pressed.
   *
   * The panorama is never asked to find anything itself: `setPosition` searches a fixed 50 m,
   * which is a seven-pixel target at the zoom where the blue lines appear, so on a phone the
   * press almost never landed. `panoAt` asks for a finger's reach instead and hands back an id,
   * and `setPano` on a known id is exact — there is no miss left to take back, which is why the
   * whole answer to one lives here now rather than in a status that only speaks when it changes.
   */
  async function enterAt(at: google.maps.LatLng): Promise<void> {
    if (!map || !panorama || locked.value) return

    noCoverage.value = false
    const pano = await panoAt(map, at)
    if (!panorama) return

    if (!pano) {
      noCoverage.value = true
      return
    }

    panorama.setPano(pano)
    panorama.setVisible(true)
    onTravel?.()
  }

  /** Whoever lands on a single photo — indoor and user shots are found too — uses this to get out. */
  function toWorldMap(): void {
    panorama?.setVisible(false)
  }

  /**
   * The way back up from the full-screen map. Nothing is looked up: the panorama was only hidden,
   * so showing it again is free and lands on the very panorama the player left, rather than on
   * whatever a fresh 50 m search around the map's centre would find.
   */
  function toPanorama(): void {
    panorama?.setVisible(true)
  }

  return {
    error,
    ready,
    mount,
    pano,
    noCoverage,
    heading,
    currentTip,
    currentDraft,
    toWorldMap,
    toPanorama,
    openMiniMap: walk.openMiniMap,
    jumpMissed: walk.jumpMissed,
  }
}
