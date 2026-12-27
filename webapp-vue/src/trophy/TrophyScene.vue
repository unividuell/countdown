<script setup lang="ts">
// The trophy in 3D, seen from above, with the member's tag on it. Renders on input only, no
// animation loop. Which finger does what: `gestures.ts`; how the camera follows: `view.ts`.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ACESFilmicToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  Vector2,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Point } from './field'
import { createGestures } from './gestures'
import { buildTrophy } from './model/trophy'
import { createTagLayer } from './tagLayer'
import { cameraAt, FOV, moved, onFace, resized, startView, zoomed, type View } from './view'

const props = defineProps<{
  strokes: readonly number[][]
  webs: readonly number[][]
  /** Centres of the cells to mark as too thin. */
  narrow: readonly Point[]
}>()
const emit = defineEmits<{
  /** In field units, also outside the field. */
  paint: [Point]
  finish: []
  discard: []
}>()
defineExpose({ resetView })

const host = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
/** No WebGL on this device: a sentence stands in for the canvas. */
const unsupported = ref(false)

const scene = new Scene()
const eye = new PerspectiveCamera(FOV, 1, 10, 2000)
const raycaster = new Raycaster()
let renderer: WebGLRenderer | null = null
let trophy: ReturnType<typeof buildTrophy> | null = null
let layer: ReturnType<typeof createTagLayer> | null = null
let room: WebGLRenderTarget | null = null
let view: View = startView(1)

// Straight down, outward is up on the screen.
eye.rotation.x = -Math.PI / 2
// The room is made to be seen from the side, a little from above: turned along, its lamps light the
// face. Head-on it mirrors them, so they are dimmed, or the bronze turns to cream.
scene.environmentRotation.x = 0.6 - Math.PI / 2
scene.environmentIntensity = 0.28

let frame = 0
let stale = true

/** One frame per screen refresh, however many points a finger reports in between. */
function render(): void {
  if (!renderer || frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    if (stale) layer!.draw(props)
    stale = false

    renderer!.render(scene, eye)
  })
}

function look(next: View): void {
  view = next
  eye.position.copy(cameraAt(view))
  // At once: the next pointer event casts its ray before a frame is drawn.
  eye.updateMatrixWorld()
  render()
}

function resetView(): void {
  look(startView(eye.aspect))
}

function fieldPoint(clientX: number, clientY: number): Point | null {
  const rect = canvas.value!.getBoundingClientRect()
  const ndc = new Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  )
  raycaster.setFromCamera(ndc, eye)
  return onFace(raycaster.ray.origin, raycaster.ray.direction)
}

// --- Gestures ---------------------------------------------------------------

const gestures = createGestures({
  paint(x, y) {
    const point = fieldPoint(x, y)
    if (point) emit('paint', point)
  },
  finish: () => emit('finish'),
  discard: () => emit('discard'),
  move: (dx, dy) => look(moved(view, dx, dy, canvas.value!.clientHeight)),
  zoom: (factor, x, y) => look(zoomed(view, factor, fieldPoint(x, y))),
})

function pointerOf(e: PointerEvent) {
  return { id: e.pointerId, x: e.clientX, y: e.clientY, button: e.button, at: e.timeStamp }
}

function onDown(e: PointerEvent): void {
  try {
    canvas.value!.setPointerCapture(e.pointerId)
  } catch {
    // Untracked pointer: dragging degrades at the edges, nothing else.
  }
  gestures.down(pointerOf(e))
}

function onHidden(): void {
  if (document.hidden) gestures.reset()
}

// --- Lifecycle --------------------------------------------------------------

let resize: ResizeObserver | null = null

/** Asks the browser to give a lost context back. */
function keepContext(e: Event): void {
  e.preventDefault()
}

/** The surroundings the metal mirrors. Lives on the GPU only, so a lost context takes it along. */
function furnish(): void {
  const generator = new PMREMGenerator(renderer!)
  const furniture = new RoomEnvironment()
  room?.dispose()
  room = generator.fromScene(furniture, 0.03)
  scene.environment = room.texture
  furniture.dispose()
  generator.dispose()
}

function onRestored(): void {
  furnish()
  render()
}

onMounted(() => {
  try {
    renderer = new WebGLRenderer({ canvas: canvas.value!, antialias: true, alpha: true })
  } catch {
    // Three.js has logged why.
    unsupported.value = true
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  // After Three.js's own listeners: on restore it rebuilds its GL state before we draw.
  canvas.value!.addEventListener('webglcontextlost', keepContext)
  canvas.value!.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', onHidden)

  furnish()
  trophy = buildTrophy()
  layer = createTagLayer()
  scene.add(trophy.group, layer.mesh)

  resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host.value!
    if (!w || !h) return
    renderer!.setSize(w, h, false)
    eye.aspect = w / h
    eye.updateProjectionMatrix()
    look(resized(view, eye.aspect))
  })
  resize.observe(host.value!)
})

onBeforeUnmount(() => {
  resize?.disconnect()
  cancelAnimationFrame(frame)
  document.removeEventListener('visibilitychange', onHidden)
  canvas.value?.removeEventListener('webglcontextlost', keepContext)
  canvas.value?.removeEventListener('webglcontextrestored', onRestored)

  // Before the renderer goes: their dispose events are what free its GPU buffers.
  trophy?.dispose()
  layer?.dispose()
  room?.dispose()

  renderer?.dispose()
  // Contexts are a per-page budget: release it now.
  renderer?.forceContextLoss()
  renderer = null
})

watch(
  () => [props.strokes, props.webs, props.narrow],
  () => {
    stale = true
    render()
  },
)
</script>

<template>
  <div ref="host" class="h-full w-full">
    <p v-if="unsupported" class="grid h-full place-items-center p-4 text-center text-sm">
      Dein Gerät kann die 3D-Ansicht nicht zeigen.
    </p>
    <canvas
      v-else
      ref="canvas"
      class="block h-full w-full cursor-crosshair touch-none select-none [-webkit-touch-callout:none]"
      @pointerdown="onDown"
      @pointermove="gestures.move(pointerOf($event))"
      @pointerup="gestures.up($event.pointerId)"
      @pointercancel="gestures.reset()"
      @wheel.prevent="gestures.wheel"
      @contextmenu.prevent
    />
  </div>
</template>
