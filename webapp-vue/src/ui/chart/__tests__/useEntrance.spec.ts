import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref, useTemplateRef } from 'vue'
import * as motion from '@/ui/motion'
import { useEntrance, useMarksEntrance } from '../useEntrance'

enableAutoUnmount(afterEach)

/** Reports visibility by hand, and hands out frames by hand. */
let report: (visible: boolean) => void
let reportEntry: (entry: Partial<IntersectionObserverEntry>) => void
let frames: FrameRequestCallback[]
const frame = (ts: number) => frames.splice(0).forEach((f) => f(ts))

beforeEach(() => {
  frames = []
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        reportEntry = (entry) => cb([entry as IntersectionObserverEntry], this as never)
        report = (visible) => reportEntry({ intersectionRatio: visible ? 0.5 : 0 })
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

  // A 568px card in a 568 x 232 window, a small phone on its side: never half in view.
  it.each([
    ['the card fills a low window', 568, true],
    ['half of the window is still another card', 250, false],
  ])('starts when %s: width %i', (_name, width, starts) => {
    const e = make()
    reportEntry({
      intersectionRatio: (width * 232) / 568 ** 2,
      intersectionRect: { width, height: 232 } as DOMRectReadOnly,
      rootBounds: { width: 568, height: 232 } as DOMRectReadOnly,
    })
    expect(e.playing.value).toBe(starts)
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

describe('useMarksEntrance', () => {
  it('lets the marks in one after the other and leaves nothing behind', async () => {
    const w = mount(
      defineComponent({
        setup() {
          useMarksEntrance(useTemplateRef<HTMLElement>('root'), { ms: 1000, span: 0.5 })
          return () =>
            h('div', { ref: 'root' }, [
              h('i', { 'data-enter': 0 }),
              h('i', { 'data-enter': 1 }),
              h('i'),
            ])
        },
      }),
    )
    const entered = () =>
      w.findAll<HTMLElement>('i').map((i) => i.element.style.getPropertyValue('--entered'))
    await nextTick()
    expect(entered()).toEqual(['0', '0', ''])

    report(true)
    frame(0)
    frame(250)
    await nextTick()
    expect(entered()).toEqual(['0.875', '0', ''])

    // Halfway the first has arrived, the last sets out.
    frame(500)
    await nextTick()
    expect(entered()).toEqual(['', '0', ''])

    frame(1000)
    await nextTick()
    expect(entered()).toEqual(['', '', ''])
  })
  it('queues a mark that comes later', async () => {
    const count = ref(1)
    const w = mount(
      defineComponent({
        setup() {
          useMarksEntrance(useTemplateRef<HTMLElement>('root'), { ms: 1000 })
          return () =>
            h(
              'div',
              { ref: 'root' },
              Array.from({ length: count.value }, () => h('i', { 'data-enter': 0 })),
            )
        },
      }),
    )
    count.value = 2
    await nextTick()
    const entered = w
      .findAll<HTMLElement>('i')
      .map((i) => i.element.style.getPropertyValue('--entered'))
    expect(entered).toEqual(['0', '0'])
  })
})
