import { onMounted, onUnmounted, ref } from 'vue'
import type { Ref } from 'vue'
import { inBackground, prefersReducedMotion } from '@/ui/motion'

/**
 * A chart's entrance: `progress` runs from 0 to 1 over `ms`, once, when half of `root` is in view —
 * in the carousel that is the swipe onto its card. The chart draws itself from `progress`; at 1 it
 * is at rest.
 *
 *     0 ──(in view)──► 0 … 1 ──(play)──► 0 … 1
 *                       │ ▲
 *                 (pause)─┘ (play): goes on from there
 */
export function useEntrance(root: Ref<HTMLElement | null>, ms: number) {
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
    if (progress.value === 1 || !root.value) return
    observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer?.disconnect()
        play()
      },
      { threshold: 0.5 },
    )
    observer.observe(root.value)
  })

  onUnmounted(() => {
    observer?.disconnect()
    cancelAnimationFrame(frame)
  })

  return { progress, playing, play, pause }
}
