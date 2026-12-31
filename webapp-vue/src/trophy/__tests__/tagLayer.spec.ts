import { afterEach, expect, it, vi } from 'vitest'
import { createTagLayer } from '@/trophy/tagLayer'

afterEach(() => vi.restoreAllMocks())

it('paints a stroke as wide as it gets milled, not as the slot in the stencil', () => {
  const widths: number[] = []
  const pen = {
    lineWidth: 0,
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fill: vi.fn(),
    stroke: () => widths.push(pen.lineWidth),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never)

  createTagLayer().draw({ strokes: [[0, 0, 500, 0]], webs: [], narrow: [] })

  // The first is the dark rim, the widest there is of a stroke.
  expect(widths[0]).toBe(200)
})
