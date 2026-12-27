import { beforeEach, describe, expect, it } from 'vitest'
import { createGestures } from '@/trophy/gestures'

let calls: string[]
let moved: { dx: number; dy: number }
let zoom: number
let zoomedAt: number[]
let gestures: ReturnType<typeof createGestures>

const pointer = (id: number, x: number, y: number, at = 0, button = 0) => ({ id, x, y, at, button })

beforeEach(() => {
  calls = []
  moved = { dx: 0, dy: 0 }
  zoom = 1
  zoomedAt = []
  gestures = createGestures({
    paint: (x, y) => calls.push(`paint ${x},${y}`),
    finish: () => calls.push('finish'),
    discard: () => calls.push('discard'),
    move: (dx, dy) => {
      moved.dx += dx
      moved.dy += dy
    },
    zoom: (factor, x, y) => {
      zoom *= factor
      zoomedAt = [x, y]
    },
  })
})

describe('one finger', () => {
  it('paints from touch to release', () => {
    gestures.down(pointer(1, 10, 10))
    gestures.move(pointer(1, 20, 10))
    gestures.up(1)

    expect(calls).toEqual(['paint 10,10', 'paint 20,10', 'finish'])
    expect(moved).toEqual({ dx: 0, dy: 0 })
  })
})

describe('a second finger', () => {
  it('discards a stroke that has only just begun', () => {
    gestures.down(pointer(1, 0, 0, 1000))
    gestures.down(pointer(2, 100, 0, 1200))

    expect(calls).toEqual(['paint 0,0', 'discard'])
  })

  it('keeps a stroke that has been going on, and ends it', () => {
    gestures.down(pointer(1, 0, 0, 1000))
    gestures.down(pointer(2, 100, 0, 1300))
    gestures.move(pointer(1, 5, 0, 1310))

    expect(calls).toEqual(['paint 0,0', 'finish'])
  })
})

describe('two fingers', () => {
  beforeEach(() => {
    gestures.down(pointer(1, 0, 0))
    gestures.down(pointer(2, 100, 0))
    calls = []
  })

  it('move the view by their middle', () => {
    gestures.move(pointer(1, 10, 0))
    gestures.move(pointer(2, 110, 0))

    expect(moved).toEqual({ dx: 10, dy: 0 })
    expect(zoom).toBeCloseTo(1)
    expect(calls).toEqual([])
  })

  it('zoom by their distance: apart is closer', () => {
    gestures.move(pointer(1, -50, 0))
    gestures.move(pointer(2, 150, 0))

    expect(zoom).toBeCloseTo(0.5)
    expect(moved.dx).toBeCloseTo(0)
    expect(zoomedAt).toEqual([50, 0])
  })

  it('leave no painting finger behind when one lifts', () => {
    gestures.up(2)
    gestures.move(pointer(1, 30, 30))
    gestures.up(1)
    expect(calls).toEqual([])
    expect(moved).toEqual({ dx: 0, dy: 0 })

    gestures.down(pointer(3, 5, 5))
    expect(calls).toEqual(['paint 5,5'])
  })

  it('stay in charge while a palm comes and goes', () => {
    gestures.down(pointer(3, 500, 500))
    gestures.move(pointer(3, 600, 600))
    gestures.move(pointer(1, 10, 0))
    gestures.up(3)
    gestures.move(pointer(2, 110, 0))

    expect(moved).toEqual({ dx: 10, dy: 0 })
    expect(calls).toEqual([])
  })
})

describe('the mouse', () => {
  it('moves the view with the right button', () => {
    gestures.down(pointer(1, 0, 0, 0, 2))
    gestures.move(pointer(1, 7, 3))
    gestures.up(1)

    expect(moved).toEqual({ dx: 7, dy: 3 })
    expect(calls).toEqual([])
  })

  it('does nothing with the middle button', () => {
    gestures.down(pointer(1, 0, 0, 0, 1))
    gestures.move(pointer(1, 7, 3))

    expect(moved).toEqual({ dx: 0, dy: 0 })
    expect(calls).toEqual([])
  })
})

describe('the wheel', () => {
  const wheel = (deltaX: number, deltaY: number, held = {}) =>
    gestures.wheel({
      deltaX,
      deltaY,
      ctrlKey: false,
      metaKey: false,
      clientX: 3,
      clientY: 4,
      ...held,
    })

  it('moves the view like a page: two fingers on a trackpad', () => {
    wheel(5, 20)

    expect(moved).toEqual({ dx: -5, dy: -20 })
    expect(zoom).toBe(1)
  })

  it('zooms with Ctrl or ⌘, which a trackpad’s pinch reports as well', () => {
    wheel(0, -10, { ctrlKey: true })
    expect(zoom).toBeLessThan(1)
    expect(zoomedAt).toEqual([3, 4])

    wheel(0, 10, { metaKey: true })
    expect(zoom).toBeCloseTo(1)
    expect(moved).toEqual({ dx: 0, dy: 0 })
  })

  it('takes a mouse’s coarse notch in a small step', () => {
    wheel(0, 120, { ctrlKey: true })

    expect(zoom).toBeLessThan(1.5)
  })
})

describe('reset', () => {
  it('keeps the stroke and lets the next finger paint', () => {
    gestures.down(pointer(1, 0, 0))
    gestures.reset()
    gestures.move(pointer(1, 9, 9))
    gestures.down(pointer(2, 5, 5))

    expect(calls).toEqual(['paint 0,0', 'finish', 'paint 5,5'])
  })

  it('forgets two fingers that never lifted', () => {
    gestures.down(pointer(1, 0, 0))
    gestures.down(pointer(2, 100, 0))
    calls = []
    gestures.reset()
    gestures.down(pointer(3, 5, 5))

    expect(calls).toEqual(['paint 5,5'])
  })
})
