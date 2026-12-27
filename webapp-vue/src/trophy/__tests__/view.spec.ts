import { describe, expect, it } from 'vitest'
import { FOV, moved, onFace, pose, startView, zoomed } from '@/trophy/view'

const down = { x: 0, y: -1, z: 0 }

/** Half of what the camera sees at the orbit's centre, in mm. */
const halfHeight = (distance: number) => distance * Math.tan((FOV * Math.PI) / 360)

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
    const share = 17.5 / (halfHeight(startView(0.5).distance) * 0.5)

    expect(share).toBeGreaterThan(0.85)
    expect(share).toBeLessThan(1)
  })

  it('still shows the whole height on a wide screen', () => {
    // The field reaches further towards the bore, at its sides, than towards the rim.
    expect(halfHeight(startView(2).distance)).toBeGreaterThan(14.75)
  })

  it('looks straight down, outward is up', () => {
    const { position, target, up } = pose(startView(0.5))

    expect(target.z).toBeCloseTo(-41.9)
    expect(position.x).toBeCloseTo(target.x)
    expect(position.z).toBeCloseTo(target.z)
    expect(position.y).toBeGreaterThan(target.y)
    expect(up.z).toBeCloseTo(-1)
  })
})

describe('moved', () => {
  it('stays between straight down and the plane of the face', () => {
    const start = startView(0.5)

    expect(moved(start, 0, 1e5).tilt).toBe(0)
    for (const factor of [0.01, 1, 1.5, 100]) {
      const { position } = pose(moved(zoomed(start, factor, null), 0, -1e5))
      expect(position.y).toBeGreaterThan(18.05)
    }
  })

  it('turns sideways', () => {
    const start = startView(0.5)

    expect(moved(start, 50, 0).yaw).not.toBe(start.yaw)
  })
})

describe('zoomed', () => {
  const start = startView(0.5)

  it('stops close by and far out', () => {
    expect(zoomed(start, 0.001, null).distance).toBeCloseTo(start.distance * 0.35)
    expect(zoomed(start, 1000, null).distance).toBeCloseTo(start.distance * 5)
  })

  it('goes to the point under the fingers', () => {
    const view = zoomed(start, 0.5, [1600, -400])

    expect(view.target[0]).toBeCloseTo(800)
    expect(view.target[1]).toBeCloseTo(-200)
  })

  it('is back at the middle of the field when zoomed out again', () => {
    const view = zoomed(zoomed(start, 0.5, [1600, -400]), 2, [-900, 300])

    expect(view.target[0]).toBeCloseTo(0)
    expect(view.target[1]).toBeCloseTo(0)
  })

  it('glides to the ring’s axis far out, so the whole trophy fits', () => {
    expect(pose(zoomed(start, 1000, null)).target).toEqual({ x: 0, y: 0, z: expect.closeTo(0) })
  })
})
