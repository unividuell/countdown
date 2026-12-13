<script setup lang="ts">
/**
 * `echo-locate`'s field on a canvas. It draws and reports clicks, nothing else: what a click means is the
 * board's business (`flow.ts`). Layers, bottom up:
 *
 *   ground · dot grid · [tolerance circles] · rings · waves · loading pulse · ping centres
 *   · [clips, noises, links, other pins] · pins · sparks
 *
 * Bracketed layers belong to the reveal. With a `solution` the field is a map and takes no taps —
 * a finger there scrolls the page — and a legend under it names what the map shows. A `listenable`
 * map hears one click: on a noise's letter or a clip's tolerance circle (without one: its dot) it
 * asks to `listen`. The letter wins where it stands inside a circle.
 *
 * A click comes in two lengths. Released within `LONG_PRESS_MS` it is a `tap`, told on the way up —
 * iOS counts a touch as a gesture from its end on, so only then may the board start the sound — but
 * with the place and `timeStamp` of the way down, so a ring is as quick as the reaction. Held that
 * long it is a `hold`, told at once, and its release says nothing.
 *
 *   down ──< 500 ms──▶ up      tap(at, tDown)
 *   down ──500 ms──▶ hold(at) ──▶ up   (nothing)
 *   down ──moved > DRAG_SLOP_PX──▶ …   (nothing: a drag is no click, held or not)
 *
 * The field keeps every gesture (`touch-none`), so it does not scroll the page: with `touch-pan-y`
 * iOS cancels a finger held still for the long press, and scrolling by hand never feels native.
 *
 * There is no cover: until the first ping the field names how many clips hide in it.
 *
 * A wave is drawn from its `startMs`, on the clock of `performance.now()` and of a tap's
 * `event.timeStamp`. The canvas animates by `requestAnimationFrame` only while something moves.
 * The backing store follows the CSS size × `devicePixelRatio`; without a 2D context (happy-dom) it
 * draws nothing.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { Wave } from './flow'
import { toCell, waveRadius } from './sonar'
import type { Cell, EchoLocateSolution, MapSound, NoiseKind, Point } from './types'

const props = defineProps<{
  /** How many sayings hide in the field; named on it until the first ping. */
  clips?: number
  grid: number
  /** Cells per second. */
  speed: number
  /** Cells a wave travels. */
  reach: number
  waves: Wave[]
  /** `rings[i]` are the radii marked around `waves[i]`. */
  rings: number[][]
  pins: Point[]
  /** The colour of `pins`: their player's avatar colour. */
  pinColorHex: string
  /** A ping whose answer is out: it pulses until its wave starts. */
  pending: Point | null
  solution?: EchoLocateSolution | null
  /** Everyone else's pins on the map, smaller, each in its player's colour. */
  otherPins?: { at: Point; colorHex: string }[]
  /** A pin and the target cell it was matched with. */
  links?: [Point, Cell][]
  /** Whether a click on a clip's circle asks to hear it: the map only. */
  listenable?: boolean
  /** The sound playing: a clip's circle or a noise's letter lights up. */
  playing?: MapSound | null
}>()

/** `tMs` is the event's `timeStamp`: when the finger came down, not when the handler ran. */
const emit = defineEmits<{
  tap: [at: Point, tMs: number]
  hold: [at: Point]
  listen: [sound: MapSound]
}>()

/** Held this long, a click is a long one: iOS's own long press waits about as long. */
const LONG_PRESS_MS = 500
/** A finger wobbles while it holds; past this it drags, and a drag is no click. */
const DRAG_SLOP_PX = 10

const NOISE_LETTER: Record<NoiseKind, string> = {
  BIRDS: 'V',
  BROOK: 'B',
  COW: 'K',
  WIND: 'W',
  RAIN: 'R',
}

const NOISE_NAME: Record<NoiseKind, string> = {
  BIRDS: 'Vögel',
  BROOK: 'Bach',
  COW: 'Kuh',
  WIND: 'Wind',
  RAIN: 'Regen',
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  born: number
  life: number
  hue: number
}

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let ctx: CanvasRenderingContext2D | null = null
let observer: ResizeObserver | null = null
/** CSS pixels per side. */
let size = 0
let sparks: Spark[] = []
let frame = 0

const interactive = computed(() => !props.solution)

/** A clip's dot in px: never below 8, so it reads on a small field. */
function dotRadius(cell: number): number {
  return Math.max(8, cell * 0.6)
}

/** A noise's letter in px: never below 10. */
function letterSize(cell: number): number {
  return Math.max(10, cell * 0.7)
}

/** The nearest cell centre within `radius` cells of `at`, by its place in `cells`; or `null`. */
function nearestOf(cells: Cell[], at: Point, radius: number): number | null {
  let nearest: number | null = null
  let best = radius
  for (const [place, cell] of cells.entries()) {
    const distance = Math.hypot(at.x - (cell.col + 0.5), at.y - (cell.row + 0.5))
    if (distance > best) continue

    nearest = place
    best = distance
  }

  return nearest
}

/**
 * The sound under the pointer, or `null`: a noise's letter, as large as it is drawn, else a
 * clip's tolerance circle — without one, its dot. Where two overlap, the nearer centre wins.
 */
function soundAt(event: MouseEvent): MapSound | null {
  const el = canvas.value
  const solution = props.solution
  if (!el || !solution || !props.listenable) return null

  const rect = el.getBoundingClientRect()
  const at = toCell(event.clientX, event.clientY, rect, props.grid)
  const cell = rect.width / props.grid
  if (cell <= 0) return null

  const noise = nearestOf(
    solution.noises.map((source) => source.cell),
    at,
    (letterSize(cell) * 0.6) / cell,
  )
  if (noise !== null) return { kind: 'noise', place: noise }

  const clip = nearestOf(solution.targets, at, solution.toleranceRadius ?? dotRadius(cell) / cell)

  return clip === null ? null : { kind: 'clip', place: clip }
}

/** Whether `sound` is the one playing. */
function lit(kind: MapSound['kind'], place: number): boolean {
  return props.playing?.kind === kind && props.playing.place === place
}

/** Over a sound the mouse shows it can be clicked; a finger needs no such hint. */
const overSound = ref(false)

function onClick(event: MouseEvent): void {
  const sound = soundAt(event)
  if (sound !== null) emit('listen', sound)
}

/** A burst flung outward from the tap, in CSS pixels. It says nothing about the sound. */
function throwSparks(x: number, y: number): void {
  const now = performance.now()
  for (let i = 0; i < 14; i++) {
    const angle = Math.random() * 2 * Math.PI
    const speed = 0.03 + Math.random() * 0.1
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      born: now,
      life: 400 + Math.random() * 600,
      hue: 180 + Math.random() * 120,
    })
  }
  animate()
}

// Sparks mark a ping going out — not a mark, not a pin: they fly where the open ping was clicked.
watch(
  () => props.pending,
  (at) => {
    const el = canvas.value
    if (at === null || !el) return

    const rect = el.getBoundingClientRect()
    throwSparks((at.x / props.grid) * rect.width, (at.y / props.grid) * rect.height)
  },
)

/** The finger that is down, until it is either released or held long enough. */
let press: { id: number; at: Point; tMs: number; timer: ReturnType<typeof setTimeout> } | null =
  null

/** Where the finger went down, while it may still become a click. */
let drag: { id: number; x: number; y: number } | null = null

function onDown(event: PointerEvent): void {
  const el = canvas.value
  if (!el || !interactive.value || press !== null) return

  const rect = el.getBoundingClientRect()
  const at = toCell(event.clientX, event.clientY, rect, props.grid)
  const timer = setTimeout(() => {
    press = null
    emit('hold', at)
  }, LONG_PRESS_MS)
  press = { id: event.pointerId, at, tMs: event.timeStamp, timer }
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }

  // A mouse released beside the field still ends the click; a touch is captured anyway.
  try {
    el.setPointerCapture(event.pointerId)
  } catch {
    // A pointer the browser no longer knows: its `pointercancel` follows.
  }
}

function onMove(event: PointerEvent): void {
  if (props.listenable) overSound.value = soundAt(event) !== null
  if (drag === null || event.pointerId !== drag.id) return

  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) <= DRAG_SLOP_PX) return

  if (press !== null) clearTimeout(press.timer)
  press = null
  drag = null
}

function onUp(event: PointerEvent): void {
  if (event.pointerId === drag?.id) drag = null
  if (press === null || event.pointerId !== press.id) return

  clearTimeout(press.timer)
  const { at, tMs } = press
  press = null
  emit('tap', at, tMs)
}

/** The browser took the finger back — a scroll, a system gesture: no click at all. */
function onCancel(event: PointerEvent): void {
  if (event.pointerId === drag?.id) drag = null
  if (press === null || event.pointerId !== press.id) return

  clearTimeout(press.timer)
  press = null
}

function moving(now: number): boolean {
  const travelMs = (props.reach / props.speed) * 1000

  return (
    sparks.length > 0 ||
    props.pending !== null ||
    props.waves.some((wave) => wave.startMs !== null && now < wave.startMs + travelMs)
  )
}

function animate(): void {
  if (ctx !== null && frame === 0) frame = requestAnimationFrame(tick)
}

function tick(now: number): void {
  frame = 0
  sparks = sparks.filter((spark) => now - spark.born < spark.life)
  draw(now)
  if (moving(now)) animate()
}

function draw(now = performance.now()): void {
  if (ctx === null) return
  const c = ctx
  const cell = size / props.grid
  const at = (v: number): number => v * cell
  const circle = (p: Point, radius: number): void => {
    c.beginPath()
    c.arc(at(p.x), at(p.y), radius, 0, 2 * Math.PI)
  }

  // A dark surface, faintly lit from within.
  const ground = c.createRadialGradient(size * 0.4, size * 0.35, 0, size / 2, size / 2, size * 0.75)
  ground.addColorStop(0, '#1e1b4b')
  ground.addColorStop(1, '#020617')
  c.fillStyle = ground
  c.fillRect(0, 0, size, size)

  // Dots at the cell centres: enough to aim, not enough to count.
  c.fillStyle = 'rgba(255,255,255,0.07)'
  for (let row = 0; row < props.grid; row++) {
    for (let col = 0; col < props.grid; col++) {
      c.fillRect(at(col + 0.5) - 0.75, at(row + 0.5) - 0.75, 1.5, 1.5)
    }
  }

  if (props.solution) drawTolerance(c, cell, props.solution)

  // The player's rings, all alike: a ring does not say which clip it meant.
  c.lineWidth = 1.5
  c.strokeStyle = 'rgba(165,180,252,0.45)'
  props.rings.forEach((radii, ping) => {
    const centre = props.waves[ping]?.at
    if (!centre) return

    for (const radius of radii) {
      circle(centre, radius * cell)
      c.stroke()
    }
  })
  c.lineWidth = 1

  // A wave grows to its reach and fades as it goes; the reach dashed meanwhile.
  for (const wave of props.waves) {
    if (wave.startMs === null) continue
    const r = waveRadius(wave.startMs, now, props.speed, props.reach)
    if (r === null) continue
    const fade = 1 - r / props.reach

    circle(wave.at, props.reach * cell)
    c.setLineDash([3, 6])
    c.strokeStyle = 'rgba(255,255,255,0.12)'
    c.stroke()
    c.setLineDash([])

    circle(wave.at, r * cell)
    c.lineWidth = 6
    c.strokeStyle = `rgba(103,232,249,${0.15 * fade})`
    c.stroke()
    c.lineWidth = 1.5
    c.strokeStyle = `rgba(165,243,252,${0.3 + 0.6 * fade})`
    c.stroke()
    c.lineWidth = 1
  }

  // The open ping breathes at the tap, twice a second.
  if (props.pending) {
    const phase = (Math.sin((now / 500) * 2 * Math.PI) + 1) / 2
    circle(props.pending, cell * (0.4 + 0.5 * phase))
    c.lineWidth = 2
    c.strokeStyle = `rgba(165,243,252,${0.4 + 0.5 * phase})`
    c.stroke()
    c.lineWidth = 1
  }

  // Ping centres stay, numbered: the player's own moves.
  c.font = `600 ${Math.max(9, cell * 0.6)}px system-ui`
  c.textAlign = 'left'
  c.textBaseline = 'bottom'
  c.strokeStyle = 'rgba(165,243,252,0.8)'
  c.fillStyle = 'rgba(165,243,252,0.8)'
  props.waves.forEach((wave, i) => {
    const x = at(wave.at.x)
    const y = at(wave.at.y)
    c.beginPath()
    c.moveTo(x - 5, y)
    c.lineTo(x + 5, y)
    c.moveTo(x, y - 5)
    c.lineTo(x, y + 5)
    c.stroke()
    c.fillText(String(i + 1), x + 4, y - 3)
  })

  if (props.solution) drawSolution(c, cell, props.solution)

  // Pins in their player's colour; a white outline reads on the dark ground, light colour or dark.
  for (const pin of props.otherPins ?? []) {
    circle(pin.at, Math.max(4, cell * 0.3))
    c.fillStyle = pin.colorHex
    c.fill()
    c.strokeStyle = 'rgba(255,255,255,0.6)'
    c.stroke()
  }

  for (const pin of props.pins) {
    circle(pin, Math.max(6, cell * 0.45))
    c.fillStyle = props.pinColorHex
    c.fill()
    c.strokeStyle = '#ffffff'
    c.lineWidth = 2
    c.stroke()
    c.lineWidth = 1
  }

  c.globalCompositeOperation = 'lighter'
  for (const spark of sparks) {
    const age = (now - spark.born) / spark.life
    const t = now - spark.born
    c.fillStyle = `hsla(${spark.hue}, 90%, 70%, ${1 - age})`
    c.beginPath()
    c.arc(spark.x + spark.vx * t, spark.y + spark.vy * t, 1 + 2.5 * (1 - age), 0, 2 * Math.PI)
    c.fill()
  }
  c.globalCompositeOperation = 'source-over'
}

/** Phase one: the circle around each clip's centre that a pin must land in. */
function drawTolerance(
  c: CanvasRenderingContext2D,
  cell: number,
  solution: EchoLocateSolution,
): void {
  const radius = solution.toleranceRadius
  if (radius === null) return

  solution.targets.forEach((target, clip) => {
    // The sounding clip's circle lights up.
    const on = lit('clip', clip)
    c.fillStyle = on ? 'rgba(52,211,153,0.35)' : 'rgba(52,211,153,0.15)'
    c.strokeStyle = on ? 'rgba(52,211,153,0.9)' : 'rgba(52,211,153,0.5)'
    c.beginPath()
    c.arc((target.col + 0.5) * cell, (target.row + 0.5) * cell, radius * cell, 0, 2 * Math.PI)
    c.fill()
    c.stroke()
  })
}

/** The clips green, the noises by their letter, and a dashed line from each linked pin. */
function drawSolution(
  c: CanvasRenderingContext2D,
  cell: number,
  solution: EchoLocateSolution,
): void {
  const centre = (v: number): number => (v + 0.5) * cell

  c.font = `700 ${letterSize(cell)}px system-ui`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  solution.noises.forEach((noise, place) => {
    // The sounding noise's letter turns white.
    c.fillStyle = lit('noise', place) ? '#ffffff' : 'rgba(248,113,113,0.9)'
    c.fillText(NOISE_LETTER[noise.kind], centre(noise.cell.col), centre(noise.cell.row))
  })

  c.fillStyle = 'rgba(52,211,153,0.9)'
  for (const target of solution.targets) {
    c.beginPath()
    c.arc(centre(target.col), centre(target.row), dotRadius(cell), 0, 2 * Math.PI)
    c.fill()
  }

  // Phase two has no circle to light: the sounding clip's dot gets a white ring.
  const sounding =
    props.playing?.kind === 'clip' ? solution.targets[props.playing.place] : undefined
  if (solution.toleranceRadius === null && sounding !== undefined) {
    c.beginPath()
    c.arc(centre(sounding.col), centre(sounding.row), dotRadius(cell) + 3, 0, 2 * Math.PI)
    c.strokeStyle = '#ffffff'
    c.lineWidth = 2
    c.stroke()
    c.lineWidth = 1
  }

  c.setLineDash([4, 4])
  c.strokeStyle = 'rgba(251,191,36,0.8)'
  for (const [pin, target] of props.links ?? []) {
    c.beginPath()
    c.moveTo(pin.x * cell, pin.y * cell)
    c.lineTo(centre(target.col), centre(target.row))
    c.stroke()
  }
  c.setLineDash([])
}

/** Resizing the backing store clears it, so every fit redraws. */
function fit(): void {
  const el = canvas.value
  if (!el) return

  const ratio = window.devicePixelRatio || 1
  size = el.getBoundingClientRect().width
  el.width = Math.round(size * ratio)
  el.height = Math.round(size * ratio)
  ctx?.setTransform(ratio, 0, 0, ratio, 0, 0)
  draw()
}

onMounted(() => {
  ctx = canvas.value?.getContext('2d') ?? null
  fit()

  if (typeof ResizeObserver === 'function' && canvas.value) {
    observer = new ResizeObserver(fit)
    observer.observe(canvas.value)
  }
})

onBeforeUnmount(() => {
  if (press !== null) clearTimeout(press.timer)
  observer?.disconnect()
  if (frame !== 0) cancelAnimationFrame(frame)
})

watch(
  [
    () => props.waves,
    () => props.rings,
    () => props.pins,
    () => props.pending,
    () => props.solution,
    () => props.otherPins,
    () => props.links,
    () => props.playing,
  ],
  () => {
    draw()
    animate()
  },
)
</script>

<template>
  <div class="relative">
    <canvas
      ref="canvas"
      role="img"
      aria-label="Sonarfeld"
      class="block aspect-square w-full rounded-lg select-none [-webkit-touch-callout:none]"
      :class="{ 'touch-none': interactive, 'cursor-pointer': overSound }"
      @click="onClick"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onCancel"
      @contextmenu.prevent
    />
    <p
      v-if="props.clips && props.waves.length === 0 && interactive"
      data-test="sonar-count"
      class="pointer-events-none absolute inset-0 flex items-center justify-center text-base text-white/70"
    >
      {{ props.clips === 1 ? '1 Spruch' : `${props.clips} Sprüche` }}
    </p>
    <ul
      v-if="props.solution"
      data-test="sonar-legend"
      aria-label="Legende"
      class="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-on-surface-variant"
    >
      <li v-for="(letter, kind) in NOISE_LETTER" :key="kind" class="whitespace-nowrap">
        <span class="font-bold text-red-400">{{ letter }}</span> {{ NOISE_NAME[kind] }}
      </li>
      <li class="flex items-center gap-1">
        <span aria-hidden="true" class="size-2.5 rounded-full bg-emerald-400" />
        Spruch
      </li>
      <li v-if="props.solution.toleranceRadius !== null" class="flex items-center gap-1">
        <span
          aria-hidden="true"
          class="size-3 rounded-full border border-emerald-400 bg-emerald-400/15"
        />
        Toleranzkreis
      </li>
    </ul>
    <p
      v-if="props.solution && props.listenable"
      data-test="sonar-listen-hint"
      class="mt-1 text-center text-sm text-on-surface-variant"
    >
      {{
        props.solution.toleranceRadius === null
          ? 'Klick auf Spruch oder Buchstabe: anhören'
          : 'Klick auf Toleranzkreis oder Buchstabe: anhören'
      }}
    </p>
  </div>
</template>
