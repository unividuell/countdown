import { onMounted, onUnmounted, onUpdated, ref, watch } from 'vue'
import type { ComponentPublicInstance, Ref } from 'vue'
import { inBackground, prefersReducedMotion } from '@/ui/motion'

/** Half of it is in view, or it takes half the window: on a low one the first may never happen. */
function halfInView({
  intersectionRatio,
  intersectionRect,
  rootBounds,
}: IntersectionObserverEntry) {
  if (intersectionRatio >= 0.5) return true
  if (!rootBounds) return false
  const area = (r: DOMRectReadOnly) => r.width * r.height
  return area(intersectionRect) >= area(rootBounds) / 2
}

/** What enters: an element, or a component by its root element. */
type Root = Ref<HTMLElement | ComponentPublicInstance | null>
const elementOf = (root: Root): HTMLElement | null =>
  root.value && '$el' in root.value ? root.value.$el : root.value

/**
 * A chart's entrance: `progress` runs from 0 to 1 over `ms`, once, when `root` is half in view —
 * in the carousel that is the swipe onto its card. The chart draws itself from `progress`; at 1 it
 * is at rest.
 *
 *     0 ──(in view)──► 0 … 1 ──(play)──► 0 … 1
 *                       │ ▲
 *                 (pause)─┘ (play): goes on from there
 */
export function useEntrance(root: Root, ms: number) {
  // Without an observer nothing would ever start it: rest.
  const progress = ref(typeof IntersectionObserver === 'function' ? 0 : 1)
  const playing = ref(false)
  let observer: IntersectionObserver | null = null
  let frame = 0

  function pause(): void {
    cancelAnimationFrame(frame)
    playing.value = false
  }

  /** From the start when at rest, else on from where it stands. */
  function play(): void {
    pause()
    if (prefersReducedMotion() || inBackground()) {
      progress.value = 1
      return
    }

    if (progress.value === 1) progress.value = 0
    playing.value = true
    const from = progress.value
    let start: number | null = null
    const step = (ts: number) => {
      start ??= ts - from * ms
      progress.value = Math.min(1, (ts - start) / ms)
      if (progress.value < 1) frame = requestAnimationFrame(step)
      else playing.value = false
    }
    frame = requestAnimationFrame(step)
  }

  onMounted(() => {
    const el = elementOf(root)
    if (progress.value === 1 || !el) return
    observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry || !halfInView(entry)) return
        observer?.disconnect()
        play()
      },
      { threshold: [0.1, 0.2, 0.3, 0.4, 0.5] },
    )
    observer.observe(el)
  })

  onUnmounted(() => {
    observer?.disconnect()
    cancelAnimationFrame(frame)
  })

  return { progress, playing, play, pause }
}

/** How far a mark has come, eased out. `at` (0 to 1) is its place, `span` the share it takes. */
function enteredAt(progress: number, at: number, span: number): number {
  if (progress >= 1) return 1
  const t = Math.min(1, Math.max(0, (progress - (1 - span) * at) / span))
  return 1 - (1 - t) ** 3
}

/**
 * The entrance for many small marks, e.g. a calendar's 300 cells, one after the other. A mark has
 * `data-enter`, its place in the queue, and draws itself from `--entered` (0 to 1; `chart.css`):
 *
 *     data-enter="0"   ███████░░░░░░░    starts first
 *     data-enter=".5"  ░░░███████░░░░
 *     data-enter="1"   ░░░░░░░███████    arrives last
 *                      └ span ┘
 *
 * A frame renders no component and writes only the marks in motion: one variable on `root` would
 * restyle everything below it, 6 ms instead of 0.5.
 */
export function useMarksEntrance(
  root: Root,
  { ms, span = 0.3 }: { ms: number; span?: number },
): void {
  const { progress } = useEntrance(root, ms)
  const written = new WeakMap<HTMLElement, number>()

  function draw(): void {
    for (const mark of elementOf(root)?.querySelectorAll<HTMLElement>('[data-enter]') ?? []) {
      const entered = enteredAt(progress.value, Number(mark.dataset.enter), span)
      if ((written.get(mark) ?? 1) === entered) continue

      written.set(mark, entered)
      // Arrived: nothing stays behind, the mark rests without it.
      if (entered === 1) mark.style.removeProperty('--entered')
      else mark.style.setProperty('--entered', String(entered))
    }
  }

  onMounted(draw)
  watch(progress, draw)
  // Marks that new data brings queue up with the others.
  onUpdated(draw)
}
