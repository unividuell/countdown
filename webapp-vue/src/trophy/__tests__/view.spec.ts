import { describe, expect, it } from 'vitest'
import { cameraAt, FOV, moved, onFace, startView, zoomed, type View } from '@/trophy/view'

const down = { x: 0, y: -1, z: 0 }

/** Half of what the camera sees at the orbit's centre, in mm. */
const halfHeight = (distance: number) => distance * Math.tan((FOV * Math.PI) / 360)

/** What lies on the field that many px right of and below the middle of a screen 800 px high. */
const under = ({ target, distance }: View, x: number, y: number) => {
  const unit = (100 * halfHeight(distance)) / 400
  return [target[0] + x * unit, target[1] - y * unit]
}

describe('onFace', () => {
  it('turns a ray into field units', () => {
    expect(onFace({ x: 0, y: 100, z: -41.9 }, down)).toEqual([0, 0])

    const [x, y] = onFace({ x: 10, y: 100, z: -50 }, down)!
    expect(x).toBeCloseTo(1000)
    expect(y).toBeCloseTo(810)
  })

  it('is null for a ray that never meets the face', () => {
    expect(onFace({ x: 0, y: 100, z: 0 }, { x: 1, y: 0, z: 0 })).toBeNull()
    expect(onFace({ x: 0, y: 100, z: 0 }, { x: 0, y: 1, z: 0 })).toBeNull()
  })
})

describe('startView', () => {
  it('fills the width with the field', () => {
    // Its corners at the rim are the widest.
    const share = 19.85 / (halfHeight(startView(0.5).distance) * 0.5)

    expect(share).toBeGreaterThan(0.85)
    expect(share).toBeLessThan(1)
  })

  it('still shows the whole height on a wide screen', () => {
    expect(halfHeight(startView(2).distance)).toBeGreaterThan(12.1)
  })

  it('has the camera straight above the middle of the field', () => {
    const view = startView(0.5)

    expect(cameraAt(view)).toEqual({ x: 0, y: 18.05 + view.distance, z: -41.9 })
  })
})

describe('moved', () => {
  it('takes along what lies under the fingers, however close', () => {
    for (const factor of [0.4, 1, 1.5]) {
      const before = zoomed(startView(0.5), factor, null)
      const [x, y] = under(before, 20, 40)

      const [movedX, movedY] = under(moved(before, 30, -25, 800), 50, 15)

      expect(movedX).toBeCloseTo(x!)
      expect(movedY).toBeCloseTo(y!)
    }
  })

  it('stops over the edge of the trophy', () => {
    const { target } = moved(startView(0.5), -1e5, 0, 800)

    expect(Math.hypot(target[0], target[1] + 4190)).toBeCloseTo(5300)
  })
})

describe('zoomed', () => {
  const start = startView(0.5)

  it('stops close by and far out', () => {
    expect(zoomed(start, 0.001, null).distance).toBeCloseTo(start.distance * 0.35)
    expect(zoomed(start, 1000, null).distance).toBeCloseTo(start.distance * 5)
  })

  it('keeps the point under the fingers where it is, closer and further', () => {
    for (const factor of [0.5, 1.4]) {
      const [x, y] = under(start, 60, -30)
      const [zoomedX, zoomedY] = under(zoomed(start, factor, [x!, y!]), 60, -30)

      expect(zoomedX).toBeCloseTo(x!)
      expect(zoomedY).toBeCloseTo(y!)
    }
  })
})
