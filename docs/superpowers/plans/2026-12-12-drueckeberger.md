# Drückeberger (push-luck) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new game `push-luck` („Drückeberger“): one red button, click k blows with (k − 1) %, each click a fresh server roll; phase one ends by itself at a hidden N, phase two lets the player secure their clicks.

**Architecture:** One extension to the game contract — a game may choose what a step stores (`storedStep`), fed by an injected `StepRandom` — wired into `PlayService.skip` and `LabService.skip`. The adapter `PushLuckGameType` in `game.internal` (no module of its own: the logic is a few lines). Frontend game under `webapp-vue/src/games/pushluck/`: a board that is only the button, a reveal with heat-mapped click trails.

**Tech Stack:** Kotlin 2.4 / Spring Boot 4.2 / Spring Modulith, JUnit 5 + Kotest matchers + MockK; Vue 3 + TS strict + Tailwind v4, Vitest + @vue/test-utils.

**Spec:** `docs/superpowers/specs/2026-12-12-drueckeberger-design.md` — read it first; this plan argues from it.

## Global Constraints

- Game id `push-luck`, classes `PushLuck*`, display name `Drückeberger`, frontend dir `games/pushluck/`.
- Stored step: `{"roll": r}`, `r` an integer `0..99` from `StepRandom.nextInt(100)`. A click from stage `s` blows iff `r < s × stepPercent`. `STEP_PERCENT = 1`.
- `stages = 102` (stage 0 before the first click; the click from stage 100 blows surely). `stagesScore = false`, `requiresReveal = false`, `scoresOnDuration = false`.
- Phase one: `target` N drawn from `GameRandom.solution`; difficulty `0.0` → uniform `4..8`, `1.0` → uniform `10..16` (bounds linear in difficulty, rounded down). Phase two: `target = null`.
- Every roll belongs to a click: no draw without a step, no ghost run, no pre-drawn bomb.
- Board: only the button, its label the next click's risk `"{s × stepPercent} %"`; in phase two below it `"{n} sichern"`. No click count, no gauge, no risk-dependent colour or sound.
- User-facing German uses `„…“`, never `"`. Code, comments, commits English.
- Kotlin: named arguments from two arguments on (`.claude/guidelines/kotlin.md`); kotlin-logging inside the class.
- Commits follow the 7 rules in `CLAUDE.md`, end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Gates: `cd core && ./mvnw clean test`; `cd webapp-vue && pnpm exec vue-tsc -b && pnpm lint && pnpm test` (check `pnpm lint` output for `warning` — it exits 0 on Prettier warnings).

## Review Focus

1. **A double tap on the button** before the host sets `disabled` must emit one `skip`, not two (the second is a 409 and a reload). → Task 4 test `one click in flight`.
2. **Reloading after a blow-out or after reaching N without a guess** must submit `{}` by itself exactly once per mount, not loop after a failed guess. → Task 4 test `auto-submit once`.
3. **Reloading mid-run** must show the button at `steps.length` % and, in phase two, `„{n} sichern“` — not 0 %. → Task 4 test `resumes from stored steps`.
4. **A click after the blow-out** (second tab, stale client) must answer 400 and store nothing — in the lab too, which has no transaction. → Task 1 test `a refused stored step writes nothing` (both worlds), Task 2 test `no click after a blow-out`.
5. **Another player who gave up through the API** (guessed, no guess, `outcome: null`, steps present) must render a trail without an end mark and not crash. → Task 5 test.

---

### Task 1: A game may choose what a step stores

**Files:**
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/game/GameType.kt` (after `step(…, context)`)
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/game/StepRandom.kt`
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/game/GameCatalog.kt` (`GameTypeHandle`)
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/game/internal/PlayService.kt` (`skip`, constructor)
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/gamelab/internal/LabService.kt` (`skip`, constructor)
- Modify: `.claude/guidelines/game-rounds.md` (*Stages*, bullet „A stage can carry data“)
- Create: `core/src/test/kotlin/org/unividuell/countdown/core/game/RollingStepGame.kt` (fake + `@TestConfiguration` with a fixed `@Primary StepRandom`)
- Test: `core/src/test/kotlin/org/unividuell/countdown/core/game/PlayServiceStepTest.kt`, `core/src/test/kotlin/org/unividuell/countdown/core/gamelab/LabStagedFlowTest.kt`

**Interfaces:**
- Produces (package `org.unividuell.countdown.core.game`):
  - `fun interface StepRandom { fun nextInt(bound: Int): Int }`; `@Component class SecureStepRandom : StepRandom` backed by one `SecureRandom`.
  - On `GameType<P>`: `fun storedStep(params: P, stage: Int, input: JsonNode?, context: StepContext, random: StepRandom): JsonNode? = input` — what `round_plays.steps` keeps for this step; may throw `InvalidStepException`.
  - On `GameTypeHandle<P>`: `fun storedStep(params: JsonNode, stage: Int, input: JsonNode?, earlier: List<JsonNode>, random: StepRandom): JsonNode` — maps `NullNode` → `null` in, `null` → `NullNode.instance` out, like `step`.
- Order in both `skip`s, all before the write: `storedStep` → `step(…, input = stored, …)` (validation, as today) → `advanceStage(…, input = stored)`.

- [ ] **Step 1: Write the failing tests**

`RollingStepGame`: four stages, not scoring; `storedStep` throws `InvalidStepException` for any client input and when `context.earlier` holds `{"roll": 0}`, else returns `{"roll": random.nextInt(100)}`; `step` answers `RollAnswer(roll = input.get("roll").asInt())`. Its configuration registers the game and `@Primary fun stepRandom() = StepRandom { 0 }`. Then, in `PlayServiceStepTest` and `LabStagedFlowTest` each:
  - `` `a step stores what the game chose` `` — one skip with `input = null`; stored step is `{"roll": 0}`, `MyPlayDto.steps[0].answer` is `RollAnswer(0)`.
  - `` `a refused stored step writes nothing` `` — skip, then skip from stage 1 (earlier holds roll 0) → `InvalidStepException`; stage stays 1, one step stored.

- [ ] **Step 2: Run them, expect FAIL** (no `storedStep`, no `StepRandom`)

Run: `cd core && ./mvnw test -Dtest='PlayServiceStepTest,LabStagedFlowTest'`

- [ ] **Step 3: Implement** the interfaces above; inject `StepRandom` into `PlayService` and `LabService`. Replace the „Validated before the write … The answer itself is recomputed“ comments in both `skip`s with one saying what the game chose is validated and stored, the answer still recomputed. `game-rounds.md`, *Stages*: „The input is stored, the answer never“ becomes „what the game chooses to store (`storedStep`, by default the input) is stored, the answer never“; one sentence: Drückeberger stores a server roll, its `StepRandom` is `SecureRandom` in production, fixed in tests.

- [ ] **Step 4: Run the whole backend suite, expect PASS** (Anspielung, Peilung, Anrührung untouched)

Run: `cd core && ./mvnw clean test`

- [ ] **Step 5: Commit** — `Let a game choose what a step stores`

---

### Task 2: `PushLuckGameType`

**Files:**
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/game/internal/PushLuckGameType.kt`
- Modify: `.claude/guidelines/game-integrity.md` (new section after *The second ceiling — Hochstapler*)
- Test: `core/src/test/kotlin/org/unividuell/countdown/core/game/PushLuckGameTypeTest.kt`, `core/src/test/kotlin/org/unividuell/countdown/core/game/PlayServicePushLuckTest.kt`

**Interfaces:**
- Consumes: `storedStep`, `StepRandom`, `StepContext`, `GuessContext.steps` (Task 1).
- Produces (package `…game.internal`):
  - `data class PushLuckParams(val stepPercent: Int, val target: Int?)`
  - `data class PushLuckPayload(val stepPercent: Int, val cashOut: Boolean) : GamePayload` — `cashOut = target == null`.
  - `data class PushLuckRoll(val blown: Boolean, val reached: Boolean) : GameStepAnswer`
  - `data class PushLuckOutcome(val clicks: Int, val blown: Boolean) : GameOutcome` — `clicks` = number of rolls, the one that blew included.
  - `data class PushLuckSolution(val target: Int) : GameSolution` — phase one only; `solution()` returns `null` in phase two.
  - `companion object { const val STEP_PERCENT = 1; const val STAGES = 102; fun targetRange(difficulty: Double): IntRange }` — `(4 + ⌊6d⌋)..(8 + ⌊8d⌋)`.

Rules (`step` and `judge` read only stored rolls):
  - `storedStep`: client input ≠ `null` → throw; an earlier roll blew or reached → throw; else `{"roll": random.nextInt(100)}`.
  - `step(stage, stored)`: `blown = roll < stage × stepPercent`; `reached = !blown && target != null && stage + 1 == target`. Missing/out-of-range `roll` → `InvalidStepException`.
  - `judge(guess, context)`: guess must be `{}`; rebuild the run from `context.steps`. Throw `InvalidGuessException` for no steps, a corrupt step, or phase one with neither blow-out nor reached. Phase one: `qualifies = reached`, `deviation = 0.0`. Phase two: `qualifies = !blown`, `deviation = if (blown) 0.0 else -clicks`.
  - `judge(params, guess)` (no context) delegates with `GuessContext(sinceRevealMs = null, playId = null)`.

- [ ] **Step 1: Write the failing tests** — `PushLuckGameTypeTest`:
  - Field sets, exactly: payload `{stepPercent, cashOut}`, step answer `{blown, reached}`, outcome `{clicks, blown}`, solution `{target}`; `scene` is `null`; `solution` is `null` in phase two.
  - `` `target stays in its range` `` — over 1000 seeds: difficulty 0.0 within `4..8`, 1.0 within `10..16`, both ends hit; phase two `target == null`.
  - `` `target comes from the solution stream` `` — presentation seed fixed, solution seed varied → target varies; the reverse → target fixed.
  - `` `the first click never blows` `` — stage 0, roll 0 → `blown = false`. `` `roll equal to the risk survives` `` — stage 5, roll 5 → `false`; roll 4 → `true`. `` `the last click always blows` `` — stage 100, roll 99 → `true`.
  - `` `reaching N` `` — target 4: stage 3, roll 99 → `reached = true`; stage 2 → `false`; phase two never `reached`.
  - `` `no click after a blow-out` `` / `` `no click after reaching N` `` / `` `a click carries no input` `` — `storedStep` throws.
  - `` `the roll comes from the step random` `` — `StepRandom { 37 }` → stored `{"roll": 37}`, `nextInt` called with `100`.
  - Judge: phase two 7 survived → `qualifies`, `deviation = -7.0`, outcome `(7, false)`; blown on the 9th → not qualifying, outcome `(9, true)`; phase one reached → qualifies, `0.0`; phase one guess mid-run → throws; guess `{"clicks": 5}` → throws; no steps → throws; a step without `roll` → throws.
- `PlayServicePushLuckTest` (fixed `StepRandom` returning a queue, e.g. `[50, 50, 1]`): three skips in phase two → third answer `blown`; fourth skip → `InvalidStepException`, three steps stored; guess `{}` → outcome `(3, true)`, 0 points.

- [ ] **Step 2: Run them, expect FAIL**

Run: `cd core && ./mvnw test -Dtest='PushLuckGameTypeTest,PlayServicePushLuckTest'`

- [ ] **Step 3: Implement `PushLuckGameType`** (`@Component`, injected `ObjectMapper` for the stored node) per the rules above. `game-integrity.md`: a short section *A game without a ceiling — Drückeberger*: the randomness is born on the server at the click, one roll per step; nothing the client holds narrows the next roll or N.

- [ ] **Step 4: Run the whole backend suite, expect PASS** (`GameCatalogTest` and the selection see a new id)

Run: `cd core && ./mvnw clean test`

- [ ] **Step 5: Commit** — `Add Drückeberger game type`

---

### Task 3: Frontend types, trails and ranking (pure)

**Files:**
- Create: `webapp-vue/src/games/pushluck/types.ts`, `webapp-vue/src/games/pushluck/trail.ts`, `webapp-vue/src/games/pushluck/scoreboard.ts`
- Test: `webapp-vue/src/games/pushluck/__tests__/types.spec.ts`, `…/trail.spec.ts`, `…/scoreboard.spec.ts`

**Interfaces:**
- Produces:
  - `types.ts`: `PushLuckPayload { stepPercent: number; cashOut: boolean }`, `PushLuckRoll { blown: boolean; reached: boolean }`, `PushLuckOutcome { clicks: number; blown: boolean }`, `PushLuckSolution { target: number }`, `PushLuckStep { roll: number }`; narrowing `asPushLuckPayload/Roll/Outcome/Solution/Step(value: unknown): T | null` (integers only, `roll` in `0..99`).
  - `trail.ts`: `interface TrailDot { click: number; risk: number; margin: number; heat: number; blown: boolean }`; `trailOf(rolls: readonly number[], stepPercent: number): TrailDot[]` — `risk = (click − 1) × stepPercent`, `margin = roll − risk`, `blown = margin < 0`, `heat = clamp(1 − margin / HEAT_SPAN, 0, 1)` for survivors, `1` for the blown one; `export const HEAT_SPAN = 25` (provisional, tuned in the lab).
  - `scoreboard.ts`: `interface ScoreRow extends ScoreboardRow { clicks: number | null; blown: boolean; trail: TrailDot[] }`; `scoreRows(input: { entries: readonly GameEntry[]; awardRule: AwardRule | null; mineUserId: string | null; stepPercent: number }): ScoreRow[]` — rolls from `entry.steps` via `asPushLuckStep`; order like `stackfloor/scoreboard.ts`: points desc, then non-blown before blown, then clicks desc, then `withTicks`.

- [ ] **Step 1: Write the failing tests**
  - `types.spec.ts`: each `as*` accepts the exact shape, rejects missing fields, non-integers, `roll` 100 and −1.
  - `trail.spec.ts`: `trailOf([50, 0, 3], 1)` → risks `[0, 1, 2]`, margins `[50, -1, 1]`, blown only on click 2; `heat` of margin 0 is `1`, of margin ≥ 25 is `0`; empty rolls → `[]`.
  - `scoreboard.spec.ts`: secured 7 ranks above blown at 12 in phase two; an entry with `outcome: null` and steps keeps its trail, `clicks = null`; mine-first not applied (order is the ranking).

- [ ] **Step 2: Run, expect FAIL** — `cd webapp-vue && pnpm test src/games/pushluck`
- [ ] **Step 3: Implement** the three files.
- [ ] **Step 4: Run, expect PASS** — same command, then `pnpm exec vue-tsc -b`
- [ ] **Step 5: Commit** — `Add Drückeberger types, trails and ranking`

---

### Task 4: The board — one red button

**Files:**
- Create: `webapp-vue/src/games/pushluck/PushLuckGame.vue`, `PushLuckBoard.vue`, `PushLuckFrame.vue`, `PushLuckBriefing.vue`, `PushLuckRules.vue`, `pushSound.ts`
- Modify: `webapp-vue/src/games/registry.ts` (`'push-luck': PushLuckGame`)
- Test: `webapp-vue/src/games/pushluck/__tests__/PushLuckBoard.spec.ts`, `PushLuckGame.spec.ts`

**Interfaces:**
- Consumes: Task 3 types; `GameProps`/`GameEmits`.
- Produces:
  - `PushLuckFrame.vue` — the fixed-size box (card-wide, square) that both board and reveal render into, so the switch does not jump.
  - `PushLuckBoard.vue` props `{ payload: PushLuckPayload; steps: StepView[]; disabled: boolean; submitted: boolean; awardRule: AwardRule | null; awardPoints: number | null }`, emits `skip(stage: number)`, `guess(value: {})`.
  - `PushLuckGame.vue` mirrors `StackFloorGame.vue`: `done = closed || myGuess !== null` picks the reveal (phase two has no solution).
  - `pushSound.ts`: `playClick()`, `playBlow()`, `playReached()`, `playSecured()` through `useSoundStage()`, synthesised like `stackfloor/stopSound.ts`.

Behaviour:
  - The button shows `{steps.length × stepPercent} %`; tap → `skip(steps.length)`; local in-flight lock until `steps.length` grows (or a `disabled` round trip), so a double tap emits once.
  - While in flight the button trembles; the result shows no earlier than `MIN_ROLL_MS = 600` (provisional) after the tap. Then: survived → `playClick`; blown → `playBlow`, the button shatters (reduced motion: no shatter, a static cracked state); reached → `playReached`.
  - After a blow-out or reaching N, and on mount when the last stored answer is either with no guess yet: emit `guess({})` once per mount.
  - Phase two (`cashOut`): below the button `„{n} sichern“`, disabled before the first click and while in flight; tap → `playSecured`, `guess({})`.
  - `PushLuckBriefing`: `InfoBox storage-key="push-luck"`, abstract „Drück den roten Knopf. Jeder Klick kann der letzte sein.“; `AwardBox` `qualifies` „Erreiche das verdeckte Ziel.“, `closest` „Die meisten gesicherten Klicks.“ `PushLuckRules` lists: Klick 1 brennt nie durch, jeder weitere 1 % wahrscheinlicher; durchgebrannt zählt 0; Phase eins: ein verdecktes Ziel beendet die Runde als Erfolg; Phase zwei: „sichern“ behält deine Klicks; genau ein Versuch.

- [ ] **Step 1: Write the failing tests** (`PushLuckBoard.spec.ts`)
  - `` `shows the next click's risk` `` — `steps` of length 7 → button text `7 %`; no element shows a click count.
  - `` `one click in flight` `` — two clicks before props change → one `skip(0)`.
  - `` `resumes from stored steps` `` — mounted with 5 survived steps, `cashOut` → button `5 %`, `„5 sichern“` enabled.
  - `` `auto-submit once` `` — mounted with last answer `blown`, no guess → one `guess({})`; a re-render with the same props emits nothing more. Same for `reached`.
  - `` `no secure button in phase one` `` — `cashOut: false` → no „sichern“.
  - `` `secure sends the empty guess` `` — phase two, 3 steps, click „3 sichern“ → `guess({})`.
  - `PushLuckGame.spec.ts`: board while not done; reveal once `myGuess` is set or `closed`.
- [ ] **Step 2: Run, expect FAIL** — `cd webapp-vue && pnpm test src/games/pushluck`
- [ ] **Step 3: Implement** the files and the registry entry.
- [ ] **Step 4: Run gates, expect PASS** — `pnpm exec vue-tsc -b && pnpm lint && pnpm test`
- [ ] **Step 5: Commit** — `Add the Drückeberger board`

---

### Task 5: The reveal — click trails as a heat map

**Files:**
- Create: `webapp-vue/src/games/pushluck/PushLuckReveal.vue`, `PushLuckTrails.vue`, `PushLuckScoreboard.vue`
- Modify: `webapp-vue/src/games/pushluck/PushLuckGame.vue` (render the reveal)
- Test: `webapp-vue/src/games/pushluck/__tests__/PushLuckTrails.spec.ts`, `PushLuckReveal.spec.ts`

**Interfaces:**
- Consumes: `scoreRows`, `TrailDot`, `PushLuckFrame`, `asPushLuckSolution`.
- Produces: `PushLuckTrails.vue` props `{ rows: ScoreRow[]; target: number | null; mineUserId: string | null }`; `PushLuckReveal.vue` props like `StackFloorReveal.vue` plus `solution: PushLuckSolution | null`.

Behaviour (spec *Auflösung*):
  - Inside `PushLuckFrame`: one row per player, one dot per click; dot colour intensity = `heat` (readable light and dark); the blown dot is 💥; row end ✓ when secured or reached. Phase one: a gold column at `target` and the header „Ziel: N Klicks“. Overflow scrolls inside the frame.
  - Below the frame `PushLuckScoreboard` like `StackFloorScoreboard`: name, „{n} Klicks“ or „durchgebrannt bei Klick {k}“, points; takt and live standings via `provideRevealTimeline` as in `StackFloorReveal.vue`.
  - No tappable names.

- [ ] **Step 1: Write the failing tests**
  - `PushLuckTrails.spec.ts`: three rows → three trails; a margin-0 dot is hotter (higher opacity/intensity attribute) than a margin-50 dot; blown row ends in 💥, secured row in ✓; `target: 4` draws the gold column after dot 4, `null` draws none; a row with `clicks: null` and steps renders dots without an end mark.
  - `PushLuckReveal.spec.ts`: phase one shows „Ziel: 4 Klicks“; phase two (solution `null`) renders without a header target; scoreboard says „durchgebrannt bei Klick 9“ for a blown row.
- [ ] **Step 2: Run, expect FAIL** — `cd webapp-vue && pnpm test src/games/pushluck`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run gates, expect PASS** — `pnpm exec vue-tsc -b && pnpm lint && pnpm test`
- [ ] **Step 5: Commit** — `Add the Drückeberger reveal`

---

### Task 6: Tune and check in the lab

**Files:**
- Modify (only if tuning moves them): `PushLuckGameType.kt` (`targetRange`), `PushLuckBoard.vue` (`MIN_ROLL_MS`), `trail.ts` (`HEAT_SPAN`)

- [ ] **Step 1:** Start backend and frontend (`.claude/launch.json`; check the dev server's cwd is this worktree). Open `/c/<slug>/lab/push-luck` in the browser pane, phase one and two, light and dark.
- [ ] **Step 2:** Play to a blow-out, to reached, and secure; reload mid-run and after a blow-out. Expect: risk label continues, auto-submit once, frame does not jump into the reveal, heat readable.
- [ ] **Step 3:** Screenshot board and reveal; adjust the three provisional constants if needed, rerun `pnpm test` / `./mvnw test -Dtest=PushLuckGameTypeTest`.
- [ ] **Step 4: Commit** (if anything moved) — `Tune Drückeberger in the lab`
