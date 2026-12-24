// The challenge cup, rendered frame by frame for the trophy chapter: window.trophy.render(shot, t).
// Geometry, textures, material and light are copied from assets/trophy/viewer/main.js (branch
// feature/wanderpokal-gravur-schablone-aa2052), variant B, bare engraving. New here: the winners'
// names on the top face, burnt in by an invisible laser, and the camera moves (shots.js).
//
//          +y (top face: the names)
//           │   ┌──── inner wall at -z: "HütteHütte", read from +z through the bore
//      ╭────┴────╮
//      │  ╭───╮  │   ring axis = y, millimetres, centre at the origin
//      │  ╰───╯  │
//      ╰─────────╯
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { SHOTS } from './shots.js'
import { NAMES } from './names.js'

const PATH = await (await fetch('lettering-path.txt')).text()

// Millimetres throughout. Ring axis = y; the lettering is read from inside, looking outwards.
const RI = 31.45, RO = 53, H = 36.1, CI = 0.8, CO = 1.5, STRIP = Math.PI * 2 * RI

// Cross-sections as [radius, y, normalR, normalY], running clockwise from the inner wall.
const hh = H / 2
const arc = (cr, cy, c, from) => Array.from({ length: 13 }, (_, i) => {
  const a = from - (Math.PI / 2) * (i / 12)
  return [cr + c * Math.cos(a), cy + c * Math.sin(a), Math.cos(a), Math.sin(a)]
})
const WALL = [[RI, CI - hh, -1, 0], [RI, hh - CI, -1, 0]]
const TOP = [...arc(RI + CI, hh - CI, CI, Math.PI), ...arc(RO - CO, hh - CO, CO, Math.PI / 2)]
const BEVEL = 4.5, bn = [1.5 / Math.hypot(1.5, BEVEL), -BEVEL / Math.hypot(1.5, BEVEL)]
const BOTTOM = [[(t) => RO - gap(t, CO - hh), CO - hh, ...bn], [RO - BEVEL, -hh, ...bn], [RO - BEVEL, -hh, 0, -1], ...arc(RI + CI, CI - hh, CI, -Math.PI / 2)]

const TEETH = 28, SLANT = 0.52, GAP = 5.3, MID = -1.1, LEN = 16.4, DEPTH = 4
const pitch = (2 * Math.PI) / TEETH
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let v = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v
  return ((v ^ (v >>> 14)) >>> 0) / 4294967296
}
const rt = seeded(28), wear = Array.from({ length: TEETH }, () => ({ depth: 0.9 + 0.14 * rt(), ridge: 0.45 + 0.55 * rt(), at: 0.4 + 1.1 * rt(), dirt: rt() }))
const toothAt = (q) => wear[((Math.round(q) % TEETH) + TEETH) % TEETH]
const leaf = (y) => Math.max(0, 1 - ((y - MID) / LEN) ** 2)
const gapWidth = (y) => GAP * leaf(y)
const contact = (y) => 1 / (1 + (y / 7.5) ** 6)
const ridge = (s, y, w) => w.ridge * contact(y) * Math.exp(-(((s - w.at - 0.05 * y) / 0.32) ** 2))
function gap(t, y) {
  const q = (t + (SLANT * y) / RO) / pitch, s = (q - Math.round(q)) * pitch * RO
  const w = toothAt(q), l = leaf(y), worn = 0.2 / (1 + (y / 6) ** 8)
  const open = l > 0 ? Math.max(0, 1 - (s / (GAP * l)) ** 2) ** 0.7 * l ** 0.8 : 0
  const step = s > w.at ? 0.4 * contact(y) * Math.min(1, (s - w.at) / 0.6) : 0
  return worn * (1 - Math.min(1, open * 3)) + open * (DEPTH * w.depth + step - 0.7 * ridge(s, y, w))
}
function teeth() {
  const N = TEETH * 60, M = 140, pos = [], nor = [], col = [], uv = [], land = [], floor = [], e = 0.05
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const y = CO - hh + ((H - 2 * CO) * j) / M, half = (pitch * RO) / 2
    const w = gapWidth(y)
    const u = i / 60, q = (u - Math.floor(u) - 0.5) * 2, a0 = Math.abs(q)
    const s0 = Math.sign(q) * (a0 < 0.7 ? (w * a0) / 0.7 : w + ((half - w) * (a0 - 0.7)) / 0.3)
    const t = (Math.floor(u) + s0 / (2 * half)) * pitch - (SLANT * y) / RO, g = gap(t, y), r = RO - g
    const gt = (gap(t + e / RO, y) - gap(t - e / RO, y)) / (2 * e), gy = (gap(t, y + e) - gap(t, y - e)) / (2 * e)
    const s = Math.sin(t), c = -Math.cos(t), l = Math.hypot(1, gt, gy)
    pos.push(r * s, y, r * c)
    nor.push((s + gt * Math.cos(t)) / l, gy / l, (c + gt * Math.sin(t)) / l)
    const id = toothAt(u - 0.5), inside = Math.min(1, g / 1.5), run = contact(y)
    const k = 1 - 0.3 * inside * (1 - run) * (0.5 + 0.5 * id.dirt) + 0.3 * inside * ridge(s0, y, id) + 0.12 * (1 - inside) * run
    col.push(k, k * (1 - 0.03 * inside), k * (1 - 0.1 * inside))
    uv.push(t / (2 * Math.PI) + 0.5, y / H + 0.5)
    if (i < N && j < M) { const a = i * (M + 1) + j, b = a + M + 1; (a0 < 0.69 ? floor : land).push(a, a + 1, b, b, a + 1, b + 1) }
  }
  const g = new THREE.BufferGeometry()
  for (const [n, v] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.addGroup(0, land.length, 0); g.addGroup(land.length, floor.length, 1)
  return g.setIndex(land.concat(floor))
}

function sweep(pts, v = (r, y) => y / H + 0.5, N = 256) {
  const pos = [], nor = [], uv = [], idx = [], m = pts.length
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2 - Math.PI, s = Math.sin(t), c = -Math.cos(t)
    for (const [rad, y, nr, ny] of pts) {
      const r = typeof rad === 'function' ? rad(t) : rad
      pos.push(r * s, y, r * c); nor.push(nr * s, ny, nr * c); uv.push(i / N, v(r, y))
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + m
    idx.push(a, b, a + 1, b, b + 1, a + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
function blur(src, w, h, r) {
  const run = (inp, n, lines, step, jump) => {
    const out = new Float32Array(inp.length)
    for (let l = 0; l < lines; l++) {
      let sum = 0; const o = l * jump, at = (i) => inp[o + Math.min(n - 1, Math.max(0, i)) * step]
      for (let i = -r; i <= r; i++) sum += at(i)
      for (let i = 0; i < n; i++) { out[o + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r) }
    }
    return out
  }
  return run(run(src, w, h, 1, w), h, w, w, 1)
}
function normalsInto(nd, hgt, w, h, depth, x0 = 0, x1 = w) {
  for (let y = 0; y < h; y++) for (let i = x0; i < x1; i++) {
    const row = y * w, dx = ((hgt[row + ((i + 1) % w)] - hgt[row + ((i + w - 1) % w)]) / 2) * depth
    const dy = ((hgt[Math.min(h - 1, y + 1) * w + i] - hgt[Math.max(0, y - 1) * w + i]) / 2) * depth
    const l = Math.hypot(dx, dy, 1), o = (row + i) * 4
    nd.data[o] = (dx / l + 1) * 127.5; nd.data[o + 1] = (-dy / l + 1) * 127.5; nd.data[o + 2] = (1 / l + 1) * 127.5; nd.data[o + 3] = 255
  }
  return nd
}
function normalsOf(hgt, w, h, depth) {
  const c = canvasOf(w, h); c.getContext('2d').putImageData(normalsInto(new ImageData(w, h), hgt, w, h, depth), 0, 0); return c
}
const alphaOf = (c) => {
  const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, out = new Float32Array(a.length / 4)
  for (let i = 0; i < out.length; i++) out[i] = a[i * 4 + 3] / 255
  return out
}
const tex = (cv, cs) => { const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16; t.colorSpace = cs; return t }
function blob(x, cx, cy, rx, ry, rgb, a, hard = 0) {
  for (const o of [-x.canvas.width, 0, x.canvas.width]) {
    if (cx + o + rx < 0 || cx + o - rx > x.canvas.width) continue
    x.save(); x.translate(cx + o, cy); x.scale(rx, ry)
    const g = x.createRadialGradient(0, 0, hard, 0, 0, 1)
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`)
    x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore()
  }
}

const base = new THREE.Color('#a57259')
const fresh = new THREE.Color('#f0b685')
const w = 4096, h = Math.round((w * H) / STRIP), px = w / STRIP
const wallMarks = (() => {
  const r = seeded(62), pit = canvasOf(w, h), stain = canvasOf(w, h), p = pit.getContext('2d'), s = stain.getContext('2d')
  for (let i = 0; i < 90; i++) blob(s, r() * w, r() * h, (2 + 9 * r()) * px, (1.5 + 5 * r()) * px, '0,0,0', 0.03 + 0.04 * r())
  for (let i = 0; i < 22; i++) { const k = (0.4 + 0.7 * r()) * px; blob(s, r() * w, r() * h, k, k * (0.6 + 0.6 * r()), '0,0,0', 0.12 + 0.16 * r(), 0.3) }
  const hubs = Array.from({ length: 9 }, () => [r() * w, r() * h])
  for (let i = 0; i < 1500; i++) {
    const hub = i % 3 ? hubs[i % 9] : null, k = (0.06 + 0.12 * r() ** 3) * px
    const x = hub ? hub[0] + (r() + r() - 1) * 16 * px : r() * w, y = hub ? hub[1] + (r() + r() - 1) * 14 * px : r() * h
    blob(p, x, y, k, k, '0,0,0', 0.9, 0.3); blob(s, x, y, k * 1.3, k * 1.3, '0,0,0', 0.5, 0.3)
  }
  p.lineCap = 'round'
  for (let i = 0; i < 40; i++) {
    const x = r() * w, y = r() * h, a = r() * 6.3, l = (1 + 6 * r()) * px
    p.strokeStyle = `rgba(0,0,0,${0.15 + 0.3 * r()})`; p.lineWidth = 1 + 1.5 * r()
    p.beginPath(); p.moveTo(x, y); p.lineTo(x + l * Math.cos(a), y + l * Math.sin(a)); p.stroke()
  }
  return { pit: alphaOf(pit), stain: alphaOf(stain) }
})()

// Variant B (130 mm), bare: freshly cut metal in the grooves.
function engraving(width) {
  const c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true })
  x.translate(w / 2, h / 2); x.scale(width * px, width * px); x.fill(new Path2D(PATH))
  const a = x.getImageData(0, 0, w, h).data, mask = new Float32Array(w * h)
  for (let i = 0; i < mask.length; i++) mask[i] = a[i * 4 + 3] / 255
  const soft = blur(blur(mask, w, h, 3), w, h, 3)
  const bc = canvasOf(w, h), bd = new ImageData(w, h)
  const srgb = base.clone().convertLinearToSRGB().toArray(), cut = fresh.clone().convertLinearToSRGB().toArray()
  const hgt = new Float32Array(w * h)
  for (let p = 0; p < hgt.length; p++) {
    const g = soft[p], dirt = 1 - wallMarks.stain[p] * (1 - g)
    hgt[p] = g + 0.45 * wallMarks.pit[p] * (1 - g)
    for (let c = 0; c < 3; c++) bd.data[p * 4 + c] = 255 * dirt * (srgb[c] + (cut[c] - srgb[c]) * g)
    bd.data[p * 4 + 3] = 255
  }
  bc.getContext('2d').putImageData(bd, 0, 0)
  return new THREE.MeshStandardMaterial({ map: tex(bc, THREE.SRGBColorSpace), normalMap: tex(normalsOf(hgt, w, h, 0.5 * px), THREE.NoColorSpace), metalness: 1, roughness: 0.42 })
}

const canvas = document.querySelector('canvas')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(1)
renderer.setSize(canvas.width, canvas.height, false)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
const scene = new THREE.Scene()
scene.background = new THREE.Color('#ffffff')
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture

// Faces, unrolled: u = angle, v = bore to rim (canvas rows run rim to bore). `fw` × `fh` texels;
// the top face gets more, so the names hold up in a close-up.
const RING = RO - RI
function face(seed, bevel, FW = 4096, FH = 512) {
  const k = FW / 4096
  const r = seeded(seed), tint = canvasOf(FW, FH), cut = canvasOf(FW, FH), t = tint.getContext('2d'), c = cut.getContext('2d')
  t.fillStyle = '#a67b52'; t.fillRect(0, 0, FW, FH)
  const mmU = FW / (Math.PI * (RI + RO)), mmV = FH / RING
  for (let i = 0; i < 700; i++) {
    const s = 0.8 + 4 * r() ** 2
    blob(t, r() * FW, r() * FH, s * (1 + r()) * mmU, s * mmV, i % 2 ? '70,48,38' : '205,170,130', 0.03 + 0.06 * r())
  }
  const scratch = (x, z, a, len, bend, width, deep, tone = '238,196,150') => {
    c.lineCap = t.lineCap = 'round'
    let last = null
    for (let q0 = 0; q0 <= 24; q0++) {
      const q = q0 / 24, d = (q - 0.5) * len, o = bend * (q - 0.5) ** 2
      const X = x + d * Math.cos(a) - o * Math.sin(a), Z = z + d * Math.sin(a) + o * Math.cos(a)
      const R = Math.hypot(X, Z), U = (Math.atan2(X, -Z) / (2 * Math.PI) + 0.5) * FW, V = (1 - (R - RI) / RING) * FH
      if (last && Math.abs(U - last[0]) < FW / 2 && R > RI && R < RO) {
        const fade = Math.sin(Math.PI * Math.min(1, q + 0.04))
        for (const [ctx, col] of [[c, `rgba(0,0,0,${deep * fade})`], [t, `rgba(${tone},${0.8 * deep * fade})`]]) {
          ctx.strokeStyle = col; ctx.lineWidth = k * (width > 3 ? Math.max(1, width * fade) : width); ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(U, V); ctx.stroke()
        }
      }
      last = [U, V]
    }
  }
  const spot = () => { const a = r() * 6.3, R = RI + RING * r(); return [R * Math.sin(a), -R * Math.cos(a)] }
  for (let i = 0; i < 230; i++) scratch(...spot(), r() * 6.3, 1 + 5 * r(), 2 * r() - 1, 1 + 0.6 * r(), 0.12 + 0.25 * r())
  for (let i = 0; i < 45; i++) scratch(...spot(), 0.9 + 0.9 * (r() - 0.5), 2 + 7 * r(), 2 * r() - 1, 1.2 + r(), 0.4 + 0.35 * r())
  for (let i = 0; i < 5; i++) {
    const [x, z] = spot(), a = r() * 6.3
    for (let q = 0; q < 5; q++) scratch(x - q * 0.9 * Math.sin(a), z + q * 0.9 * Math.cos(a), a + 0.1 * r(), 1.5 + 2 * r(), 0, 2 + r(), 0.6)
  }
  for (let i = 0; i < 16; i++) {
    const [x, z] = spot(), a = r() * 6.3, l = 2 + 3.5 * r(), b = r() - 0.5
    scratch(x, z, a, l, b, 11, 0.45); scratch(x, z, a, l * 0.9, b, 5.5, 0.9, '58,36,24')
  }
  if (bevel) {
    const V = (BEVEL / RING) * FH
    t.fillStyle = 'rgba(196,148,104,.35)'; t.fillRect(0, 0, FW, V)
    c.lineCap = t.lineCap = 'butt'
    for (let i = 0; i < 1500; i++) {
      const U = r() * FW, s = 0.15 + 0.5 * r(), d = 6 * (r() - 0.5), e = V * (0.75 + 0.25 * r())
      for (const [x, col] of [[c, `rgba(0,0,0,${s})`], [t, r() < 0.5 ? `rgba(70,45,32,${0.4 * s})` : `rgba(240,200,155,${0.5 * s})`]]) {
        x.strokeStyle = col; x.lineWidth = k * (1 + 2 * r()); x.beginPath(); x.moveTo(U, 0); x.lineTo(U + d, e); x.stroke()
      }
    }
  }
  const deep = alphaOf(cut), rd = new ImageData(FW, FH), rc = canvasOf(FW, FH), shade = t.getImageData(0, 0, FW, FH).data
  for (let p = 0; p < deep.length; p++) {
    const dark = Math.max(0, 1 - shade[p * 4] / 185)
    rd.data[p * 4 + 1] = 255 * Math.min(1, 0.36 + 0.2 * dark + 0.25 * deep[p]); rd.data[p * 4 + 2] = 255; rd.data[p * 4 + 3] = 255
  }
  rc.getContext('2d').putImageData(rd, 0, 0)
  const nc = normalsOf(deep, FW, FH, 3 * k)
  return {
    FW, FH, k, raw: { tint: shade, deep, rough: rd.data },
    canvases: { tint, normal: nc, rough: rc },
    maps: { map: tex(tint, THREE.SRGBColorSpace), normalMap: tex(nc, THREE.NoColorSpace), roughnessMap: tex(rc, THREE.NoColorSpace) },
  }
}

// The winners (names.js), burnt into the top face. An arc of constant radius is a row of the
// unrolled face, so a name is drawn there as plain text, squeezed by the arc length per millimetre
// at its radius.
// Writing speed follows the ink: a column with more of it takes longer, like a pen going over it.
// The front leans with the hand (SLOPE px across per px down).
const SLOPE = 0.3, GLOW = 0.22, HALO = 10
await Promise.all(NAMES.map((n) => document.fonts.load(`${n.weight} 40px "${n.font}"`)))

const top = face(104, false, 16384, 768)

// Per name, in its own window of the face (x0, rw columns): ink and when the front passes (0..1).
function nameField(n, { FW, FH }) {
  const mmU = FW / (2 * Math.PI * n.r), mmV = FH / RING, yb = (1 - (n.r - RI) / RING) * FH
  const probe = canvasOf(8, 8).getContext('2d')
  probe.font = `${n.weight} ${n.size * 4}px "${n.font}"`
  const rw = Math.ceil((probe.measureText(n.text).width / 4) * mmU * 1.3 + 800)
  const x0 = Math.round((n.at / (2 * Math.PI) + 0.5) * FW - rw / 2)
  const c = canvasOf(rw, FH), x = c.getContext('2d', { willReadFrequently: true })
  x.font = probe.font
  x.translate(rw / 2, yb); x.scale(mmU / 4, mmV / 4); x.rotate(n.tilt ?? 0)
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n.text, 0, 0)
  const a = x.getImageData(0, 0, rw, FH).data, ink = new Float32Array(rw * FH), when = new Float32Array(rw * FH)
  // The front runs along the name's own baseline and leans like the hand: key = u + SLOPE * v, in
  // the name's frame (mm), binned at 20 per mm.
  const cos = Math.cos(n.tilt ?? 0), sin = Math.sin(n.tilt ?? 0)
  const key = (i, y) => {
    const dx = (i - rw / 2) / mmU, dy = (y - yb) / mmV
    return 20 * (dx * cos + dy * sin + SLOPE * (dy * cos - dx * sin))
  }
  let lo = Infinity, hi = -Infinity
  for (let y = 0; y < FH; y++) for (let i = 0; i < rw; i++) {
    const v = a[(y * rw + i) * 4 + 3] / 255
    ink[y * rw + i] = v
    if (v > 0) { const k = key(i, y); lo = Math.min(lo, k); hi = Math.max(hi, k) }
  }
  const cols = Math.ceil(hi - lo) + 2, mass = new Float64Array(cols + 1), bin = (i, y) => Math.min(cols - 1, Math.max(0, Math.floor(key(i, y) - lo)))
  for (let y = 0; y < FH; y++) for (let i = 0; i < rw; i++) if (ink[y * rw + i] > 0) mass[bin(i, y) + 1] += ink[y * rw + i]
  for (let i = 1; i <= cols; i++) mass[i] += mass[i - 1]
  for (let y = 0; y < FH; y++) for (let i = 0; i < rw; i++) when[y * rw + i] = mass[bin(i, y) + 1] / mass[cols]
  return { x0, rw, ink, when }
}
const fields = NAMES.map((n) => nameField(n, top))

// Per frame: each name as far as written at `written[k]` (0..1), the newest cut still glowing.
const topMat = new THREE.MeshPhysicalMaterial({
  metalness: 1, roughness: 1, anisotropy: 0.35, anisotropyRotation: Math.PI / 2, ...top.maps,
  emissive: new THREE.Color('#ffb070'), emissiveIntensity: 7,
})
const glowCanvas = canvasOf(top.FW, top.FH), glowCtx = glowCanvas.getContext('2d')
glowCtx.fillStyle = '#000'; glowCtx.fillRect(0, 0, top.FW, top.FH)
topMat.emissiveMap = tex(glowCanvas, THREE.SRGBColorSpace)
const hgt = Float32Array.from(top.raw.deep)
const tintImg = new ImageData(Uint8ClampedArray.from(top.raw.tint), top.FW, top.FH)
const roughImg = new ImageData(Uint8ClampedArray.from(top.raw.rough), top.FW, top.FH)
const normImg = top.canvases.normal.getContext('2d').getImageData(0, 0, top.FW, top.FH)
const glowImg = glowCtx.getImageData(0, 0, top.FW, top.FH)
const cutRgb = fresh.clone().convertLinearToSRGB().toArray()
const last = NAMES.map(() => null)
function writeNames(written, dur) {
  const { FW, FH } = top
  let dirty = false
  fields.forEach(({ x0, rw, ink, when }, k) => {
    if (last[k] === written[k]) return
    last[k] = written[k]; dirty = true
    const heat = new Float32Array(rw * FH)
    for (let y = 0; y < FH; y++) for (let j = 0; j < rw; j++) {
      const q = y * rw + j, p = y * FW + x0 + j
      const g = written[k] >= when[q] ? ink[q] : 0
      // Seconds since the front passed: hot, then cooling.
      heat[q] = g * Math.exp(-((written[k] - when[q]) * dur[k]) / GLOW)
      hgt[p] = Math.max(top.raw.deep[p] * (1 - g), g)
      for (let c = 0; c < 3; c++) tintImg.data[p * 4 + c] = top.raw.tint[p * 4 + c] + (255 * cutRgb[c] - top.raw.tint[p * 4 + c]) * g
      roughImg.data[p * 4 + 1] = top.raw.rough[p * 4 + 1] + (0.3 * 255 - top.raw.rough[p * 4 + 1]) * g
    }
    // The burn spot bleeds a little light around it.
    const halo = blur(blur(heat, rw, FH, HALO * top.k), rw, FH, HALO * top.k)
    for (let y = 0; y < FH; y++) for (let j = 0; j < rw; j++) {
      const q = y * rw + j, p = y * FW + x0 + j, e = Math.min(255, 255 * Math.max(heat[q], 2.5 * halo[q]))
      glowImg.data[p * 4] = e; glowImg.data[p * 4 + 1] = e * 0.72; glowImg.data[p * 4 + 2] = e * 0.42
    }
    normalsInto(normImg, hgt, FW, FH, 4 * top.k, x0, x0 + rw)
  })
  if (!dirty) return
  top.canvases.tint.getContext('2d').putImageData(tintImg, 0, 0)
  top.canvases.rough.getContext('2d').putImageData(roughImg, 0, 0)
  top.canvases.normal.getContext('2d').putImageData(normImg, 0, 0)
  glowCtx.putImageData(glowImg, 0, 0)
  for (const t of [topMat.map, topMat.normalMap, topMat.roughnessMap, topMat.emissiveMap]) t.needsUpdate = true
}

const bottom = face(35, true)
const faces = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 1, anisotropy: 0.35, anisotropyRotation: Math.PI / 2, ...bottom.maps })
const marks0 = face(104, false)
const toothed = new THREE.MeshStandardMaterial({
  color: '#ab7f55', normalScale: new THREE.Vector2(0.5, 0.5), metalness: 1, roughness: 1, vertexColors: true, normalMap: marks0.maps.normalMap, roughnessMap: marks0.maps.roughnessMap,
})
const floorMat = new THREE.MeshStandardMaterial({ color: '#c0834b', metalness: 1, roughness: 0.34, vertexColors: true })
const across = (r) => (r - RI) / RING
const ring = new THREE.Group()
ring.add(new THREE.Mesh(sweep(WALL, undefined, 512), engraving(130)), new THREE.Mesh(sweep(TOP, across, 1024), topMat),
  new THREE.Mesh(sweep(BOTTOM, across, TEETH * 64), faces), new THREE.Mesh(teeth(), [toothed, floorMat]))
scene.add(ring)

const camera = new THREE.PerspectiveCamera(28, canvas.width / canvas.height, 1, 4000)
const START = new THREE.Vector3(0, Math.sin(0.6), Math.cos(0.6))
camera.position.copy(START); camera.lookAt(0, 0, 0)
const HOME = camera.quaternion.clone().invert()

// A shot sets camera (position, target, fov), the ring's own turn and the names' progress at t.
window.trophy = {
  shots: Object.keys(SHOTS),
  render(name, t) {
    const s = SHOTS[name](t, { THREE, RI, RO, H })
    camera.position.set(...s.eye); camera.up.set(...(s.up ?? [0, 1, 0])); camera.lookAt(...(s.at ?? [0, 0, 0]))
    camera.fov = s.fov ?? 28; camera.updateProjectionMatrix()
    ring.rotation.set(s.tilt ?? 0, s.spin ?? 0, 0)
    writeNames(s.written ?? [0, 0, 0], s.dur ?? [1, 1, 1])
    // The room stays with the viewer, as if turning the ring in one's hand: every side gets its glint.
    scene.environmentRotation.setFromQuaternion(camera.quaternion.clone().multiply(HOME))
    const up = camera.position.clone().sub(new THREE.Vector3(...(s.at ?? [0, 0, 0]))).normalize().y
    scene.environmentIntensity = 1 - 0.5 * Math.abs(up) ** 3
    renderer.render(scene, camera)
  },
}
window.trophyReady = true
