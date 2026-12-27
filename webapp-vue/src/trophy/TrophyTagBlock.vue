<script setup lang="ts">
/** The offer to paint a tag for the engraved trophy, and the tag once there is one. */
import { onMounted, ref } from 'vue'
import { deleteTrophyTag, getTrophyTag, putTrophyTag } from '@/api/trophyTag'
import type { TagDrawing } from '@/api/types'
import { saveErrorMessage } from '@/profile/saveError'
import ActionButton from '@/ui/ActionButton.vue'
import { asyncPart } from '@/ui/asyncPart'
import { useAction } from '@/ui/useAction'
import TagPreview from './TagPreview.vue'

// Async: `three` should load only for whoever paints.
const TagEditor = asyncPart(
  () => import('./TagEditor.vue'),
  'Der Pokal lässt sich hier nicht anzeigen. Lade die Seite neu.',
)

const props = defineProps<{ slug: string }>()

const tag = ref<TagDrawing | null>(null)
/** Only `ready` offers the editor: before that, saving would overwrite a tag nobody has seen. */
const state = ref<'loading' | 'failed' | 'ready'>('loading')
const editing = ref(false)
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

function edit(): void {
  tried.value = false
  editing.value = true
}

function save(drawing: TagDrawing | null): Promise<void> {
  tried.value = true
  return run(async () => {
    if (drawing) await putTrophyTag(props.slug, drawing)
    else await deleteTrophyTag(props.slug)

    tag.value = drawing
    editing.value = false
  })
}
</script>

<template>
  <section class="rounded border border-outline p-4">
    <h2 class="mb-1 text-lg font-semibold">Schablone für den Pokal</h2>
    <p class="text-sm text-on-surface-variant">
      Wer gewinnt, graviert seinen Tag in den Pokal. Freihand geht immer. Keine Lust darauf? Mal
      deinen Tag hier auf, dann gibt es eine Schablone zum Nachfräsen.
    </p>

    <template v-if="state === 'ready'">
      <TagPreview v-if="tag" :drawing="tag" class="mt-4" />
      <ActionButton data-test="tag-edit" class="mt-4" @click="edit">
        {{ tag ? 'Tag ändern' : 'Tag malen' }}
      </ActionButton>
    </template>
    <template v-else-if="state === 'failed'">
      <p class="mt-4 text-sm text-error">Dein Tag konnte nicht geladen werden.</p>
      <ActionButton data-test="tag-retry" class="mt-2" @click="load"
        >Nochmal versuchen</ActionButton
      >
    </template>

    <TagEditor
      v-if="editing"
      :drawing="tag"
      :busy="busy"
      :error="tried ? error : null"
      @save="save"
      @close="editing = false"
    />
  </section>
</template>
