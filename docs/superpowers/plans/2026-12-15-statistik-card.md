# Statistics Card (Game Shares) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A statistics card showing how often each game came up in the running edition, as a
labelled donut, in a swipeable carousel under the running round (and alone under the closing poster).

**Architecture:** Backend: the `game` module exposes a `PlayedGamesQuery`; a new `statistics` module
owns `GET /api/communities/{slug}/statistics/games` (access as the countdown). Frontend: a chart base
in `ui/chart/` (d3-shape for geometry, own SVG, chart colour roles in their own theme file), a
`GameSharesCard`, a generic `CardCarousel` (CSS scroll-snap, dots only), wired into the community
page and the card lab.

**Tech Stack:** Kotlin · Spring Boot · Spring Modulith · Spring Data JDBC · kotest/mockk/MockMvc ·
Vue 3 · TypeScript · Tailwind v4 · d3-shape · Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-statistik-card-design.md`
**Spike (look & numbers):** `.local/artifacts/statistik-card.html` (gitignored, this worktree only),
published as the artifact „Statistik-Card Spike“.

## Global Constraints

- Counting: rounds of the active edition with a `game.round_games` row, `gamesFromRound ≤ n ≤
  min(current round, gamesUntilRound)`. The running round counts; round `n + 1` never.
- Access: active members and super-admin; anything else 404 (no leak between unknown and forbidden).
- No active edition → `[]`. A game no longer in the catalogue → `displayName = id`.
- Donut: largest first from 12 o'clock clockwise, ties by display name (`localeCompare(…, 'de')`);
  one tone; `padAngle` 0.018 rad; `cornerRadius` 3; inner radius 0.42 R.
- Slice label: full display name along the radius, 12 px, else 11, else 10, else none. Fits when
  `(endAngle − startAngle − padAngle) · (inner + R) / 2 ≥ fs + 2` and
  `name.length · fs · 0.6 ≤ R − inner − 8`. Rotation `a < 180 ? a − 90 : a + 90` (a = mid angle in
  degrees, 0 = 12 o'clock).
- Centre: selected name at `min(26, inner · 1.75 / (name.length · 0.55))` px bold, below it
  `„{n} von {total}“` at 13 px. Initially the largest slice is selected.
- Card head: „Bisher gespielt“ left, „{total} Runden“ / „1 Runde“ right.
- Carousel: native `scroll-snap-type: x mandatory`; navigation by dots only, no arrows; dots at the
  card's bottom, 44 px hit area each; a single card shows no dots.
- Colours: every colour value is defined once, centrally, in a theme file; components name roles.
  Chart roles live in `webapp-vue/src/ui/chart/chart.css`.
- Code, comments, commits English; user-facing German uses `„…“`. Kotlin: named arguments from two
  arguments on (`kotlin.md`).
- Statistics live in their own module and URL space, never under `games`.

## Review Focus

- The target passes while the page is open: the stage flips to `no-game`, the carousel must give way
  to the poster + statistics slot without a stale countdown item (Task 6 test).
- An early edition: 1–3 counted rounds, 1–3 slices, one may be the whole circle — `d3.arc` with a
  single 360° slice and `padAngle` must still draw, label still placed (Task 3 test).
- A game removed from the catalogue but with rounds: shown by id, not dropped, not a crash (Task 1 test).
- S5/S6 statistics answer `[]` (edition never had a game): the reserved square collapses, history
  stays (Task 6 test).
- Dark mode: slice ink on `chart-mark` and on `chart-mark-selected` readable in both schemes — checked
  in the browser in Task 8.

---

### Task 1: `PlayedGamesQuery` in the `game` module

**Files:**
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/game/PlayedGamesQuery.kt`
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/game/internal/PlayedGamesService.kt`
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/game/internal/RoundGameRepository.kt`
- Test: `core/src/test/kotlin/org/unividuell/countdown/core/game/PlayedGamesQueryTest.kt`

**Interfaces:**
- Produces:
  ```kotlin
  /** How often each game came up in [edition] up to and including [upToRound]. */
  interface PlayedGamesQuery {
      fun playedGames(edition: CommunityEdition, upToRound: Int): List<PlayedGame>
  }
  data class PlayedGame(val id: String, val displayName: String, val rounds: Int)
  ```
- Repository: `fun countByGameType(editionId: UUID, notOlderThan: Int, notNewerThan: Int): List<GameTypeCount>`
  with `data class GameTypeCount(val gameType: String, val rounds: Int)` (internal), one
  `SELECT game_type, COUNT(*) AS rounds … GROUP BY game_type`.

- [ ] **Step 1: Write the failing test** (`@SpringBootTest @Transactional`, Testcontainers, set up an
  edition with `anEdition(gamesFromRound = -30, gamesUntilRound = 0)` and rows via
  `RoundGameStore.announce`, as `RoundGameRepositoryTest` does)
  - `counts each game up to and including the given round`: rows −5 `guess-hue`, −4 `mix-color`,
    −3 `guess-hue`, −2 `mix-color`; `playedGames(edition, upToRound = -3)` shouldContainExactlyInAnyOrder
    `PlayedGame("guess-hue", "Farbgespür", 2), PlayedGame("mix-color", "Mische", 1)`.
  - `leaves out rounds outside the game window`: a row at −31 is not counted.
  - `names a game no longer in the catalogue by its id`: row with `gameType = "retired-game"` →
    `PlayedGame("retired-game", "retired-game", 1)`.
  - `is empty for an edition without rows`.
- [ ] **Step 2: Run, expect FAIL** — `cd core && ./mvnw test -Dtest=PlayedGamesQueryTest` (compile error).
- [ ] **Step 3: Implement** the repository query and `PlayedGamesService : PlayedGamesQuery`
  (`@Service @Transactional(readOnly = true)`), `notNewerThan = minOf(upToRound, edition.gamesUntilRound)`,
  `displayName = catalog.handle(id)?.displayName ?: id`.
- [ ] **Step 4: Run, expect PASS** — same command; then `-Dtest=ModularityTests`.
- [ ] **Step 5: Commit** — `Expose played games per edition`.

### Task 2: `statistics` module and endpoint

**Files:**
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/statistics/internal/StatisticsController.kt`
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/statistics/internal/StatisticsService.kt`
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/statistics/internal/StatisticsDtos.kt`
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/statistics/internal/StatisticsExceptions.kt`
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/statistics/internal/StatisticsExceptionHandler.kt`
- Test: `core/src/test/kotlin/org/unividuell/countdown/core/statistics/StatisticsServiceTest.kt`
- Test: `core/src/test/kotlin/org/unividuell/countdown/core/statistics/StatisticsControllerTest.kt`

Mirror the `countdown` module: `CountdownService.forSlug` (access), `CountdownExceptionHandler` (404),
`CountdownControllerTest` (MockMvc with `principalFor()`).

**Interfaces:**
- Consumes: `PlayedGamesQuery` (Task 1), `CommunityQuery`, `MembershipQuery`, `CountdownEngine`, `Clock`.
- Produces: `GET /api/communities/{slug}/statistics/games` → `200 [{"id","displayName","rounds"}]`;
  `StatisticsService.gameShares(slug: String, userId: UUID, isSuperAdmin: Boolean): List<GameShareResponse>`;
  `data class GameShareResponse(val id: String, val displayName: String, val rounds: Int)`;
  `StatisticsAccessDeniedException` → 404.

- [ ] **Step 1: Write the failing tests**
  - Service: `404s a non-member`; `lets a super-admin in`; `is empty without an active edition`
    (community without edition); `counts the running round but not the next one`: edition with
    `targetAt = clock.instant() + 10 days` (running round −9), rows at −10, −9, −8 → total rounds 2,
    −8 missing.
  - Controller: `GET statistics games returns the shares` (`$[0].id`, `$[0].displayName`,
    `$[0].rounds`); `404s a non-member`.
- [ ] **Step 2: Run, expect FAIL** — `./mvnw test -Dtest='Statistics*Test'`.
- [ ] **Step 3: Implement** service (round via `engine.roundAt(now, targetAt, zone)`), controller,
  handler (`basePackages = ["org.unividuell.countdown.core.statistics.internal"]`).
- [ ] **Step 4: Run, expect PASS**, then `-Dtest=ModularityTests`.
- [ ] **Step 5: Commit** — `Add statistics module with game shares`.

### Task 3: Chart base `ui/chart/`

**Files:**
- Modify: `webapp-vue/package.json` (`pnpm -C webapp-vue add d3-shape` and `add -D @types/d3-shape`)
- Create: `webapp-vue/src/ui/chart/chart.css`
- Modify: `webapp-vue/src/assets/main.css` (import, base tokens)
- Create: `webapp-vue/src/ui/chart/donut.ts`
- Create: `webapp-vue/src/ui/chart/DonutChart.vue`
- Test: `webapp-vue/src/ui/chart/__tests__/donut.spec.ts`, `webapp-vue/src/ui/chart/__tests__/DonutChart.spec.ts`
- Modify: `.claude/guidelines/frontend.md` (colour rule)

**Interfaces:**
- Produces:
  ```ts
  export interface DonutSlice { key: string; label: string; value: number }
  export interface DonutGeometry { key: string; label: string; value: number; path: string;
    labelAt: { x: number; y: number; rotate: number; fontSize: number } | null }
  /** Sorted (value desc, label 'de'), laid out around (0,0) for outer radius r. */
  export function layoutDonut(slices: DonutSlice[], r: number): { inner: number; arcs: DonutGeometry[] }
  ```
  `DonutChart.vue`: props `slices: DonutSlice[]`, `selected: string | null`; emits
  `select: [key: string]`; default slot = centre content, given `{ inner: number }`. Measures itself
  with `useElementSize`; `role="img"`, `aria-label` from a prop `label: string`.
- CSS roles in `chart.css` (`@theme`): `--color-chart-mark`, `--color-on-chart-mark`,
  `--color-chart-mark-selected`, `--color-on-chart-mark-selected`.

- [ ] **Step 1: Write the failing tests**
  - `donut.spec.ts`: `orders largest first, ties by name` (input values 3/5/5 → keys by expected
    order); `labels a slice in 12px when it fits`; `steps down to 10px for a long name in a thin slice`;
    `drops the label when even 10px does not fit`; `flips labels on the left half` (rotate for a slice
    centred at 270° is 360, at 90° is 0); `draws a single slice as a full ring` (path non-empty, label
    present); `inner is 0.42 r`.
  - `DonutChart.spec.ts`: `emits select with the slice key on tap`; `marks the selected slice`
    (`data-selected`); `renders the centre slot`.
- [ ] **Step 2: Run, expect FAIL** — `pnpm -C webapp-vue test src/ui/chart`.
- [ ] **Step 3: Implement** `layoutDonut` with `d3-shape` `pie().sort(null).padAngle(0.018)` and
  `arc().innerRadius(0.42r).outerRadius(r).cornerRadius(3)`; label fit and rotation per Global
  Constraints. `DonutChart.vue` renders paths in `fill-chart-mark` / `fill-chart-mark-selected`,
  labels in the matching `on-` role.
- [ ] **Step 4: Colours.** In `main.css` `@theme` extract `--color-race-blue: #0e3b9d` and
  `--color-race-blue-light: #92b7fe`; `--color-primary` and `--color-board-phase-one` use them.
  `@import '../ui/chart/chart.css';` after `tailwindcss`. `chart.css`:
  `chart-mark: light-dark(var(--color-race-blue-light), var(--color-race-blue))`,
  `chart-mark-selected: light-dark(var(--color-fuchsia-300), var(--color-fuchsia-800))`,
  both `on-` roles `var(--color-inverse-surface)` (the card's own ground as ink). No literal colour in
  `chart.css`.
- [ ] **Step 5: Rewrite the rule** in `frontend.md`: colours are M3 roles defined centrally in theme
  files (`main.css`, `ui/chart/chart.css`); each colour value is written exactly once; a role refers
  to a shared value by `var()`.
- [ ] **Step 6: Run** `pnpm -C webapp-vue test src/ui/chart`, `pnpm -C webapp-vue exec vue-tsc -b`,
  `pnpm -C webapp-vue lint` (check output for `warning`) — PASS.
- [ ] **Step 7: Commit** — `Add donut chart base on d3-shape`.

### Task 4: `GameSharesCard` and its data

**Files:**
- Create: `webapp-vue/src/api/statistics.ts`; Modify: `webapp-vue/src/api/types.ts`
- Create: `webapp-vue/src/statistics/GameSharesCard.vue`
- Create: `webapp-vue/src/statistics/useGameShares.ts`
- Test: `webapp-vue/src/statistics/__tests__/GameSharesCard.spec.ts`, `…/useGameShares.spec.ts`

**Interfaces:**
- Consumes: `DonutChart`, `DonutSlice` (Task 3).
- Produces:
  ```ts
  export interface GameShare { id: string; displayName: string; rounds: number }
  export const getGameShares = (slug: string) => apiFetch<GameShare[]>(`/api/communities/${slug}/statistics/games`)
  export function useGameShares(slug: string): {
    shares: Ref<GameShare[] | null>; state: Ref<'idle' | 'loading' | 'ready' | 'failed'>; load(): Promise<void> }
  ```
  `load()` fetches once; a second call while `loading`/`ready` is a no-op. `GameSharesCard.vue`: prop
  `shares: GameShare[]`; `round-bleed aspect-square bg-inverse-surface text-inverse-on-surface
  sm:rounded-xl`, bottom padding 44 px kept free for the carousel dots (same as Task 5's countdown);
  `data-test="game-shares-card"`.

- [ ] **Step 1: Write the failing tests**
  - Card: `heads with the total` („Bisher gespielt“, „42 Runden“; one share of 1 → „1 Runde“);
    `selects the largest game first` (centre shows its name and „19 von 42“); `selects a tapped
    slice`.
  - Composable: `fetches once` (two `load()` → one `apiFetch`); `says failed on error`.
- [ ] **Step 2: Run, expect FAIL** — `pnpm -C webapp-vue test src/statistics`.
- [ ] **Step 3: Implement**; centre font per Global Constraints.
- [ ] **Step 4: Run, expect PASS** (+ `vue-tsc -b`).
- [ ] **Step 5: Commit** — `Add game shares card`.

### Task 5: `CardCarousel` and the raised countdown

**Files:**
- Create: `webapp-vue/src/ui/CardCarousel.vue`
- Modify: `webapp-vue/src/communities/fallbacks/CountdownCard.vue` (`py-4` → `pt-4 pb-11`)
- Test: `webapp-vue/src/ui/__tests__/CardCarousel.spec.ts`; update `CountdownCard.spec.ts` if it pins padding

**Interfaces:**
- Produces: `CardCarousel.vue` — props `cards: { id: string; label: string }[]`; one named slot per
  card id; `v-model:active` (index, default 0). Scroller `flex overflow-x-auto snap-x snap-mandatory`
  with hidden scrollbar, each item `w-full shrink-0 snap-start` (see `frontend-ui.md` „Scrolling
  strips“). Dots: absolutely placed over the bottom 44 px, centred; each a `<button>` 44 px with a
  12 px dot, `aria-label` = card label, `aria-current="true"` on the active one; click →
  `scrollTo({ left: i · clientWidth, behavior: reduced motion ? 'auto' : 'smooth' })`. Active index
  from `scroll` events (`Math.round(scrollLeft / clientWidth)`). `cards.length === 1`: no dots, no
  scroller.

- [ ] **Step 1: Write the failing tests** — `renders one dot per card`; `marks the active dot`;
  `scrolls to a card on dot click` (spy on `scrollTo`); `updates active on scroll`; `shows no dots
  for a single card`.
- [ ] **Step 2: Run, expect FAIL** — `pnpm -C webapp-vue test src/ui/__tests__/CardCarousel.spec.ts`.
- [ ] **Step 3: Implement**; raise the countdown content.
- [ ] **Step 4: Run, expect PASS** — plus `src/communities`.
- [ ] **Step 5: Commit** — `Add card carousel with dot navigation`.

### Task 6: Statistics slot on the community page

**Files:**
- Create: `webapp-vue/src/statistics/StatisticsSlot.vue`
- Modify: `webapp-vue/src/pages/c/[slug]/index.vue`
- Test: `webapp-vue/src/pages/c/[slug]/__tests__/index.spec.ts`

**Interfaces:**
- Consumes: `CardCarousel` (5), `GameSharesCard`, `useGameShares` (4).
- Produces: `StatisticsSlot.vue` — props `slug: string`, `withCountdown: boolean`; slot `countdown`.
  - `withCountdown` (S3): carousel `[{id:'countdown',label:'Countdown'}, {id:'games',label:'Spielverteilung'}]`;
    `load()` when `active` first becomes 1; until loaded the games item is an empty square.
  - `!withCountdown` (S5/S6): `load()` on mount; square placeholder (`round-bleed aspect-square`,
    `data-test="statistics-placeholder"`) while loading; nothing when the answer is `[]` or failed.
- Page: under a game round replace the `RoundFallback countdown-only` with
  `<StatisticsSlot with-countdown>` holding it in `#countdown`. In `stage === 'no-game'` with
  `community.edition !== null` and `round.round.number >= 1` add `<StatisticsSlot>` after the
  fallback (class `mt-6`), before `RoundHistory`. S1/S2 unchanged.

- [ ] **Step 1: Write the failing tests** (extend `index.spec.ts`, mock `@/api/statistics`)
  - `hangs the countdown and the statistics as a carousel under the round card`.
  - `loads the statistics only once swiped to` (no `getGameShares` before `active = 1`).
  - `shows the statistics alone under the poster after the target` (round number 1, no game).
  - `keeps the countdown alone before the game window` (round −40, no game: no slot).
  - `drops the slot when there is nothing to count` (`[]` → no placeholder, history still there).
  - `swaps the carousel for the poster slot when the target passes` (round response flips to
    number 1 / no game).
- [ ] **Step 2: Run, expect FAIL** — `pnpm -C webapp-vue test 'src/pages/c/\[slug\]'`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS**; `pnpm -C webapp-vue test`, `vue-tsc -b`, `lint`.
- [ ] **Step 5: Commit** — `Show game shares on the community page`.

### Task 7: Card lab entry „Statistiken“

**Files:**
- Create: `webapp-vue/src/cardlab/StatisticsLab.vue`
- Modify: `webapp-vue/src/cardlab/cards.ts`
- Test: `webapp-vue/src/cardlab/__tests__/card-lab.spec.ts`

**Interfaces:**
- Consumes: `CardCarousel`, `CountdownCard`, `GameSharesCard`.
- Produces: entry `{ id: 'statistics', title: 'Statistiken', component: StatisticsLab }` appended to
  `cardLabList`. The lab shows the S3 carousel — countdown (fixed sample time) plus every statistics
  card — with sample shares; a control switches between three sample sets: 5, 42, 140 rounds over the
  14 games (copy the spike's distribution at those points).

- [ ] **Step 1: Write the failing test** — `lists the statistics card`; `renders the carousel with
  the game shares card`.
- [ ] **Step 2: Run, expect FAIL** — `pnpm -C webapp-vue test src/cardlab`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** — `Add statistics to the card lab`.

### Task 8: Browser check and knowledge feedback

**Files:**
- Modify: `.claude/guidelines/frontend-ui.md` (carousel: dots-only navigation and why the countdown
  reserves the bottom 44 px), and any other rule this work taught (`feeding-knowledge-back.md`)

- [ ] **Step 1:** Start `backend` and `frontend` (`.claude/launch.json`), open the card lab
  `/c/<slug>/card-lab/statistics` at 375 px: all 14 names placed at 42 and 140 rounds, dots tappable,
  swipe snaps, light and dark mode legible.
- [ ] **Step 2:** Community page in S3 (local edition with a game round): carousel, statistics load
  on first swipe (network log), history below unchanged.
- [ ] **Step 3:** Full suites: `cd core && ./mvnw test`; `pnpm -C webapp-vue test`; `vue-tsc -b`; `lint`.
- [ ] **Step 4: Commit** — `Note carousel rules in the UI guideline`.
