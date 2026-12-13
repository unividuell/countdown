# Game Names Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** New display names per issue #183; everything but user-facing text names a game by its ID.

**Architecture:** Display names live only in `displayName` of the Kotlin `GameType`s. One table,
`docs/superpowers/game-names.md`, maps ID → display name → former names.

**Tech Stack:** Kotlin/kotest, Vue/Vitest, Markdown.

**Spec:** `docs/superpowers/specs/2026-12-13-game-names-design.md`

## Global Constraints

- Display names: `paint-ratio` Farbgewicht · `mix-color` Mische · `song-snippet` Songblitz ·
  `match-scale` Augenmaß · `copy-blocks` Blockbau · `push-luck` Klick! · `deduster` Entstauber ·
  `guess-hue` Farbgespür · `stack-floor` Hochstapler · `find-pattern` Muster · `echo-locate` Peilung ·
  `place-patch` Ausschnitt · `turn-pipes` Rohrbruch · `spot-object` Spürsinn.
- Former names: `paint-ratio` Kreativverhältnis, Anmaßung · `match-scale` Augenmessung ·
  every renamed game its old name above.
- German user text uses `„…“`.
- In code/docs a game reference is `` `game-id` ``. Homonyms stay (Platzierung = ranking place).

## Review Focus

- Homonyms wrongly replaced: „Platzierung“ (ranking), „Anspielung“, „Peilung(en)“ in captions.
- Broken relative links after doc file renames.
- Test fixtures still asserting old names.
- `posterName` with `!` („Klick!“) — no special handling needed; `ß` rule unchanged.

---

### Task 1: Display names, info box, legal page

**Files:** `core/.../game/internal/*GameType.kt` (10), their `*GameTypeTest.kt`, `RoundControllerTest.kt`,
`webapp-vue/src/games/mixcolor/MixColorBriefing.vue`, `webapp-vue/src/pages/legal.vue`,
frontend specs with display-name fixtures.

- [ ] Change test expectations to the new names (`game.displayName shouldBe "Blockbau"` …,
  `legal.spec.ts`: `'Klänge in Blockbau'`). Run; expect FAIL.
- [ ] Change `displayName`, `legal.vue` (Blockbau, „Spürsinn“), mix-color abstract
  „Misch im Kreis (innen) die Farbe des Feldes (außen). Höchstens {{ props.capacity }} Tropfen.“
- [ ] Run `./mvnw test -Dtest='*GameTypeTest,RoundControllerTest'` and `pnpm test`; expect PASS.

### Task 2: Name table + guideline

**Files:** Create `docs/superpowers/game-names.md`; modify `.claude/guidelines/game-rounds.md`.

- [ ] Table columns: ID · Anzeigename · früher. Rows per Global Constraints.
- [ ] Guideline line: reference games by ID only; names live in the table.

### Task 3: ID-only references

**Files:** all hits of the old (and former) names outside user-facing text and `game-names.md`.

- [ ] Replace each game reference by `` `game-id` `` (comments, KDoc, logs, test names, docs,
  guidelines, scripts, deploy, READMEs). Leave homonyms.
- [ ] `git mv` plan/spec files named after games to their ID; fix every link.
- [ ] `git grep` for every old name returns only `game-names.md`, user text and homonyms.

### Task 4: Verify + commit

- [ ] `cd core && ./mvnw test`, `cd webapp-vue && pnpm test && pnpm lint && pnpm exec vue-tsc -b`.
- [ ] Commit display-name change and ID-only references separately.
