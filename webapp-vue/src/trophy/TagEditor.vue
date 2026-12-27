<script setup lang="ts">
/**
 * Paint the own tag on the trophy, full screen: within the page a painting finger would block
 * scrolling. Knows strokes, not the server; whoever opens it stores what `save` hands over.
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { onKeyStroke, useEventListener, useMediaQuery, useScrollLock } from '@vueuse/core'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import ActionButton from '@/ui/ActionButton.vue'
import type { TagDrawing } from '@/api/types'
import { analyse } from './analysis'
import type { Point } from './field'
import { startMovement, usageOf, type Movement } from './strokes'
import TrophyScene from './TrophyScene.vue'

const props = defineProps<{ drawing: TagDrawing | null; busy: boolean; error: string | null }>()
const emit = defineEmits<{
  /** `null`: nothing is drawn, the tag is to go. */
  save: [TagDrawing | null]
  close: []
}>()

type Strokes = readonly number[][]

const stored: Strokes = props.drawing?.strokes ?? []
/** All finished strokes; replaced, never changed, so the history can keep the old ones. */
const strokes = shallowRef<Strokes>(stored)
/** What was there before each movement and each „Leeren“. */
const history = shallowRef<readonly Strokes[]>([])
/** What the finger on the screen is drawing. */
const live = shallowRef<Strokes>([])
let movement: Movement | null = null
/** The last movement ran into the budget. */
const full = ref(false)

const shown = computed(() => [...strokes.value, ...live.value])
/** Per finished stroke, not per point: too slow for that. */
const analysis = computed(() => analyse(strokes.value))
const changed = computed(
  () => live.value.length > 0 || JSON.stringify(strokes.value) !== JSON.stringify(stored),
)

function paint(point: Point): void {
  // What is being saved is on its way; a stroke now would vanish with the editor.
  if (props.busy) return
  movement ??= startMovement(usageOf(strokes.value))
  const outcome = movement.add(point)
  if (outcome === 'full') full.value = true
  if (outcome === 'kept') live.value = movement.strokes.map((s) => [...s])
}

function finish(): void {
  if (live.value.length > 0) replace(shown.value)
  drop()
}

function discard(): void {
  full.value = false
  drop()
}

function drop(): void {
  movement = null
  live.value = []
}

function replace(next: Strokes): void {
  history.value = [...history.value, strokes.value]
  strokes.value = next
}

function clear(): void {
  drop()
  full.value = false
  replace([])
}

function undo(): void {
  drop()
  full.value = false
  strokes.value = history.value.at(-1) ?? []
  history.value = history.value.slice(0, -1)
}

function save(): void {
  // Another finger may still be painting.
  finish()
  const drawn = strokes.value.map((s) => [...s])
  emit('save', drawn.length ? { version: 1, strokes: drawn, webs: analysis.value.webs } : null)
}

const mayGo = (): boolean => !changed.value || window.confirm('Deinen Tag verwerfen?')

function close(): void {
  if (mayGo()) emit('close')
}

onKeyStroke('Escape', close)
onBeforeRouteLeave(mayGo)
// From one community's profile to another's the page stays the same.
onBeforeRouteUpdate(mayGo)
// A reload asks in the browser's own words.
useEventListener(window, 'beforeunload', (e) => {
  if (changed.value) e.preventDefault()
})

const withMouse = useMediaQuery('(pointer: fine)')
const scene = useTemplateRef<InstanceType<typeof TrophyScene>>('scene')
const dialog = useTemplateRef<HTMLElement>('dialog')

// The page behind: neither scrolled nor reached by Tab or a screen reader.
const locked = useScrollLock(document.body)
const page = document.getElementById('app')
const opener = document.activeElement

onMounted(() => {
  locked.value = true
  if (page) page.inert = true
  dialog.value?.focus()
})

onBeforeUnmount(() => {
  locked.value = false
  if (page) page.inert = false
  if (opener instanceof HTMLElement) opener.focus()
})
</script>

<template>
  <Teleport to="body">
    <!-- touch-none on all of it: a drag down beside the canvas would pull to refresh. -->
    <div
      ref="dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Dein Tag auf dem Pokal"
      tabindex="-1"
      class="fixed inset-0 z-40 flex h-dvh touch-none flex-col bg-surface pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-on-surface outline-none"
    >
      <div class="flex items-center justify-between gap-2 p-2">
        <button type="button" class="min-h-11 cursor-pointer px-3" @click="close">Abbrechen</button>
        <ActionButton class="min-h-11" :busy="props.busy" @click="save">Speichern</ActionButton>
      </div>
      <p v-if="props.error" role="alert" class="px-4 pb-2 text-center text-sm text-error">
        {{ props.error }}
      </p>

      <div class="min-h-0 flex-1">
        <TrophyScene
          ref="scene"
          :strokes="shown"
          :webs="analysis.webs"
          :narrow="analysis.narrow"
          @paint="paint"
          @finish="finish"
          @discard="discard"
        />
      </div>

      <!-- Two lines are kept free, so that a warning does not shift the trophy under the finger. -->
      <div class="min-h-14 px-4 pt-2 text-center text-sm" aria-live="polite">
        <p v-if="full" class="text-error">Mehr passt nicht auf den Tag.</p>
        <p v-else-if="analysis.narrow.length" class="text-error">
          Rote Stellen sind sehr schmal und könnten in der Schablone brechen.
        </p>
        <p v-else class="text-on-surface-variant">
          {{
            withMouse
              ? 'Ziehen malt, Scrollen schiebt, Strg/⌘ + Scrollen zoomt.'
              : 'Ein Finger malt, zwei schieben und zoomen.'
          }}
        </p>
      </div>
      <div class="flex justify-center gap-1 p-2 text-sm">
        <button
          type="button"
          :disabled="props.busy || history.length === 0"
          class="min-h-11 cursor-pointer px-3 disabled:cursor-not-allowed disabled:text-on-surface/40"
          @click="undo"
        >
          Rückgängig
        </button>
        <button
          type="button"
          :disabled="props.busy || shown.length === 0"
          class="min-h-11 cursor-pointer px-3 disabled:cursor-not-allowed disabled:text-on-surface/40"
          @click="clear"
        >
          Leeren
        </button>
        <button type="button" class="min-h-11 cursor-pointer px-3" @click="scene?.resetView()">
          Ansicht zurücksetzen
        </button>
      </div>
    </div>
  </Teleport>
</template>
