<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { DateTime } from 'luxon'
import { updateCommunity, archiveEdition } from '@/api/communities'
import { listGames, saveGameWeights } from '@/api/games'
import type { GameEntry, GameWeight } from '@/api/types'
import GameWeights from '@/communities/GameWeights.vue'
import { useCommunityContext } from '@/communities/context'
import { useAdminGuard } from '@/communities/useAdminGuard'
import { communityPath } from '@/communities/routes'
import EditionCalendar from '@/communities/edition/EditionCalendar.vue'
import { saveErrorMessage } from '@/profile/saveError'
import ActionButton from '@/ui/ActionButton.vue'
import SectionCard from '@/ui/SectionCard.vue'
import { useAction } from '@/ui/useAction'
import {
  MAX_CALENDAR_ROUNDS,
  calendarSpan,
  editionCells,
  frozenSince,
} from '@/communities/edition/editionGrid'

useAdminGuard()
const { community, refresh } = useCommunityContext()
const slug = community.value.slug
const name = ref('')
const { busy: saving, error, run: runSave } = useAction(saveErrorMessage)
const {
  busy: archiving,
  error: archiveError,
  run: runArchive,
} = useAction(() => 'Beenden fehlgeschlagen.')

const games = ref<GameEntry[]>([])
const weights = ref<Record<string, GameWeight>>({})
const allOff = ref(false)
const {
  busy: savingWeights,
  error: weightsError,
  run: runSaveWeights,
} = useAction(saveErrorMessage)

const edition = computed(() => community.value.edition)
const start = computed(() => {
  const e = edition.value
  if (!e) return ''

  return DateTime.fromISO(e.targetAt, { zone: e.targetTimezone })
    .setLocale('de')
    .toFormat('EEE, d. MMM yyyy, HH:mm')
})
const shape = computed(() => {
  const e = edition.value
  if (!e) return null

  return {
    targetAt: e.targetAt,
    zone: e.targetTimezone,
    gamesFromRound: e.gamesFromRound,
    gamesUntilRound: e.gamesUntilRound,
    phaseTwoStartRound: e.phaseTwoStartRound,
  }
})
const cells = computed(() => {
  const s = shape.value
  if (!s || calendarSpan(s) > MAX_CALENDAR_ROUNDS) return []

  return editionCells(s, DateTime.now())
})
const frozenNote = computed(() => {
  const s = shape.value
  if (!s) return ''

  const at = frozenSince(s.targetAt, s.zone, s.gamesFromRound)
  const when = at.setLocale('de').toFormat('EEE, d. MMM yyyy HH:mm')

  return `Ziel und Zeitzone sind ${at <= DateTime.now() ? 'seit' : 'ab'} ${when} fest.`
})

// The name field follows the context, e.g. after a refresh.
watch(
  () => community.value.name,
  (n) => (name.value = n),
  { immediate: true },
)

onMounted(async () => {
  const list = await listGames(slug)
  games.value = list
  weights.value = Object.fromEntries(list.map((g) => [g.id, g.weight]))
})

function save(): Promise<void> {
  return runSave(async () => {
    await updateCommunity(slug, name.value.trim())
    await refresh()
  })
}
async function saveWeights(): Promise<void> {
  allOff.value = games.value.every((g) => weights.value[g.id] === 'OFF')
  if (allOff.value) return

  await runSaveWeights(() => saveGameWeights(slug, weights.value))
}
// Ends the run for good: the server keeps the final standings and deletes every round.
async function archive(): Promise<void> {
  const e = edition.value
  if (!e) return

  const title = e.label ?? community.value.name
  const question = `Edition „${title}“ beenden? Alle Runden, Tipps und Spieldaten werden gelöscht. Nur die Endrangliste bleibt.`
  if (!window.confirm(question)) return

  await runArchive(async () => {
    await archiveEdition(slug)
    await refresh()
  })
}

/** A link that stands among buttons: `ActionButton`'s frame and height. */
const LINK =
  'inline-flex min-h-11 items-center rounded border px-3 py-1.5 hover:bg-surface-container-highest'
</script>

<template>
  <section class="mx-auto sm:max-w-md space-y-6 py-8">
    <h1 class="text-xl font-semibold">Einstellungen</h1>
    <SectionCard title="Spielgemeinschaft">
      <form class="space-y-3" @submit.prevent="save">
        <label class="block text-sm"
          >Name<input
            v-model="name"
            class="mt-1 w-full rounded border px-3 py-1.5"
            minlength="3"
            maxlength="50"
        /></label>
        <p class="text-xs text-on-surface-variant">
          URL-Slug <code>{{ communityPath(slug) }}</code> ist unveränderlich.
        </p>
        <div class="flex justify-end">
          <ActionButton type="submit" data-test="save-name" class="min-h-11" :busy="saving">
            Speichern
          </ActionButton>
        </div>
        <p v-if="error" class="text-sm text-error">{{ error }}</p>
      </form>
    </SectionCard>

    <SectionCard v-if="games.length" title="Spiele">
      <form data-test="game-weights" class="space-y-3" @submit.prevent="saveWeights">
        <GameWeights v-model="weights" :games="games" />
        <p class="text-xs text-on-surface-variant">Gilt ab der nächsten angekündigten Runde.</p>
        <div class="flex justify-end">
          <ActionButton
            type="submit"
            data-test="save-weights"
            class="min-h-11"
            :busy="savingWeights"
          >
            Speichern
          </ActionButton>
        </div>
        <p v-if="allOff" class="text-sm text-error">Mindestens ein Spiel muss an bleiben.</p>
        <p v-else-if="weightsError" class="text-sm text-error">{{ weightsError }}</p>
      </form>
    </SectionCard>

    <SectionCard title="Edition">
      <div v-if="edition" class="space-y-3">
        <p data-test="edition-title" class="text-sm">{{ edition.label ?? community.name }}</p>
        <p data-test="edition-start" class="text-sm text-on-surface-variant">{{ start }}</p>
        <EditionCalendar :cells="cells" />
        <p data-test="edition-frozen-since" class="text-xs text-on-surface-variant">
          {{ frozenNote }}
        </p>
        <div class="flex flex-wrap justify-end gap-2">
          <ActionButton
            data-test="archive-edition"
            class="min-h-11 text-error"
            :busy="archiving"
            @click="archive"
          >
            Edition beenden
          </ActionButton>
          <RouterLink :to="communityPath(slug, 'edition')" :class="LINK"
            >Edition bearbeiten</RouterLink
          >
        </div>
        <p v-if="archiveError" class="text-sm text-error">{{ archiveError }}</p>
      </div>
      <div v-else>
        <p class="text-sm text-on-surface-variant">Kein Lauf aktiv.</p>
        <div class="mt-3 flex justify-end">
          <RouterLink :to="communityPath(slug, 'edition')" :class="LINK"
            >Edition erzeugen</RouterLink
          >
        </div>
      </div>
    </SectionCard>
  </section>
</template>
