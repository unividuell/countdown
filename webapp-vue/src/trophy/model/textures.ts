/**
 * The trophy's surfaces, drawn in the browser: casting pores, stains, scratches, the engraved words.
 * Ported from `assets/trophy/viewer/main.js` at half its resolution, for phones.
 */
import {
  CanvasTexture,
  Color,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type ColorSpace,
  type Texture,
} from 'three'
import { BEVEL, H, RI, RO, seeded } from './geometry'
import { LETTERING } from './lettering'

/** Once around the ring, in px. */
const WIDTH = 2048
/** The viewer drew 4096 px: its line widths and blur radii are given for that. */
const SCALE = WIDTH / 4096

/** Width of the engraved words. */
const LETTERING_WIDTH = 130

const BRONZE = new Color('#a57259')
/** Newly cut metal, before it tarnishes. */
export const FRESH = '#f0b685'

/** Maps for one surface; which ones differs. */
export type Maps = Record<'map' | 'normalMap', Texture>
export type FaceMaps = Maps & { roughnessMap: Texture }

type Pen = CanvasRenderingContext2D

function penOn(width: number, height: number): Pen {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true })!
}

function textureOf(pen: Pen, colorSpace: ColorSpace): Texture {
  const texture = new CanvasTexture(pen.canvas)
  texture.wrapS = RepeatWrapping
  texture.anisotropy = 16
  texture.colorSpace = colorSpace
  return texture
}

/** Separable box blur. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const run = (from: Float32Array, n: number, lines: number, step: number, jump: number) => {
    const out = new Float32Array(from.length)
    for (let line = 0; line < lines; line++) {
      const o = line * jump
      const at = (i: number): number => from[o + Math.min(n - 1, Math.max(0, i)) * step]!
      let sum = 0
      for (let i = -r; i <= r; i++) sum += at(i)
      for (let i = 0; i < n; i++) {
        out[o + i * step] = sum / (2 * r + 1)
        sum += at(i + r + 1) - at(i - r)
      }
    }
    return out
  }
  return run(run(src, w, h, 1, w), h, w, w, 1)
}

/** Height field (0..1, 1 = deepest) to normal map; [depth] in px, u wraps around the ring. */
function normalsOf(height: Float32Array, w: number, h: number, depth: number): Pen {
  const data = new ImageData(w, h)
  for (let y = 0; y < h; y++) {
    const row = y * w
    const above = Math.max(0, y - 1) * w
    const below = Math.min(h - 1, y + 1) * w
    for (let i = 0; i < w; i++) {
      const dx = ((height[row + ((i + 1) % w)]! - height[row + ((i + w - 1) % w)]!) / 2) * depth
      const dy = ((height[below + i]! - height[above + i]!) / 2) * depth
      const l = Math.hypot(dx, dy, 1)
      const o = (row + i) * 4
      data.data[o] = (dx / l + 1) * 127.5
      data.data[o + 1] = (-dy / l + 1) * 127.5
      data.data[o + 2] = (1 / l + 1) * 127.5
      data.data[o + 3] = 255
    }
  }
  const pen = penOn(w, h)
  pen.putImageData(data, 0, 0)
  return pen
}

function alphaOf(pen: Pen): Float32Array {
  const { width, height } = pen.canvas
  const rgba = pen.getImageData(0, 0, width, height).data
  const out = new Float32Array(rgba.length / 4)
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4 + 3]! / 255
  return out
}

/** A soft ellipse, drawn across the seam where it reaches over. */
function blob(
  pen: Pen,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: string,
  a: number,
  hard = 0,
): void {
  const { width } = pen.canvas
  for (const o of [-width, 0, width]) {
    if (cx + o + rx < 0 || cx + o - rx > width) continue
    pen.save()
    pen.translate(cx + o, cy)
    pen.scale(rx, ry)
    const g = pen.createRadialGradient(0, 0, hard, 0, 0, 1)
    g.addColorStop(0, `rgba(${rgb},${a})`)
    g.addColorStop(1, `rgba(${rgb},0)`)
    pen.fillStyle = g
    pen.fillRect(-1, -1, 2, 2)
    pen.restore()
  }
}

/** Casting pores (clustered), dark stains and a few fine scratches. */
function boreMarks(w: number, h: number, px: number): { pit: Float32Array; stain: Float32Array } {
  const r = seeded(62)
  const pit = penOn(w, h)
  const stain = penOn(w, h)

  for (let i = 0; i < 90; i++) {
    const x = r() * w
    const y = r() * h
    blob(stain, x, y, (2 + 9 * r()) * px, (1.5 + 5 * r()) * px, '0,0,0', 0.03 + 0.04 * r())
  }
  for (let i = 0; i < 22; i++) {
    const k = (0.4 + 0.7 * r()) * px
    blob(stain, r() * w, r() * h, k, k * (0.6 + 0.6 * r()), '0,0,0', 0.12 + 0.16 * r(), 0.3)
  }

  const hubs = Array.from({ length: 9 }, () => [r() * w, r() * h] as const)
  for (let i = 0; i < 1500; i++) {
    const hub = i % 3 ? hubs[i % 9]! : null
    const k = (0.06 + 0.12 * r() ** 3) * px
    const x = hub ? hub[0] + (r() + r() - 1) * 16 * px : r() * w
    const y = hub ? hub[1] + (r() + r() - 1) * 14 * px : r() * h
    blob(pit, x, y, k, k, '0,0,0', 0.9, 0.3)
    blob(stain, x, y, k * 1.3, k * 1.3, '0,0,0', 0.5, 0.3)
  }

  pit.lineCap = 'round'
  for (let i = 0; i < 40; i++) {
    const x = r() * w
    const y = r() * h
    const a = r() * 6.3
    const l = (1 + 6 * r()) * px
    pit.strokeStyle = `rgba(0,0,0,${0.15 + 0.3 * r()})`
    pit.lineWidth = (1 + 1.5 * r()) * SCALE
    pit.beginPath()
    pit.moveTo(x, y)
    pit.lineTo(x + l * Math.cos(a), y + l * Math.sin(a))
    pit.stroke()
  }

  return { pit: alphaOf(pit), stain: alphaOf(stain) }
}

/** The bore with the words freshly engraved. */
export function boreMaps(): Maps {
  const strip = Math.PI * 2 * RI
  const w = WIDTH
  const h = Math.round((w * H) / strip)
  const px = w / strip
  const marks = boreMarks(w, h, px)

  const words = penOn(w, h)
  words.translate(w / 2, h / 2)
  words.scale(LETTERING_WIDTH * px, LETTERING_WIDTH * px)
  words.fill(new Path2D(LETTERING))
  const radius = Math.round(3 * SCALE)
  const cut = blur(blur(alphaOf(words), w, h, radius), w, h, radius)

  const old = BRONZE.clone().convertLinearToSRGB().toArray()
  const fresh = new Color(FRESH).convertLinearToSRGB().toArray()
  const image = new ImageData(w, h)
  const height = new Float32Array(w * h)
  for (let p = 0; p < height.length; p++) {
    // Cutting removes stains and shallow pores along with the old surface.
    const g = cut[p]!
    const dirt = 1 - marks.stain[p]! * (1 - g)
    height[p] = g + 0.45 * marks.pit[p]! * (1 - g)
    for (let c = 0; c < 3; c++) {
      image.data[p * 4 + c] = 255 * dirt * (old[c]! + (fresh[c]! - old[c]!) * g)
    }
    image.data[p * 4 + 3] = 255
  }

  const colour = penOn(w, h)
  colour.putImageData(image, 0, 0)
  return {
    map: textureOf(colour, SRGBColorSpace),
    normalMap: textureOf(normalsOf(height, w, h, 0.5 * px), NoColorSpace),
  }
}

/**
 * A face, unrolled: u = angle, v = bore to rim. Scratches are laid out in flat millimetres, then
 * unrolled. [bevel]: the rough side, with coarse radial tool marks.
 */
export function faceMaps(seed: number, bevel: boolean): FaceMaps {
  const w = WIDTH
  const h = WIDTH / 8
  const ring = RO - RI
  const r = seeded(seed)
  const tint = penOn(w, h)
  const cut = penOn(w, h)
  const mmU = w / (Math.PI * (RI + RO))
  const mmV = h / ring

  // Faint, even clouding.
  tint.fillStyle = '#a67b52'
  tint.fillRect(0, 0, w, h)
  for (let i = 0; i < 700; i++) {
    const k = 0.8 + 4 * r() ** 2
    const x = r() * w
    const y = r() * h
    const rgb = i % 2 ? '70,48,38' : '205,170,130'
    blob(tint, x, y, k * (1 + r()) * mmU, k * mmV, rgb, 0.03 + 0.06 * r())
  }

  const line = (pen: Pen, style: string, width: number, from: Flat, to: Flat): void => {
    pen.strokeStyle = style
    pen.lineWidth = width * SCALE
    pen.beginPath()
    pen.moveTo(...from)
    pen.lineTo(...to)
    pen.stroke()
  }

  const scratch = (
    [x, z]: Flat,
    a: number,
    length: number,
    bend: number,
    width: number,
    deep: number,
    tone = '238,196,150',
  ): void => {
    cut.lineCap = tint.lineCap = 'round'
    let last: Flat | null = null
    for (let k = 0; k <= 24; k++) {
      const q = k / 24
      const d = (q - 0.5) * length
      const o = bend * (q - 0.5) ** 2
      const X = x + d * Math.cos(a) - o * Math.sin(a)
      const Z = z + d * Math.sin(a) + o * Math.cos(a)
      const R = Math.hypot(X, Z)
      const next: Flat = [(Math.atan2(X, -Z) / (2 * Math.PI) + 0.5) * w, (1 - (R - RI) / ring) * h]

      if (last && Math.abs(next[0] - last[0]) < w / 2 && R > RI && R < RO) {
        // Scratches thin out at both ends.
        const fade = Math.sin(Math.PI * Math.min(1, q + 0.04))
        const thick = width > 3 ? Math.max(1, width * fade) : width
        line(cut, `rgba(0,0,0,${deep * fade})`, thick, last, next)
        line(tint, `rgba(${tone},${0.8 * deep * fade})`, thick, last, next)
      }
      last = next
    }
  }

  const spot = (): Flat => {
    const a = r() * 6.3
    const R = RI + ring * r()
    return [R * Math.sin(a), -R * Math.cos(a)]
  }
  for (let i = 0; i < 230; i++) {
    scratch(spot(), r() * 6.3, 1 + 5 * r(), 2 * r() - 1, 1 + 0.6 * r(), 0.12 + 0.25 * r())
  }
  for (let i = 0; i < 45; i++) {
    const a = spot()
    scratch(a, 0.9 + 0.9 * (r() - 0.5), 2 + 7 * r(), 2 * r() - 1, 1.2 + r(), 0.4 + 0.35 * r())
  }
  // Short parallel strokes.
  for (let i = 0; i < 5; i++) {
    const [x, z] = spot()
    const a = r() * 6.3
    for (let k = 0; k < 5; k++) {
      const at: Flat = [x - k * 0.9 * Math.sin(a), z + k * 0.9 * Math.cos(a)]
      scratch(at, a + 0.1 * r(), 1.5 + 2 * r(), 0, 2 + r(), 0.6)
    }
  }
  // Gouges: short, deep, dark at the bottom.
  for (let i = 0; i < 16; i++) {
    const at = spot()
    const a = r() * 6.3
    const l = 2 + 3.5 * r()
    const b = r() - 0.5
    scratch(at, a, l, b, 11, 0.45)
    scratch(at, a, l * 0.9, b, 5.5, 0.9, '58,36,24')
  }

  if (bevel) {
    const V = (BEVEL / ring) * h
    tint.fillStyle = 'rgba(196,148,104,.35)'
    tint.fillRect(0, 0, w, V)
    cut.lineCap = tint.lineCap = 'butt'
    for (let i = 0; i < 1500; i++) {
      const from: Flat = [r() * w, 0]
      const k = 0.15 + 0.5 * r()
      const d = 6 * SCALE * (r() - 0.5)
      const to: Flat = [from[0] + d, V * (0.75 + 0.25 * r())]
      const tone = r() < 0.5 ? `rgba(70,45,32,${0.4 * k})` : `rgba(240,200,155,${0.5 * k})`
      line(cut, `rgba(0,0,0,${k})`, 1 + 2 * r(), from, to)
      line(tint, tone, 1 + 2 * r(), from, to)
    }
  }

  // Green = roughness: tarnish and scratches scatter, worn metal shines.
  const deep = alphaOf(cut)
  const shade = tint.getImageData(0, 0, w, h).data
  const rough = new ImageData(w, h)
  for (let p = 0; p < deep.length; p++) {
    const dark = Math.max(0, 1 - shade[p * 4]! / 185)
    rough.data[p * 4 + 1] = 255 * Math.min(1, 0.36 + 0.2 * dark + 0.25 * deep[p]!)
    rough.data[p * 4 + 2] = 255
    rough.data[p * 4 + 3] = 255
  }
  const roughness = penOn(w, h)
  roughness.putImageData(rough, 0, 0)

  return {
    map: textureOf(tint, SRGBColorSpace),
    normalMap: textureOf(normalsOf(deep, w, h, 3 * SCALE), NoColorSpace),
    roughnessMap: textureOf(roughness, NoColorSpace),
  }
}

type Flat = [number, number]
