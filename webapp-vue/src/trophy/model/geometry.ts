/**
 * The trophy's shape: a bronze worm wheel, turned on a lathe, one side cut off roughly. Ported from
 * `assets/trophy/viewer/main.js`, where its measures come from. Millimetres; the ring's axis is y.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three'

/** Radii of bore and rim, height, and the rounding of both edges. */
export const RI = 31.45
export const RO = 53
export const H = 36.1
const CI = 0.8
const CO = 1.5
const hh = H / 2

/** The rough side's bevel. */
export const BEVEL = 4.5

export const TEETH = 28
const SLANT = 0.52
const GAP = 5.3
const MID = -1.1
const LEN = 16.4
const DEPTH = 4
const pitch = (2 * Math.PI) / TEETH

/** mulberry32: the same scrapyard marks on every load. */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let v = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}

/** A point of a cross-section: radius (or one that depends on the angle), y, and its normal. */
type Section = readonly [
  radius: number | ((t: number) => number),
  y: number,
  normalR: number,
  normalY: number,
]

const arc = (cr: number, cy: number, c: number, from: number): Section[] =>
  Array.from({ length: 13 }, (_, i) => {
    const a = from - (Math.PI / 2) * (i / 12)
    return [cr + c * Math.cos(a), cy + c * Math.sin(a), Math.cos(a), Math.sin(a)]
  })

const bevelLength = Math.hypot(1.5, BEVEL)
const bevelNormal = [1.5 / bevelLength, -BEVEL / bevelLength] as const

// Cross-sections run clockwise from the inner wall.
const WALL: Section[] = [
  [RI, CI - hh, -1, 0],
  [RI, hh - CI, -1, 0],
]
const TOP: Section[] = [
  ...arc(RI + CI, hh - CI, CI, Math.PI),
  ...arc(RO - CO, hh - CO, CO, Math.PI / 2),
]
/** A wide, flat bevel whose rim is notched by the gaps between the teeth. */
const BOTTOM: Section[] = [
  [(t) => RO - gap(t, CO - hh), CO - hh, ...bevelNormal],
  [RO - BEVEL, -hh, ...bevelNormal],
  [RO - BEVEL, -hh, 0, -1],
  ...arc(RI + CI, CI - hh, CI, -Math.PI / 2),
]

// Worm-wheel gaps: pointed leaves, almost touching in the middle, from the bevel to just short of the
// rounded rim. No two are worn alike.
const random = seeded(28)
const wear = Array.from({ length: TEETH }, () => ({
  depth: 0.9 + 0.14 * random(),
  ridge: 0.45 + 0.55 * random(),
  at: 0.4 + 1.1 * random(),
  dirt: random(),
}))
type Wear = (typeof wear)[number]
const toothAt = (q: number): Wear => wear[((Math.round(q) % TEETH) + TEETH) % TEETH]!

// The worm ran in the middle: there the gaps are ground wider and its contact line stands as a ridge.
const leaf = (y: number): number => Math.max(0, 1 - ((y - MID) / LEN) ** 2)
const contact = (y: number): number => 1 / (1 + (y / 7.5) ** 6)
const ridge = (s: number, y: number, w: Wear): number =>
  w.ridge * contact(y) * Math.exp(-(((s - w.at - 0.05 * y) / 0.32) ** 2))

/** How deep the wheel is cut at the angle [t] and the height [y]. */
function gap(t: number, y: number): number {
  const q = (t + (SLANT * y) / RO) / pitch
  const s = (q - Math.round(q)) * pitch * RO
  const w = toothAt(q)
  const l = leaf(y)

  // Tooth tips are rubbed down in the middle, and the worn flank sits deeper.
  const worn = 0.2 / (1 + (y / 6) ** 8)
  const open = l > 0 ? Math.max(0, 1 - (s / (GAP * l)) ** 2) ** 0.7 * l ** 0.8 : 0
  const step = s > w.at ? 0.4 * contact(y) * Math.min(1, (s - w.at) / 0.6) : 0
  return worn * (1 - Math.min(1, open * 3)) + open * (DEPTH * w.depth + step - 0.7 * ridge(s, y, w))
}

function geometryOf(attributes: Record<string, [values: number[], size: number]>): BufferGeometry {
  const geometry = new BufferGeometry()
  for (const [name, [values, size]] of Object.entries(attributes)) {
    geometry.setAttribute(name, new Float32BufferAttribute(values, size))
  }
  return geometry
}

/** The toothed outside: group 0 is the land between the gaps, group 1 their floors. */
export function teeth(): BufferGeometry {
  const PER_TOOTH = 60
  const columns = TEETH * PER_TOOTH
  const rows = 140
  const e = 0.05
  const half = (pitch * RO) / 2
  const position: number[] = []
  const normal: number[] = []
  const color: number[] = []
  const uv: number[] = []
  const land: number[] = []
  const floor: number[] = []

  for (let i = 0; i <= columns; i++) {
    for (let j = 0; j <= rows; j++) {
      // Columns follow the slant and hug each gap's outline, otherwise its edge turns into a staircase.
      const y = CO - hh + ((H - 2 * CO) * j) / rows
      const w = GAP * leaf(y)
      const u = i / PER_TOOTH
      const q = (u - Math.floor(u) - 0.5) * 2
      const a0 = Math.abs(q)
      const s0 = Math.sign(q) * (a0 < 0.7 ? (w * a0) / 0.7 : w + ((half - w) * (a0 - 0.7)) / 0.3)

      const t = (Math.floor(u) + s0 / (2 * half)) * pitch - (SLANT * y) / RO
      const g = gap(t, y)
      const r = RO - g
      const gt = (gap(t + e / RO, y) - gap(t - e / RO, y)) / (2 * e)
      const gy = (gap(t, y + e) - gap(t, y - e)) / (2 * e)
      const s = Math.sin(t)
      const c = -Math.cos(t)
      const l = Math.hypot(1, gt, gy)
      position.push(r * s, y, r * c)
      normal.push((s + gt * Math.cos(t)) / l, gy / l, (c + gt * Math.sin(t)) / l)

      const id = toothAt(u - 0.5)
      const inside = Math.min(1, g / 1.5)
      const run = contact(y)
      const k =
        1 -
        0.3 * inside * (1 - run) * (0.5 + 0.5 * id.dirt) +
        0.3 * inside * ridge(s0, y, id) +
        0.12 * (1 - inside) * run
      color.push(k, k * (1 - 0.03 * inside), k * (1 - 0.1 * inside))
      uv.push(t / (2 * Math.PI) + 0.5, y / H + 0.5)

      if (i < columns && j < rows) {
        const a = i * (rows + 1) + j
        const b = a + rows + 1
        ;(a0 < 0.69 ? floor : land).push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }

  const geometry = geometryOf({
    position: [position, 3],
    normal: [normal, 3],
    color: [color, 3],
    uv: [uv, 2],
  })
  geometry.addGroup(0, land.length, 0)
  geometry.addGroup(land.length, floor.length, 1)
  return geometry.setIndex(land.concat(floor))
}

/** Turns a cross-section around the axis. [v] gives the texture's second coordinate. */
function sweep(
  section: readonly Section[],
  v: (r: number, y: number) => number,
  steps: number,
): BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const index: number[] = []

  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2 - Math.PI
    const s = Math.sin(t)
    const c = -Math.cos(t)
    for (const [radius, y, nr, ny] of section) {
      const r = typeof radius === 'function' ? radius(t) : radius
      position.push(r * s, y, r * c)
      normal.push(nr * s, ny, nr * c)
      uv.push(i / steps, v(r, y))
    }
  }

  const m = section.length
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j
      const b = a + m
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  return geometryOf({ position: [position, 3], normal: [normal, 3], uv: [uv, 2] }).setIndex(index)
}

const upWall = (_: number, y: number): number => y / H + 0.5
const across = (r: number): number => (r - RI) / (RO - RI)

export const bore = (): BufferGeometry => sweep(WALL, upWall, 256)
export const upperFace = (): BufferGeometry => sweep(TOP, across, 256)
export const roughFace = (): BufferGeometry => sweep(BOTTOM, across, TEETH * 64)
