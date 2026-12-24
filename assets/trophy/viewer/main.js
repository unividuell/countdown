import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import PATH from '../lettering-path.txt?raw'
import CLIP from 'virtual:clip'

// Millimetres throughout. Ring axis = y; the lettering is read from inside, looking outwards.
const RI = 31.45, RO = 53, H = 36.1, CI = 0.8, CO = 1.5, STRIP = Math.PI * 2 * RI
const VARIANTS = [
  { id: 'A', width: 166, info: '166 × 26 mm' },
  { id: 'B', width: 130, info: '130 × 20 mm' },
  { id: 'C', width: 92, info: '92 × 14 mm' },
]

// Cross-sections as [radius, y, normalR, normalY], running clockwise from the inner wall.
const hh = H / 2
const arc = (cr, cy, c, from) => Array.from({ length: 13 }, (_, i) => {
  const a = from - (Math.PI / 2) * (i / 12)
  return [cr + c * Math.cos(a), cy + c * Math.sin(a), Math.cos(a), Math.sin(a)]
})
const WALL = [[RI, CI - hh, -1, 0], [RI, hh - CI, -1, 0]]
const TOP = [...arc(RI + CI, hh - CI, CI, Math.PI), ...arc(RO - CO, hh - CO, CO, Math.PI / 2)]
// The other side was cut off roughly: a wide, flat bevel whose rim is notched by the gaps.
const BEVEL = 4.5, bn = [1.5 / Math.hypot(1.5, BEVEL), -BEVEL / Math.hypot(1.5, BEVEL)]
const BOTTOM = [[(t) => RO - gap(t, CO - hh), CO - hh, ...bn], [RO - BEVEL, -hh, ...bn], [RO - BEVEL, -hh, 0, -1], ...arc(RI + CI, CI - hh, CI, -Math.PI / 2)]

// Worm-wheel gaps as in the photos: pointed leaves, almost touching in the middle, from the bevel to
// just short of the rounded rim.
const TEETH = 28, SLANT = 0.52, GAP = 5.3, MID = -1.1, LEN = 16.4, DEPTH = 4
const pitch = (2 * Math.PI) / TEETH
const seeded = (seed) => () => { // mulberry32: same scrapyard marks on every load
  seed = (seed + 0x6d2b79f5) | 0
  let v = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v
  return ((v ^ (v >>> 14)) >>> 0) / 4294967296
}
const rt = seeded(28), wear = Array.from({ length: TEETH }, () => ({ depth: 0.9 + 0.14 * rt(), ridge: 0.45 + 0.55 * rt(), at: 0.4 + 1.1 * rt(), dirt: rt() }))
const toothAt = (q) => wear[((Math.round(q) % TEETH) + TEETH) % TEETH]
// The worm ran in the middle: there the gaps are ground wider and its contact line stands as a ridge.
const leaf = (y) => Math.max(0, 1 - ((y - MID) / LEN) ** 2)
const gapWidth = (y) => GAP * leaf(y)
const contact = (y) => 1 / (1 + (y / 7.5) ** 6)
const ridge = (s, y, w) => w.ridge * contact(y) * Math.exp(-(((s - w.at - 0.05 * y) / 0.32) ** 2))
function gap(t, y) {
  const q = (t + (SLANT * y) / RO) / pitch, s = (q - Math.round(q)) * pitch * RO
  const w = toothAt(q), l = leaf(y), worn = 0.2 / (1 + (y / 6) ** 8) // tooth tips are rubbed down in the middle
  const open = l > 0 ? Math.max(0, 1 - (s / (GAP * l)) ** 2) ** 0.7 * l ** 0.8 : 0
  const step = s > w.at ? 0.4 * contact(y) * Math.min(1, (s - w.at) / 0.6) : 0 // the worn flank sits deeper
  return worn * (1 - Math.min(1, open * 3)) + open * (DEPTH * w.depth + step - 0.7 * ridge(s, y, w))
}
function teeth() {
  const N = TEETH * 60, M = 140, pos = [], nor = [], col = [], uv = [], land = [], floor = [], e = 0.05
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    // Columns follow the slant and hug each gap's outline, otherwise its edge turns into a staircase.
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

// v runs up the wall by default; the faces pass their own, running from bore to rim.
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
function blur(src, w, h, r) { // separable box blur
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

// Height field (0..1, 1 = deepest) to normal map; `depth` in pixels, u wraps around the ring.
function normalsOf(hgt, w, h, depth) {
  const nd = new ImageData(w, h)
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const row = y * w, dx = ((hgt[row + ((i + 1) % w)] - hgt[row + ((i + w - 1) % w)]) / 2) * depth
    const dy = ((hgt[Math.min(h - 1, y + 1) * w + i] - hgt[Math.max(0, y - 1) * w + i]) / 2) * depth
    const l = Math.hypot(dx, dy, 1), o = (row + i) * 4
    nd.data[o] = (dx / l + 1) * 127.5; nd.data[o + 1] = (-dy / l + 1) * 127.5; nd.data[o + 2] = (1 / l + 1) * 127.5; nd.data[o + 3] = 255
  }
  const c = canvasOf(w, h); c.getContext('2d').putImageData(nd, 0, 0); return c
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
const fresh = new THREE.Color('#f0b685') // newly cut metal, before it tarnishes
const w = 4096, h = Math.round((w * H) / STRIP), px = w / STRIP
// Bore: casting pores (clustered), dark stains, a few fine scratches.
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

function engraving(width) {
  const c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true })
  x.translate(w / 2, h / 2); x.scale(width * px, width * px); x.fill(new Path2D(PATH))
  const a = x.getImageData(0, 0, w, h).data, mask = new Float32Array(w * h)
  for (let i = 0; i < mask.length; i++) mask[i] = a[i * 4 + 3] / 255
  const soft = blur(blur(mask, w, h, 3), w, h, 3)

  const cc = canvasOf(w, h), bc = canvasOf(w, h), cd = new ImageData(w, h), bd = new ImageData(w, h)
  const srgb = base.clone().convertLinearToSRGB().toArray(), cut = fresh.clone().convertLinearToSRGB().toArray()
  const hgt = new Float32Array(w * h)
  for (let p = 0; p < hgt.length; p++) {
    // Cutting removes stains and shallow pores along with the old surface.
    const g = soft[p], dirt = 1 - wallMarks.stain[p] * (1 - g)
    hgt[p] = g + 0.45 * wallMarks.pit[p] * (1 - g)
    for (let c = 0; c < 3; c++) {
      cd.data[p * 4 + c] = 255 * srgb[c] * dirt * (1 - 0.68 * g)
      bd.data[p * 4 + c] = 255 * dirt * (srgb[c] + (cut[c] - srgb[c]) * g)
    }
    cd.data[p * 4 + 3] = bd.data[p * 4 + 3] = 255
  }
  cc.getContext('2d').putImageData(cd, 0, 0); bc.getContext('2d').putImageData(bd, 0, 0)
  const nc = normalsOf(hgt, w, h, 0.5 * px)
  const normalMap = tex(nc, THREE.NoColorSpace)
  const make = (cv) => new THREE.MeshStandardMaterial({ map: tex(cv, THREE.SRGBColorSpace), normalMap, metalness: 1, roughness: 0.42 })
  return { bare: make(bc), black: make(cc) }
}

const canvas = document.querySelector('canvas'), stage = document.querySelector('#stage')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
renderer.setPixelRatio(Math.min(2, devicePixelRatio))
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
renderer.setScissorTest(true)
const scene = new THREE.Scene()
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture

// Faces, unrolled: u = angle, v = bore to rim. Scratches are laid out in flat millimetres, then unrolled.
const RING = RO - RI, FW = 4096, FH = 512
function face(seed, bevel) {
  const r = seeded(seed), tint = canvasOf(FW, FH), cut = canvasOf(FW, FH), t = tint.getContext('2d'), c = cut.getContext('2d')
  t.fillStyle = '#a67b52'; t.fillRect(0, 0, FW, FH)
  const mmU = FW / (Math.PI * (RI + RO)), mmV = FH / RING
  for (let i = 0; i < 700; i++) { // faint, even clouding
    const k = 0.8 + 4 * r() ** 2
    blob(t, r() * FW, r() * FH, k * (1 + r()) * mmU, k * mmV, i % 2 ? '70,48,38' : '205,170,130', 0.03 + 0.06 * r())
  }

  const scratch = (x, z, a, len, bend, width, deep, tone = '238,196,150') => {
    c.lineCap = t.lineCap = 'round'
    let last = null
    for (let k = 0; k <= 24; k++) {
      const q = k / 24, d = (q - 0.5) * len, o = bend * (q - 0.5) ** 2
      const X = x + d * Math.cos(a) - o * Math.sin(a), Z = z + d * Math.sin(a) + o * Math.cos(a)
      const R = Math.hypot(X, Z), U = (Math.atan2(X, -Z) / (2 * Math.PI) + 0.5) * FW, V = (1 - (R - RI) / RING) * FH
      if (last && Math.abs(U - last[0]) < FW / 2 && R > RI && R < RO) {
        const fade = Math.sin(Math.PI * Math.min(1, q + 0.04)) // scratches thin out at both ends
        for (const [ctx, col] of [[c, `rgba(0,0,0,${deep * fade})`], [t, `rgba(${tone},${0.8 * deep * fade})`]]) {
          ctx.strokeStyle = col; ctx.lineWidth = width > 3 ? Math.max(1, width * fade) : width; ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(U, V); ctx.stroke()
        }
      }
      last = [U, V]
    }
  }
  const spot = () => { const a = r() * 6.3, R = RI + RING * r(); return [R * Math.sin(a), -R * Math.cos(a)] }
  for (let i = 0; i < 230; i++) scratch(...spot(), r() * 6.3, 1 + 5 * r(), 2 * r() - 1, 1 + 0.6 * r(), 0.12 + 0.25 * r())
  for (let i = 0; i < 45; i++) scratch(...spot(), 0.9 + 0.9 * (r() - 0.5), 2 + 7 * r(), 2 * r() - 1, 1.2 + r(), 0.4 + 0.35 * r())
  for (let i = 0; i < 5; i++) { // short parallel strokes
    const [x, z] = spot(), a = r() * 6.3
    for (let k = 0; k < 5; k++) scratch(x - k * 0.9 * Math.sin(a), z + k * 0.9 * Math.cos(a), a + 0.1 * r(), 1.5 + 2 * r(), 0, 2 + r(), 0.6)
  }
  for (let i = 0; i < 16; i++) { // gouges: short, deep, dark at the bottom
    const [x, z] = spot(), a = r() * 6.3, l = 2 + 3.5 * r(), b = r() - 0.5
    scratch(x, z, a, l, b, 11, 0.45); scratch(x, z, a, l * 0.9, b, 5.5, 0.9, '58,36,24')
  }
  if (bevel) { // coarse radial tool marks
    const V = (BEVEL / RING) * FH
    t.fillStyle = 'rgba(196,148,104,.35)'; t.fillRect(0, 0, FW, V)
    c.lineCap = t.lineCap = 'butt'
    for (let i = 0; i < 1500; i++) {
      const U = r() * FW, k = 0.15 + 0.5 * r(), d = 6 * (r() - 0.5), e = V * (0.75 + 0.25 * r())
      for (const [x, col] of [[c, `rgba(0,0,0,${k})`], [t, r() < 0.5 ? `rgba(70,45,32,${0.4 * k})` : `rgba(240,200,155,${0.5 * k})`]]) {
        x.strokeStyle = col; x.lineWidth = 1 + 2 * r(); x.beginPath(); x.moveTo(U, 0); x.lineTo(U + d, e); x.stroke()
      }
    }
  }

  const deep = alphaOf(cut), rd = new ImageData(FW, FH), rc = canvasOf(FW, FH), shade = t.getImageData(0, 0, FW, FH).data
  for (let p = 0; p < deep.length; p++) { // green = roughness: tarnish and scratches scatter, worn metal shines
    const dark = Math.max(0, 1 - shade[p * 4] / 185)
    rd.data[p * 4 + 1] = 255 * Math.min(1, 0.36 + 0.2 * dark + 0.25 * deep[p]); rd.data[p * 4 + 2] = 255; rd.data[p * 4 + 3] = 255
  }
  rc.getContext('2d').putImageData(rd, 0, 0)
  return { map: tex(tint, THREE.SRGBColorSpace), normalMap: tex(normalsOf(deep, FW, FH, 3), THREE.NoColorSpace), roughnessMap: tex(rc, THREE.NoColorSpace) }
}
const marks = [face(104, false), face(35, true)]
// Turned on a lathe: the fine rings smear reflections into radial beams.
const lathe = { metalness: 1, roughness: 1, anisotropy: 0.35, anisotropyRotation: Math.PI / 2 }
const faces = marks.map((m) => new THREE.MeshPhysicalMaterial({ ...lathe, ...m }))
const toothed = new THREE.MeshStandardMaterial({
  color: '#ab7f55', normalScale: new THREE.Vector2(0.5, 0.5), metalness: 1, roughness: 1, vertexColors: true, normalMap: marks[0].normalMap, roughnessMap: marks[0].roughnessMap,
})
const floorMat = new THREE.MeshStandardMaterial({ color: '#c0834b', metalness: 1, roughness: 0.34, vertexColors: true })
const across = (r) => (r - RI) / RING
const materials = Object.fromEntries(VARIANTS.map((v) => [v.id, engraving(v.width)]))
const wall = new THREE.Mesh(sweep(WALL), materials.A.bare)
scene.add(wall, new THREE.Mesh(sweep(TOP, across), faces[0]), new THREE.Mesh(sweep(BOTTOM, across, TEETH * 64), faces[1]), new THREE.Mesh(teeth(), [toothed, floorMat]))

// The printed milling guide, exported by clip.py in ring coordinates; it belongs to variant B.
const clipGeo = new THREE.BufferGeometry()
clipGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Uint8Array.from(atob(CLIP), (c) => c.charCodeAt(0)).buffer), 3))
clipGeo.computeVertexNormals()
const clip = new THREE.Mesh(clipGeo, new THREE.MeshStandardMaterial({ color: '#2f7fd6', roughness: 0.6 }))
clip.visible = false
scene.add(clip)

const camera = new THREE.PerspectiveCamera(28, 1, 10, 2000)
const START = new THREE.Vector3(0, Math.sin(0.6), Math.cos(0.6))
camera.position.copy(START)
camera.lookAt(0, 0, 0)
const HOME = camera.quaternion.clone().invert()
const controls = new OrbitControls(camera, canvas)
controls.enablePan = false

let show = 'all', finish = 'bare', cells = []
const labels = document.querySelector('#labels')
function layout() {
  const W = stage.clientWidth, Hh = stage.clientHeight
  renderer.setSize(W, Hh, false)
  const list = show === 'all' ? VARIANTS : VARIANTS.filter((v) => v.id === show)
  const n = list.length, fit = (w, h) => Math.min(w / 62, h / 54), row = fit(W / n, Hh) >= fit(W, Hh / n)
  cells = list.map((v, i) => row ? { v, x: (W * i) / n, y: 0, w: W / n, h: Hh } : { v, x: 0, y: (Hh * i) / n, w: W, h: Hh / n })
  labels.replaceChildren(...cells.map((c) => {
    const d = document.createElement('div'); d.innerHTML = `<b>${c.v.id}</b> ${c.v.info}`
    d.style.cssText = `left:${c.x}px;top:${c.y}px;width:${c.w}px`; return d
  }))
  camera.aspect = cells[0].w / cells[0].h; camera.updateProjectionMatrix()
  const t = Math.tan((camera.fov * Math.PI) / 360), dist = Math.max(62 / (t * camera.aspect), 54 / t)
  controls.minDistance = dist * 0.35; controls.maxDistance = dist * 1.5
  camera.position.setLength(dist); controls.update(); draw()
}
const guide = document.querySelector('#guide')
guide.addEventListener('change', () => { if (guide.checked && show !== 'B') document.querySelector('[name=show][value=B]').click(); draw() })
let queued = false
function draw() {
  if (queued) return
  queued = true
  requestAnimationFrame(() => {
    queued = false
    // The room stays with the viewer, as if turning the ring in one's hand: every side gets its glint.
    scene.environmentRotation.setFromQuaternion(camera.quaternion.clone().multiply(HOME))
    scene.environmentIntensity = 1 - 0.5 * Math.abs(camera.position.y / camera.position.length()) ** 3 // a face seen head-on mirrors the lamps
    for (const c of cells) {
      const y = stage.clientHeight - c.y - c.h
      renderer.setViewport(c.x, y, c.w, c.h); renderer.setScissor(c.x, y, c.w, c.h)
      wall.material = materials[c.v.id][finish]; clip.visible = guide.checked && c.v.id === 'B'; renderer.render(scene, camera)
    }
  })
}
controls.addEventListener('change', draw)
new ResizeObserver(layout).observe(stage)
document.querySelectorAll('[name=show]').forEach((e) => e.addEventListener('change', () => { show = e.value; layout() }))
document.querySelectorAll('[name=finish]').forEach((e) => e.addEventListener('change', () => { finish = e.value; draw() }))
document.querySelector('#reset').addEventListener('click', () => { camera.position.copy(START); layout() })
