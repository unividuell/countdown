import { describe, expect, it } from 'vitest'
import { analyse } from '@/trophy/analysis'
import { inField } from '@/trophy/field'

/** Points in mm, stored in 1/100 mm. */
const stroke = (...points: [number, number][]): number[] => points.flat().map((v) => v * 100)

function circle(radius: number, cx = 0, cy = 0): number[] {
  const points = Array.from({ length: 37 }, (_, i): [number, number] => {
    const a = (i / 36) * 2 * Math.PI
    return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)]
  })
  return stroke(...points).map(Math.round)
}

const lengthOf = ([x1, y1, x2, y2]: number[]) => Math.hypot(x2! - x1!, y2! - y1!) / 100

describe('analyse — narrow spots', () => {
  it('marks a thin wall between two strokes', () => {
    const { narrow } = analyse([stroke([-1.6, -3], [-1.6, 3]), stroke([1.6, -3], [1.6, 3])])

    expect(narrow.length).toBeGreaterThan(0)
    expect(Math.max(...narrow.map(([x]) => Math.abs(x)))).toBeLessThan(50)
  })

  it('marks it at any angle', () => {
    const tilted = (x: number, y: number): [number, number] => [
      0.8 * x - 0.6 * y,
      0.6 * x + 0.8 * y,
    ]

    const { narrow } = analyse([
      stroke(tilted(-1.6, -3), tilted(-1.6, 3)),
      stroke(tilted(1.6, -3), tilted(1.6, 3)),
    ])

    expect(narrow.length).toBeGreaterThan(0)
  })

  it('leaves a wall of 1.1 mm alone, at any angle', () => {
    for (const angle of [0, 0.3, 0.8, 1.2]) {
      const turned = (x: number, y: number): [number, number] => [
        Math.cos(angle) * x - Math.sin(angle) * y,
        Math.sin(angle) * x + Math.cos(angle) * y,
      ]
      const { narrow } = analyse([
        stroke(turned(-1.8, -3), turned(-1.8, 3)),
        stroke(turned(1.8, -3), turned(1.8, 3)),
      ])

      expect(narrow, `turned by ${angle}`).toEqual([])
    }
  })

  it('leaves a wall of 1.5 mm alone', () => {
    const { narrow } = analyse([stroke([-2, -3], [-2, 3]), stroke([2, -3], [2, 3])])

    expect(narrow).toEqual([])
  })

  it('marks a long thin tongue that is held at one end only', () => {
    const { narrow } = analyse([stroke([-1.6, 3], [-1.6, -3], [1.6, -3], [1.6, 3])])

    expect(narrow.length).toBeGreaterThan(0)
  })

  it.each([
    ['v', stroke([-2, 3], [0, -3], [2, 3])],
    ['z', stroke([-2.5, 3], [2.5, 3], [-2.5, -3], [2.5, -3])],
    ['L', stroke([-2, 3], [-2, -3], [2, -3])],
  ])('does not warn about the sharp corners of a %s', (_, shape) => {
    expect(analyse([shape]).narrow).toEqual([])
  })
})

describe('analyse — webs', () => {
  it('holds an island with two webs across the stroke, on different sides', () => {
    const { webs } = analyse([circle(3)])

    expect(webs).toHaveLength(2)
    webs.forEach((web) => expect(lengthOf(web)).toBeGreaterThan(2.5))

    const [a, b] = webs.map(([x1, y1, x2, y2]) => Math.atan2(y2! - y1!, x2! - x1!)) as [
      number,
      number,
    ]
    expect(Math.cos(a - b)).toBeLessThan(-0.5)
  })

  it('lets a tiny island fall out', () => {
    expect(analyse([circle(1.6)])).toEqual({ webs: [], narrow: [] })
  })

  it('leads the webs of an „8“ outside, not into the other island', () => {
    const { webs } = analyse([circle(3, -3), circle(3, 3)])

    expect(webs).toHaveLength(4)
    for (const [, , x2, y2] of webs as [number, number, number, number][]) {
      const nearest = Math.min(Math.hypot(x2 + 300, y2), Math.hypot(x2 - 300, y2))
      expect(nearest).toBeGreaterThan(400)
    }
  })

  it('keeps every web within what the server accepts, also at the edge of the field', () => {
    for (let i = 0; i < 60; i++) {
      // Loops pushed against the bore, the rim and the sides, some of them slanted.
      const angle = (i / 60) * 2 * Math.PI
      const loop = Array.from({ length: 41 }, (_, k): [number, number] => {
        const a = (k / 40) * 2 * Math.PI
        return [3.2 * Math.cos(a), (2.6 + (i % 5) * 0.2) * Math.sin(a + (i % 3) * 0.2)]
      })
      let shift = 0
      const at = (d: number) =>
        stroke(
          ...loop.map(([x, y]): [number, number] => [
            x + d * Math.cos(angle),
            y + d * Math.sin(angle),
          ]),
        ).map(Math.round)
      const fits = (s: number[]) => s.every((x, k) => k % 2 === 1 || inField(x, s[k + 1]!))
      while (fits(at(shift + 0.05))) shift += 0.05

      for (const [x1, y1, x2, y2] of analyse([at(shift)]).webs) {
        for (const [x, y] of [
          [x1!, y1!],
          [x2!, y2!],
        ] as const) {
          const r = Math.hypot(x, y + 4190)
          expect(4190 * Math.abs(x)).toBeLessThanOrEqual(1750 * (y + 4190 + 130))
          expect(r).toBeGreaterThanOrEqual(3200)
          expect(r).toBeLessThanOrEqual(5200)
        }
      }
    }
  })

  it('holds a ring within a ring', () => {
    expect(analyse([circle(7.5), circle(2.6)]).webs).toHaveLength(4)
  })
})

describe('analyse', () => {
  it('finds nothing in nothing', () => {
    expect(analyse([])).toEqual({ webs: [], narrow: [] })
  })

  it('gives whole units', () => {
    const { webs, narrow } = analyse([circle(3, 0.33, 0.21), circle(3, 6.3, 0.2)])

    expect([...webs.flat(), ...narrow.flat()].every(Number.isInteger)).toBe(true)
  })

  it('takes a full tag in its stride', () => {
    const strokes = Array.from({ length: 200 }, (_, i) =>
      Array.from({ length: 20 }, (_, j) => [
        ((i * 37) % 30) * 100 - 1500 + j * 5,
        ((i * 53) % 12) * 100 - 600 + j * 8,
      ]).flat(),
    )
    const start = performance.now()
    analyse(strokes)

    expect(performance.now() - start).toBeLessThan(1000)
  })
})
