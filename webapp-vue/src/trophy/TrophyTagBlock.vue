<script setup lang="ts">
/** The offer to paint a tag for the engraved trophy, and the tag once there is one. */
import { nextTick, onMounted, ref, shallowRef, useTemplateRef, type Component } from 'vue'
import { deleteTrophyTag, getTrophyTag, putTrophyTag } from '@/api/trophyTag'
import type { TagDrawing } from '@/api/types'
import { saveErrorMessage } from '@/profile/saveError'
import ActionButton from '@/ui/ActionButton.vue'
import SectionCard from '@/ui/SectionCard.vue'
import { useAction } from '@/ui/useAction'
import TagPreview from './TagPreview.vue'

const props = defineProps<{ slug: string }>()

const tag = ref<TagDrawing | null>(null)
/** Only `ready` offers the editor: before that, saving would overwrite a tag nobody has seen. */
const state = ref<'loading' | 'failed' | 'ready'>('loading')
const editing = ref(false)
/** Loaded on the first click: `three` is only for whoever paints. */
const TagEditor = shallowRef<Component | null>(null)
const {
  busy: opening,
  error: openError,
  run: open,
} = useAction(() => 'Der Pokal lässt sich hier nicht anzeigen. Lade die Seite neu.')
const { busy, error, run } = useAction(saveErrorMessage)
/** The error belongs to this opening of the editor, not to an earlier one. */
const tried = ref(false)

async function load(): Promise<void> {
  state.value = 'loading'
  try {
    tag.value = (await getTrophyTag(props.slug)) ?? null
    state.value = 'ready'
  } catch (e) {
    console.error('could not load the trophy tag', e)
    state.value = 'failed'
  }
}

onMounted(load)

function edit(): Promise<void> {
  tried.value = false
  return open(async () => {
    TagEditor.value ??= (await import('./TagEditor.vue')).default
    // Building the trophy blocks the page: let the spinner reach the screen first.
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)))
    editing.value = true
  })
}

const editButton = useTemplateRef<InstanceType<typeof ActionButton>>('editButton')

/** The focus goes back here by hand: disabled while loading, the button had lost it. */
async function close(): Promise<void> {
  editing.value = false
  await nextTick()
  editButton.value?.$el.focus()
}

function save(drawing: TagDrawing | null): Promise<void> {
  tried.value = true
  return run(async () => {
    if (drawing) await putTrophyTag(props.slug, drawing)
    else await deleteTrophyTag(props.slug)

    tag.value = drawing
    await close()
  })
}
</script>

<template>
  <SectionCard title="Schablone für den Pokal">
    <p class="text-sm text-on-surface-variant">
      Wer gewinnt, graviert seinen Tag in den Pokal. Freihand geht immer. Keine Lust darauf? Mal
      deinen Tag hier auf, dann gibt es eine Schablone zum Nachfräsen.
    </p>

    <template v-if="state === 'ready'">
      <TagPreview v-if="tag" :drawing="tag" class="mt-4" />
      <div class="mt-4 flex justify-end">
        <ActionButton
          ref="editButton"
          data-test="tag-edit"
          class="min-h-11"
          :busy="opening"
          @click="edit"
        >
          {{ tag ? 'Tag ändern' : 'Tag malen' }}
        </ActionButton>
      </div>
      <p v-if="openError" role="alert" class="mt-2 text-sm text-error">{{ openError }}</p>
    </template>
    <template v-else-if="state === 'failed'">
      <p class="mt-4 text-sm text-error">Dein Tag konnte nicht geladen werden.</p>
      <div class="mt-3 flex justify-end">
        <ActionButton data-test="tag-retry" class="min-h-11" @click="load">
          Nochmal versuchen
        </ActionButton>
      </div>
    </template>

    <component
      :is="TagEditor"
      v-if="editing"
      :drawing="tag"
      :busy="busy"
      :error="tried ? error : null"
      @save="save"
      @close="close"
    />
  </SectionCard>
</template>
