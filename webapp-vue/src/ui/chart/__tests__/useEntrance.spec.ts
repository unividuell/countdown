import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { defineComponent, h, useTemplateRef } from 'vue'
import * as motion from '@/ui/motion'
import { useEntrance } from '../useEntrance'

enableAutoUnmount(afterEach)

/** Reports visibility by hand, and hands out frames by hand. */
let report: (visible: boolean) => void
let frames: FrameRequestCallback[]
const frame = (ts: number) => frames.splice(0).forEach((f) => f(ts))

beforeEach(() => {
  frames = []
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        report = (visible) =>
          cb([{ isIntersecting: visible } as IntersectionObserverEntry], this as never)
      }
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f))
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []))
  vi.spyOn(motion, 'prefersReducedMotion').mockReturnValue(false)
  vi.spyOn(motion, 'inBackground').mockReturnValue(false)
})
afterEach(() => vi.unstubAllGlobals())

function make() {
  let entrance!: ReturnType<typeof useEntrance>
  mount(
    defineComponent({
      setup() {
        entrance = useEntrance(useTemplateRef<HTMLElement>('root'), 1000)
        return () => h('div', { ref: 'root' })
      },
    }),
  )
  return entrance
}

describe('useEntrance', () => {
  it('waits at 0 until it comes into view, then runs to 1', () => {
    const e = make()
    expect(e.progress.value).toBe(0)
    report(false)
    expect(e.playing.value).toBe(false)

    report(true)
    expect(e.playing.value).toBe(true)
    frame(5000)
    frame(5250)
    expect(e.progress.value).toBe(0.25)
    frame(6100)
    expect(e.progress.value).toBe(1)
    expect(e.playing.value).toBe(false)
    expect(frames).toHaveLength(0)
  })

  it('plays again from 0', () => {
    const e = make()
    report(true)
    frame(0)
    frame(1000)

    e.play()
    frame(9000)
    expect(e.progress.value).toBe(0)
    frame(9500)
    expect(e.progress.value).toBe(0.5)
  })

  it('pauses where it is and goes on from there', () => {
    const e = make()
    report(true)
    frame(0)
    frame(400)

    e.pause()
    expect(e.playing.value).toBe(false)
    expect(e.progress.value).toBe(0.4)
    expect(frames).toHaveLength(0)

    // The time spent paused does not count.
    e.play()
    frame(9000)
    expect(e.progress.value).toBe(0.4)
    frame(9600)
    expect(e.progress.value).toBe(1)
  })

  it('rests at 1 under reduced motion and in the background', () => {
    vi.mocked(motion.prefersReducedMotion).mockReturnValue(true)
    const reduced = make()
    report(true)
    expect(reduced.progress.value).toBe(1)

    vi.mocked(motion.prefersReducedMotion).mockReturnValue(false)
    vi.mocked(motion.inBackground).mockReturnValue(true)
    const hidden = make()
    report(true)
    expect(hidden.progress.value).toBe(1)
  })

  it('rests at 1 where nothing reports visibility', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    expect(make().progress.value).toBe(1)
  })
})
