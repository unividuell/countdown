# `echo-locate` — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Das Spiel `echo-locate` als neuntes Rundenspiel: einen oder zwei Community-Sprüche im Nebel per Ping orten. Dazu bekommt das Rahmenwerk eine Schwierigkeit und eine Stufen-Leiter, deren Schritte Daten tragen.

**Architecture:** Das Rahmenwerk lernt zweierlei: `RoundContext.difficulty` (berechnet beim Materialisieren, im Labor aus dem Seed) und `GameType.step` mit `stagesScore`, gespeichert als `game.round_plays.steps`. Antworten werden bei jeder Antwort neu berechnet und nie gespeichert. Ein neues Modulith-Modul `echolocate` (reine Logik und Clip-Aufbereitung, kein Schema) liest den Audio-Pool über dessen ersten Export `AudioPoolQuery`. Der Adapter `EchoLocateGameType` in `game.internal` verdrahtet beides. Im Frontend kommt `games/echolocate/` dazu: reine Module (Typen, Sonar, Rauschen, Ablauf, Entwurf, Rangliste) unter einer Canvas-Komponente, die nur zeichnet.

**Tech Stack:** Kotlin 2.4 / Spring Boot 4.1 / Spring Modulith 2.1 · JUnit 5 + kotest-Matcher + mockk · Jackson 3 · `javax.sound.sampled` · PostgreSQL 18 (Flyway) · Vue 3 + TypeScript strict + Vitest + @vue/test-utils (happy-dom) · Web Audio · Tailwind v4.

**Spec:** [`docs/superpowers/specs/2026-10-25-echo-locate-design.md`](../specs/2026-10-25-echo-locate-design.md). Vor jedem Task lesen, der Plan argumentiert aus ihr. Referenz-UI ist der Spike, Stand `20db6a38` (Branch `feature/audio-snippet-game-mechanics-473e7c`): `webapp-vue/src/spike/listen/{field.ts,noise.ts,engine.ts,RadarField.vue}` und die Seite `webapp-vue/src/pages/c/[slug]/spike/radar.vue`. Lesen mit `git show 20db6a38:<Pfad>`; die Clips des Spikes sind nicht im Repo.

**Entscheidungen dieses Plans** (die Spec überlässt sie dem Bauenden oder schweigt):

1. **`game.internal` kennt nur `echolocate`, nicht den Pool.** Der Poolzugriff (`playable`, `prepared`) sitzt in `echolocate.EchoLocateClips`. So gilt die Spec-Zeile „`game → echolocate`, `echolocate → audiopool`“ wörtlich.
2. **`steps` hält genau einen Eintrag pro Stufe.** Ein Schritt ohne Eingabe („mehr hören“ bei `song-snippet`, ebenso der falsche Tipp, der in Phase eins eine Stufe kostet) hängt JSON-`null` an. Damit gilt immer `steps.size == stage`, und die Antwort zu Stufe `i` ist `step(params, i, steps[i])`.
3. **JSON-`null` als Eingabe ist keine Eingabe.** Jackson liest `"input": null` als `NullNode`, nicht als Kotlin-`null`. `GameTypeHandle.step` macht daraus `null`, bevor ein Spiel es sieht.
4. **`guessActionFor` bekommt den Parameter `stagesScore: Boolean`, ohne Default.** Ein vergessener Aufrufer soll nicht kompilieren.
5. **`difficultyOf` liest den ersten Auftritt aus `history`**, nicht aus `previousParams`. Beim Materialisieren ist beides gleich (alle früheren Runden der Edition haben größere Nummern), und die Funktion braucht so nur eine Eingabe.
6. **Labor-Schwierigkeit:** `internal fun labDifficulty(seed: Int): Double = seed.mod(11) / 10.0` in `LabService.kt`. Kotlins `mod` ist nie negativ.
7. **Der Ablauf des Felds ist ein reines Modul** (`flow.ts`: Zustand + Tipp → neuer Zustand + Wirkung). Die Spec nennt es nicht, aber nur so ist ihre Liste der Feld-Tests ohne Canvas und Uhr prüfbar. `SonarField.vue` zeichnet, `EchoLocateBoard.vue` verbindet Ablauf, Ton und Server.
8. **Das Feld nutzt immer alle Pings, bevor es Pins nimmt.** So steht es im Ablauf der Spec (ohne Modus-Knöpfe, Clemens 2026-10-28). „Weniger zu benutzen ist erlaubt“ gilt für den Server: `judge` nimmt einen Tipp nach beliebig vielen Schritten.
9. **Clip-Aufbereitung in Gleitkomma,** mit der Rechnung des Spikes (`noise.ts`, `onset`): Fenster-Pegel `10·log10(mittleres Quadrat + 1e−18)`, Rauschboden = sortierte Pegel an Index `floor(n × 0.1)`. Ausgabe 16 Bit, gerundet und geklemmt; die Abtastrate bleibt die des Pools. Die Lautheit (RMS) gleicht der Browser an, wie im Spike.
10. **Zuordnung bei Gleichstand:** sind beide Summen gleich, gilt die Reihenfolge der Pins (`pinOf = [0, 1]`). Schritt-Antworten sind nach `delayMs` sortiert, bei Gleichstand stabil (erst Ziele, dann Störquellen).
11. **`MyPlayDto.steps` trägt `{input, answer}`, `GameEntry.steps` nur Eingaben.** Wo das Frontend `me` zu einem `GameEntry` macht (`RoundCard`, Laborseite), bildet es die Schritte auf `input` ab. TypeScript fängt das nicht: `StepView[]` passt auf `unknown[]`. Ein Test hält es fest.
12. **Bach und Kuh als MP3 mit `CREDITS.md`,** wie `sounds/` von `copy-blocks` (Tabelle Datei · Aufnahme · Urheber · Lizenz). CC0, CC BY oder CC BY-NC (countdown ist nicht-kommerziell), Lizenz an der Quelle geprüft.

## Global Constraints

- **Sprache:** Quellcode, Kommentare, Commit-Messages, Guidelines **englisch**. User-facing Text **deutsch**, Anführungszeichen `„…“`, nie `"`. Spec und Plan bleiben deutsch.
- **Commit-Messages** nach den 7 Regeln aus `CLAUDE.md`, ohne `feat:`-Präfix. Letzte Zeile genau: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, wörtlich, nicht der eigene Modellname.
- **Niemals `git commit --amend`**, immer ein neuer Commit. Branch `feature/echo-locate`, Worktree `.claude/worktrees/echo-locate`. Nicht pushen.
- **Kotlin:** named arguments ab zwei Argumenten an jedem Aufrufpunkt (Ausnahmen: ein Argument, varargs, Java-deklarierte Funktionen, trailing lambdas, infix), siehe `.claude/guidelines/kotlin.md`. Logger nach `.claude/guidelines/logging.md`.
- **Testing:** JUnit 5 + kotest-Matcher, mockk, MockMvc-Kotlin-DSL; Frontend Vitest + `vi`, Fixtures aus `games/__tests__/gameFixtures.ts`. **TDD:** erst der fallende Test.
- **Keine redundanten Inline-Kommentare**, kein Grabstein-Kommentar. Kommentare kurz, *was* und *warum*. Bestehenden Code nur anfassen, wo das Feature es verlangt.
- **Namen:** Spiel-Id `echo-locate`, Anzeigename `Peilung`, Modul `echolocate`, Klassen `EchoLocate*`, Assets `clip-0`, `clip-1`, InfoBox-/AwardBox-Key `echo-locate`, Entwurfs-Präfix `echo-locate:draft:`.
- **Geheimnis:** Zielzellen und Störquellen verlassen den Server nur über `EchoLocateSolution`, nach dem eigenen Tipp. Payload, Schritt-Antwort und Outcome tragen nie eine Position (Feldmengen in Task 7).
- **Ströme:** Anzahl und `clipIds` aus `random.scene` (erst `nextDouble()` für die Anzahl, dann die Auswahl); `targets` und `noises` aus `random.solution` (erst Ziele, dann Störquellen). `random.presentation` bleibt unberührt.
- **Feste Zahlen (Spec, wörtlich):**
  - `grid = 20`; `reach = 12.0` Zellen; `speed = 3.0` Zellen/s; `pings = 3`; `bedDb = −24.0`; `noiseDb = 0.0`; sechs Störquellen, Arten reihum `BIRDS, BROOK, COW, WIND, RAIN, BIRDS`.
  - Abstände der Zellmitten: je zwei Quellen `≥ 2`, zwei Clips `≥ 5`; nach `200` Versuchen nimmt eine Quelle die zuletzt gezogene Zelle.
  - Zellmitte `(col + 0.5, row + 0.5)`; Treffer bei `Abstand ≤ reach`; `delayMs = round(Abstand / speed × 1000)`.
  - `stages = pings + 1`, `stagesScore = false`.
  - Gate Phase eins: `toleranceCells = 1`, `|col(x) − target.col| ≤ 1 && |row(y) − target.row| ≤ 1`, `col(x) = min(grid − 1, floor(x))`; Phase zwei `null`.
  - Ping-Eingabe `{x, y}` in `[0, grid]`. Tipp: `pins` genau `clips` Einträge `{x, y}` in `[0, grid]`; `rings` höchstens `pings` Listen mit je höchstens `clips` Radien in `[0, 2 × grid]`.
  - Clip: 5-ms-Fenster, Rauschboden = 10. Perzentil, Einsatz > 6 dB darüber und die zwei folgenden Fenster auch, Schnitt 15 ms vor dem Einsatz; höchstens 3 s; 20 ms Ein- und Ausblenden; WAV 16 Bit Mono.
  - Schwierigkeit: `0` beim ersten Auftritt des Spiels in der Edition, sonst `(erste − n) / (erste − gamesUntilRound)`, auf `[0, 1]` begrenzt; Labor `seed.mod(11) / 10.0`.
  - Pin abheben: Tipp näher als `1.2` Zellen. Antwort einer Störquelle `1.3 s`, Rauschschleife wie im Spike.
  - Takte: `SOLUTION_DELAY_MS`, `RESULTS_DELAY_MS`, `FADE_MS` aus `games/revealChoreography.ts`, nie eigene Zahlen. Haltedauer `DEFAULT_HOLD_MS`.
- **Wörtliche Texte:**
  - Über dem Feld: `1 Spruch` / `2 Sprüche`.
  - Zustandszeile: zu `Antippen zum Starten`; laden `Sonar lädt …`; vor einem Ping `Ping + Markieren · noch {übrige Pings}`; in der Welle `Markieren`; danach `Schätzung · Pins {gesetzt}/{clips}`.
  - Knopf: Aufschrift `Abgeben`, Label `Schätzung abgeben — gedrückt halten`.
  - InfoBox-Kurztext: `Irgendwo im Nebel steckt ein Spruch. Peil ihn an.`
  - Regeln: `Ein Ping schickt eine Welle los. Was sie erreicht, erklingt in dem Moment, in dem sie dort ankommt.` · `Hörst du den Spruch, tipp aufs Feld: dort bleibt ein Ring stehen.` · `Drei Pings, ein Pin pro Spruch. Zum Abgeben „Abgeben“ gedrückt halten.` · `Später in der Edition stecken manchmal zwei Sprüche im Nebel. Dann darfst du pro Welle zweimal markieren, und es trifft nur, wer beide findet.`
  - AwardBox (meine Wortwahl): qualifiziert `Jeder Pin muss in der Zelle seines Spruchs liegen oder in einer der acht daneben.`, nächster `Der kleinste Abstand zum Spruch, bei zwei Sprüchen im Mittel.`; Detail `±1 Zelle`.
  - Rangliste: Caption `Alle Peilungen der Runde, nach Abstand sortiert`, Spalte `Abstand`, Fakt in Phase eins `±1 Zelle`; Abstand mit einer Nachkommastelle (`2,3`), bei zwei Clips `Ø 2,3`.
  - Störquellen auf der Karte: `V` Vögel, `B` Bach, `K` Kuh, `W` Wind, `R` Regen.
  - Labor: `Schwierigkeit 0,7`.
  - Nicht lesbar: `Diese Runde lässt sich hier nicht anzeigen.`
- Backend-Befehle aus `core/`, Frontend-Befehle aus `webapp-vue/`. Vor `pnpm lint` die geänderten Dateien mit `pnpm exec prettier --write <Dateien>` formatieren.
- **Ein voller Backend-Lauf im Worktree braucht `./mvnw clean test`**, sonst liegen `.class`-Dateien gelöschter Quellen im `target`.
- **Nicht im Browser-Pane prüfbar:** Ton, Wellen und Takte laufen über `AudioContext` und `requestAnimationFrame`; der Pane meldet sich immer als versteckt. Die Handprobe gehört aufs Handy, im Labor (Task 14).

## Review Focus

Was die Spec impliziert, aber kein Task von sich aus testet. Jede Zeile ist einem Task als Test zugeordnet:

1. **`"input": null` im Skip-Body** (das Frontend lässt das Feld bei `song-snippet` weg, ein anderer Client schickt vielleicht `null`): `song-snippet` skippt wie heute, `steps` bekommt `null`. → Task 2, Task 3.
2. **Ein Ping, dessen Antwort nie ankam** (Netz weg nach dem Schreiben, 409, Neuladen): das Feld steht nicht für immer auf „Sonar lädt …“. Ohne neuen Schritt ist der Ping nicht verbraucht; mit neuem Schritt erscheint er ohne Welle. → Task 11 (`refused`, `synced`), Task 12 (Brett).
3. **Ein Doppeltipp auf einen Ping**: genau ein Request geht raus; zwei Requests mit demselben `fromStage` ergeben genau einen Schritt und einen 409. → Task 2 (Repository), Task 11 (Tipps während `loading`).
4. **Ein Clip, der zwischen Ziehen und Materialisieren aus dem Pool verschwindet:** die Runde spielt, an seiner Stelle schweigt sie, das Frontend wirft nicht. → Task 7 (Assets), Task 10 (`shotsOf` ohne Puffer), Task 13 (Spiel mit fehlendem Asset).
5. **Ein Clip ganz aus Stille oder kürzer als drei Fenster beziehungsweise als beide Blenden:** kein Einsatz, kein Schnitt, kein Absturz, keine Blende über das Ende hinaus. → Task 6.

## File Structure

**Backend, neu (`core/src/main/kotlin/org/unividuell/countdown/core/`):**

| Datei | Aufgabe |
|---|---|
| `game/internal/Difficulty.kt` | `difficultyOf` |
| `audiopool/AudioPoolQuery.kt`, `audiopool/PlayableAudio.kt` | der erste Export |
| `audiopool/internal/AudioPoolQueryService.kt` | seine Umsetzung |
| `echolocate/Field.kt` | `Cell`, `NoiseKind`, `NoiseSource`, `Layout`, `FieldLayout.place` |
| `echolocate/Echo.kt` | `Sound`, `EchoHit`, `echoOf` |
| `echolocate/Pins.kt` | `Pin`, Abstand, Zuordnung, 3 × 3-Block |
| `echolocate/ClipPrep.kt` | erster Laut, Deckel, Blenden, WAV |
| `echolocate/EchoLocateClips.kt` | Poolzugriff des Spiels |
| `game/internal/EchoLocateGameType.kt` | der Adapter |
| `resources/db/migration/game/V6__round_play_steps.sql` | Spalte `steps` |

**Backend, geändert:** `game/GameType.kt`, `game/GameCatalog.kt`, `game/PlayFlow.kt`, `game/internal/{RoundMaterialiser,RoundPlay,RoundPlayRepository,PlayService,RoundController,RoundDtos,RoundResponses,GameExceptionHandler}.kt`, `gamelab/internal/{LabService,LabRoundStore,LabDtos,LabController,LabExceptionHandler}.kt`, `audiopool/internal/AudioClipRepository.kt`; Tests `LabServiceTest.kt`, `SongSnippetBootTest.kt`, `PlayFlowTest.kt` u. a.

**Frontend, neu (`webapp-vue/src/games/echolocate/`):** `types.ts`, `sonar.ts`, `draft.ts`, `scoreboard.ts`, `noise.ts`, `engine.ts`, `flow.ts`, `sounds/{brook.mp3,cow.mp3,CREDITS.md}`, `SonarField.vue`, `EchoLocateRules.vue`, `EchoLocateBriefing.vue`, `EchoLocateBoard.vue`, `EchoLocateScoreboard.vue`, `EchoLocateReveal.vue`, `EchoLocateGame.vue`, Tests unter `__tests__/`.

**Frontend, geändert:** `api/types.ts`, `api/rounds.ts`, `rounds/useRound.ts`, `rounds/RoundCard.vue`, `games/GameProps.ts`, `games/GameEntry.ts`, `games/__tests__/gameFixtures.ts`, `gamelab/types.ts`, `gamelab/api.ts`, `gamelab/LabControls.vue`, `pages/c/[slug]/lab/[game]/index.vue`, `games/registry.ts`, `gamelab/games.ts`.

**Doku:** `.claude/guidelines/game-rounds.md`, `game-lab.md`, `frontend-state.md`, Spec-Status.

Reihenfolge: Rahmen (1–3) → Pool-Export (4) → `echolocate` (5–6) → Adapter (7) → Frontend-Rahmen (8) → reine Module (9) → Klang (10) → Ablauf (11) → Feld und Brett (12) → Auflösung, Spiel, Registrierung (13) → Doku, Handprobe (14). Nach jedem Task sind **alle** Tests grün, Lint und Typecheck sauber:

```bash
cd core && ./mvnw test
cd webapp-vue && pnpm test && pnpm lint && pnpm typecheck
```

---

### Task 1: Rahmen — die Schwierigkeit

**Files:**
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/game/internal/Difficulty.kt`
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/game/GameType.kt` (`RoundContext`), `game/internal/RoundMaterialiser.kt`, `gamelab/internal/LabService.kt`, `gamelab/internal/LabDtos.kt`
- Test: Create `core/src/test/kotlin/org/unividuell/countdown/core/game/DifficultyTest.kt`, `game/RoundMaterialiserDifficultyTest.kt`; Modify `gamelab/LabServiceTest.kt`

**Interfaces:**
- Produces:
  - `RoundContext(…, val difficulty: Double = 0.0)` als letztes Feld, KDoc aus der Spec.
  - `fun difficultyOf(roundNumber: Int, gameType: String, history: List<PastRound>, gamesUntilRound: Int): Double` in `game.internal`. `history` wie `RoundGameStore.history`: aufsteigende Nummern, der letzte Eintrag ist die älteste Runde.
  - `internal fun labDifficulty(seed: Int): Double` in `gamelab.internal` (`LabService.kt`).
  - `LabRoundResponse.difficulty: Double`.

- [ ] **Step 1: Die fallenden Tests schreiben**

`DifficultyTest` (rein); `h(vararg pairs)` baut `PastRound`s aufsteigend:

```kotlin
@Test fun `the first appearance of a game in the edition is 0, however late`()
    // history 13..30 nur "guess-hue", n = 12 → 0.0
@Test fun `later appearances run linearly from the oldest played round to gamesUntilRound`()
    // history 7..30, "echo-locate" in 12, n = 6, until = 0 → 0.8
@Test fun `an edition created mid-window starts at its oldest played round`()
    // history 11..20, "echo-locate" in 15, n = 10, until = 0 → 0.5
@Test fun `it is clamped to 1`()
    // history 4..20 mit "echo-locate" in 10, until = 5, n = 3 → 1.0
```

`RoundMaterialiserDifficultyTest` (mockk, kein Spring): `RoundGameStore`, `GameSelection`, `RoundAssetStore` gemockt, `Clock.fixed`; ein echter `GameCatalog` mit genau einem Fake-`GameType` (`id = "fake"`), der jeden `context` aus `isAvailable` und `draw` in eine Liste schreibt. `store.history` → `PastRound(13, "guess-hue")` … `PastRound(19, "guess-hue")`, `PastRound(20, "fake")`; `selection.pick` → `"fake"`; Edition mit `gamesUntilRound = 0`; materialisiert wird Runde 10.

```kotlin
@Test fun `the draw sees the difficulty, the selection does not`()
    // draw-Kontext: difficulty == 0.5; isAvailable-Kontext: difficulty == 0.0
```

`LabServiceTest`:

```kotlin
@Test fun `the lab's difficulty follows the seed in tenths`()
    // labDifficulty(0) == 0.0, (42) == 0.9, (10) == 1.0, (11) == 0.0, (-1) == 1.0,
    // (Int.MIN_VALUE) und (Int.MAX_VALUE) in 0.0..1.0
@Test fun `the lab response carries the round's difficulty`()
    // open(… gameId = "guess-hue", seed = 42 …).difficulty == 0.9
```

- [ ] **Step 2: Laufen lassen, sie scheitern**

Run: `cd core && ./mvnw test -Dtest='DifficultyTest,RoundMaterialiserDifficultyTest,LabServiceTest'`
Expected: FAIL (Kompilierfehler: `difficultyOf`, `labDifficulty`, `difficulty` fehlen).

- [ ] **Step 3: Implementieren**

- `difficultyOf`: `0.0`, wenn `history.none { it.gameType == gameType }`; sonst `first = history.last().roundNumber`, Ergebnis `((first − roundNumber) / (first − gamesUntilRound)).coerceIn(0.0, 1.0)`. KDoc mit dem Beispiel der Spec (T-30 … T-0).
- `RoundMaterialiser.materialise`: im bestehenden `context.copy(previousParams = …)` auch `difficulty = difficultyOf(…, gamesUntilRound = edition.gamesUntilRound)`. Die Spielwahl bleibt bei `0.0`.
- `LabService.chooseRound`: `RoundContext(…, difficulty = labDifficulty(seed))`; `respond` setzt `difficulty = labDifficulty(snapshot.round.seed)`. KDoc an `labDifficulty`: warum nicht aus `GameRandom` (ein Zug verschöbe alles danach).

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd core && ./mvnw test` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Give rounds a difficulty from the edition's progress“)

---

### Task 2: Rahmen — ein Schritt trägt Daten

**Files:**
- Create: `core/src/main/resources/db/migration/game/V6__round_play_steps.sql`
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/game/{GameType,GameCatalog,PlayFlow}.kt`
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/game/internal/{RoundPlay,RoundPlayRepository,PlayService,RoundController,RoundDtos,RoundResponses,GameExceptionHandler}.kt`
- Test: Modify `core/src/test/kotlin/org/unividuell/countdown/core/game/{PlayFlowTest,RoundPlayStageRepositoryTest,PlayServiceStagedTest,RoundControllerTest}.kt`; Create `game/PlayServiceStepTest.kt`

**Interfaces:**
- Produces (Paket `org.unividuell.countdown.core.game`):
  - `interface GameStepAnswer` (Marker; KDoc: ein vierter Ausgang neben Payload, Lösung, Outcome, per Feldmengen-Test je Spiel gepinnt).
  - `class InvalidStepException(message: String) : RuntimeException(message)` → 400.
  - `GameType.stagesScore(params: P): Boolean = stages(params) > 1`; `GameType.step(params: P, stage: Int, input: JsonNode?): GameStepAnswer?` mit dem Default der Spec (Eingabe ≠ `null` → `InvalidStepException("this game takes no step input")`, sonst `null`). KDoc nach der Spec, englisch.
  - `GameTypeHandle.stagesScore(params: JsonNode): Boolean`; `GameTypeHandle.step(params: JsonNode, stage: Int, input: JsonNode?): GameStepAnswer?` (macht `NullNode` zu `null`, Entscheidung 3).
  - `fun guessActionFor(rule: AwardRule, qualifies: Boolean, stage: Int, stages: Int, stagesScore: Boolean): GuessAction`; `stagesScore == false` → immer `RECORD`.
- Produces (Paket `game.internal`):
  - `RoundPlay.steps: JsonNode = JsonNodeFactory.instance.arrayNode()` (ein `ArrayNode`, kein `List`: Spring Data JDBC läse eine Liste als Relation).
  - `RoundPlayRepository.advanceStage(roundGameId: UUID, userId: UUID, expectedStage: Int, input: JsonNode): Int`; ohne Eingabe `NullNode.instance`.
  - `PlayService.skip(slug: String, userId: UUID, isSuperAdmin: Boolean, roundNumber: Int, fromStage: Int, input: JsonNode?): RoundResponse`.
  - `SkipRequest(val roundNumber: Int, val fromStage: Int, val input: JsonNode? = null)`.
  - `data class StepDto(val input: JsonNode?, val answer: GameStepAnswer?)`; `MyPlayDto.steps: List<StepDto> = emptyList()`; `OtherPlayDto.steps: List<JsonNode> = emptyList()`.

- [ ] **Step 1: Die fallenden Tests schreiben**

`PlayFlowTest`: die bestehenden Aufrufe bekommen `stagesScore = true`; neu:

```kotlin
@Test fun `a game whose stages only count steps records a wrong guess below the top`()
    // guessActionFor(ALL_QUALIFYING, qualifies = false, stage = 0, stages = 4, stagesScore = false) == RECORD
```

`RoundPlayStageRepositoryTest`:

```kotlin
@Test fun `advanceStage appends the input in the same statement`()
    // expectedStage 0 mit {"x":1.5,"y":2.5} → 1; expectedStage 1 mit NullNode → 1
    // stage == 2, steps == [{"x":1.5,"y":2.5}, null]
@Test fun `a refused advance appends nothing`()
    // falsches expectedStage → 0, steps unverändert; nach giveUp → 0, steps unverändert
```

`PlayServiceStepTest` (Bauform von `PlayServiceStagedTest`; eigener Fake `step-fake`: 4 Stufen, `stagesScore = false`, `step` gibt `CountAnswer(n = input["n"])` zurück und wirft `InvalidStepException` ohne `n`, `judge` wie dort):

```kotlin
@Test fun `a step stores its input and answers with the recomputed answer`()
    // skip(fromStage = 0, input = {"n":7}).me.steps == [StepDto({"n":7}, CountAnswer(7))]
    // ein späteres reveal liefert dieselbe Antwort
@Test fun `an invalid step input is refused and writes nothing`()
    // input {} → shouldThrow<InvalidStepException>; stage 0, steps leer
@Test fun `no step beyond the last stage and none after the guess`()
    // drei Schritte, der vierte (fromStage = 3) → StageMovedOnException; nach guess → StageMovedOnException
@Test fun `a wrong guess in phase one is recorded when stages do not score`()
    // ALL_QUALIFYING, falscher Tipp auf Stufe 1 → guessedAt gesetzt, gespeicherte Abweichung = die von judge
@Test fun `others see the inputs only`()
    // zweiter Spieler tippt; aus seiner Sicht others[0].steps == [{"n":7}]
@Test fun `two steps from the same stage count once`()
    // zweimal skip(fromStage = 0) → einmal ok, einmal StageMovedOnException; steps hat einen Eintrag
```

`PlayServiceStagedTest` (Verhalten von `song-snippet` bleibt), neu:

```kotlin
@Test fun `a step without input still counts and stores null`()
    // skip(0, input = null), skip(1, input = NullNode.instance) → me.steps.map { it.input } == [null, null]
@Test fun `a staged game refuses a step input`()
    // skip(0, input = {"n":1}) → InvalidStepException
```

`RoundControllerTest`: `POST /current/skip` mit `{"roundNumber":1,"fromStage":0,"input":{"x":1}}` reicht `input` an `PlayService.skip`; wirft der Service `InvalidStepException`, ist die Antwort `400`.

- [ ] **Step 2: Laufen lassen, sie scheitern**

Run: `cd core && ./mvnw test -Dtest='PlayFlowTest,RoundPlayStageRepositoryTest,PlayServiceStepTest,PlayServiceStagedTest,RoundControllerTest'`
Expected: FAIL (Kompilierfehler).

- [ ] **Step 3: Implementieren**

- Migration: `ALTER TABLE game.round_plays ADD COLUMN steps JSONB NOT NULL DEFAULT '[]';`, Kommentar im Stil von `V3`: ein Eintrag pro Stufe, `null` für einen Schritt ohne Eingabe.
- `advanceStage`: `SET stage = stage + 1, steps = steps || jsonb_build_array(CAST(:input AS jsonb))`, `WHERE` unverändert; KDoc: beides oder nichts.
- `PlayService.skip`: nach der Bereichsprüfung (409) und **vor** dem Schreiben `current.handle.step(params, stage = fromStage, input)` (400); dann `advanceStage(…, input = input ?: NullNode.instance)`. Der Phase-eins-Vorschub in `guess` schreibt `NullNode.instance`.
- `PlayService.guess`: `stagesScore` an `guessActionFor`; im `when` der Abweichung `current.handle.stagesScore(round.params) -> play.stage.toDouble()` statt `stages > 1`.
- `RoundResponses`: `mineDtoOf` bekommt Handle und Params; `steps = play.steps.mapIndexed { i, input -> StepDto(input = input.takeUnless { it.isNull }, answer = handle.step(params, i, input)) }`. `otherDtoOf`: `steps = play.steps.toList()`.
- `RoundController.skip` reicht `body.input` durch; `GameExceptionHandler`: `InvalidStepException` in den 400-Handler.
- KDoc an `OtherPlayDto.steps`: die anderen sehen nur Eingaben; die Auflösung braucht ihre Ping-Stellen, nicht ihre Antworten.

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd core && ./mvnw test` · Expected: PASS, auch `SongSnippetGameTypeTest`, `LabPointsParityTest`.

- [ ] **Step 5: Commit** (z. B. „Let a stage step carry input and an answer“)

---

### Task 3: Labor — der Schritt im Labor

**Files:**
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/gamelab/internal/{LabRoundStore,LabService,LabDtos,LabController,LabExceptionHandler}.kt`
- Test: Modify `core/src/test/kotlin/org/unividuell/countdown/core/gamelab/{LabStagedFlowTest,LabRoundStoreTest,LabControllerTest}.kt`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `LabRoundStore.advanceStage(communityId: UUID, gameId: String, round: LabRound, userId: UUID, expected: Int, input: JsonNode?): Boolean`. Hängt `input ?: NullNode.instance` an; `false` auch, wenn der Tester schon einen Eintrag hat.
  - `LabRoundStore.stepsOf(communityId: UUID, gameId: String, round: LabRound, userId: UUID): List<JsonNode>` (Peek wie `stageOf`).
  - `LabEntry.steps: List<JsonNode> = emptyList()`, übernommen beim `record`; `forget` und `resetRound` leeren die Schritte wie die Stufen.
  - `LabSkipRequest(val fromStage: Int, val input: JsonNode? = null)`; `LabService.skip(…, fromStage: Int, input: JsonNode?)`.
  - `data class LabStepDto(val input: JsonNode?, val answer: GameStepAnswer?)`; `LabRoundResponse.mySteps: List<LabStepDto> = emptyList()`; `LabEntryDto.steps: List<JsonNode> = emptyList()`.

- [ ] **Step 1: Die fallenden Tests schreiben**

`LabStagedFlowTest` bekommt einen schrittgebenden Fake wie in Task 2:

```kotlin
@Test fun `the lab stores a step's input and answers it`()
    // skip(fromStage = 0, input = {"n":7}).mySteps == [LabStepDto({"n":7}, CountAnswer(7))]
@Test fun `an invalid lab step is refused and counts nothing`()      // InvalidStepException, myStage 0
@Test fun `a lab step without input stores null`()                   // input = NullNode.instance
@Test fun `no lab step after my guess`()                             // → LabStageMovedOnException
@Test fun `forgetting my guess and resetting the round clear my steps`()
@Test fun `the lab records a wrong guess when stages do not score`()
@Test fun `others' entries carry their inputs`()
```

`LabRoundStoreTest`: `advanceStage` hängt an und lehnt nach `record` ab. `LabControllerTest`: `POST …/skip` reicht `input` durch; `InvalidStepException` → `400`.

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd core && ./mvnw test -Dtest='LabStagedFlowTest,LabRoundStoreTest,LabControllerTest'` · Expected: FAIL.

- [ ] **Step 3: Implementieren**

`LabService.skip` spiegelt `PlayService.skip`: Bereich (409), `handle.step` vor dem Schreiben (400), `store.advanceStage(…, input)`. `LabService.guess`: `stagesScore` an `guessActionFor`; `adjusted` nur bei `stagesScore`; der Phase-eins-Vorschub übergibt `input = null`. `respond`: `mySteps` aus `store.stepsOf(…)` neu berechnet wie in `RoundResponses`, `LabEntryDto.steps` aus `entry.steps`. `LabExceptionHandler`: `InvalidStepException` in den 400-Handler.

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd core && ./mvnw test` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Mirror input-carrying steps in the lab“)

---

### Task 4: Audio-Pool — der erste Export

**Files:**
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/audiopool/AudioPoolQuery.kt`, `audiopool/PlayableAudio.kt`, `audiopool/internal/AudioPoolQueryService.kt`
- Modify: `core/src/main/kotlin/org/unividuell/countdown/core/audiopool/internal/AudioClipRepository.kt`
- Test: Create `core/src/test/kotlin/org/unividuell/countdown/core/audiopool/AudioPoolQueryServiceTest.kt`, `audiopool/PlayableAudioTest.kt`

**Interfaces:**
- Produces (Paket `org.unividuell.countdown.core.audiopool`), wörtlich aus der Spec:
  - `interface AudioPoolQuery { fun candidateIds(communityId: UUID?): List<UUID>; fun wav(id: UUID): ByteArray? }`
  - `fun AudioPoolQuery.playableIds(communityId: UUID): List<UUID> = candidateIds(communityId).ifEmpty { candidateIds(null) }`
  - `AudioClipRepository.idsInPool(communityId: UUID?): List<UUID>`: `ORDER BY id`, `IS NOT DISTINCT FROM`, wie `ImageRepository.idsInPool`.

- [ ] **Step 1: Die fallenden Tests schreiben** (Bauform von `ImagePoolQueryServiceTest` und `PlayableImagesTest`)

```kotlin
@Test fun `candidate ids are the pool's own, ascending, the global pool under null`()
@Test fun `wav returns the stored bytes, null for a deleted clip`()
@Test fun `a community without clips plays the global ones`()        // mockk
@Test fun `a community with clips never plays the global ones`()     // mockk
```

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd core && ./mvnw test -Dtest='AudioPoolQueryServiceTest,PlayableAudioTest'` · Expected: FAIL.

- [ ] **Step 3: Implementieren:** `@Service class AudioPoolQueryService(private val clips: AudioClipRepository) : AudioPoolQuery`, beide Methoden `@Transactional(readOnly = true)`, `wav` über `clips.findWav(id)`. KDoc wie `ImagePoolQuery`: ohne ein Wort Spielwissen.

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd core && ./mvnw test` · Expected: PASS, auch `ModularityTests`.

- [ ] **Step 5: Commit** (z. B. „Export the audio pool's playable clips“)

---

### Task 5: `echolocate` — Feld, Echo, Pins

**Files:**
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/echolocate/{Field,Echo,Pins}.kt`
- Test: Create `core/src/test/kotlin/org/unividuell/countdown/core/echolocate/{FieldTest,EchoTest,PinsTest}.kt`

**Interfaces:**
- Produces (Paket `org.unividuell.countdown.core.echolocate`):
  - `data class Cell(val col: Int, val row: Int)`; `enum class NoiseKind { BIRDS, BROOK, COW, WIND, RAIN }`; `data class NoiseSource(val cell: Cell, val kind: NoiseKind)`.
  - `data class Layout(val targets: List<Cell>, val noises: List<NoiseSource>)`; `object FieldLayout { const val ATTEMPTS = 200; const val MIN_SOURCE_DISTANCE = 2.0; const val MIN_CLIP_DISTANCE = 5.0; val KINDS = listOf(BIRDS, BROOK, COW, WIND, RAIN); fun place(random: SeededRandom, grid: Int, clips: Int, noises: Int): Layout }`.
  - `enum class Sound { CLIP, BIRDS, BROOK, COW, WIND, RAIN }`; `data class EchoHit(val sound: Sound, val clip: Int?, val delayMs: Int)`; `fun echoOf(x: Double, y: Double, layout: Layout, reach: Double, speed: Double): List<EchoHit>`.
  - `data class Pin(val x: Double, val y: Double)`; `fun distanceToCentre(pin: Pin, cell: Cell): Double`; `fun pinOf(pins: List<Pin>, targets: List<Cell>): List<Int>` (je Ziel der Index seines Pins, kleinste Summe, Entscheidung 10); `fun inBlock(pin: Pin, target: Cell, grid: Int, tolerance: Int): Boolean`.

- [ ] **Step 1: Die fallenden Tests schreiben**

```kotlin
// FieldTest
@Test fun `targets keep 5 cells apart, every source 2 from all others`()  // Seeds 1..200, clips 2, noises 6
@Test fun `the kinds go round in order`()                                 // BIRDS, BROOK, COW, WIND, RAIN, BIRDS
@Test fun `targets are drawn before the noises`()                         // gleicher Seed, clips 1 und 2:
                                                                          // erstes Ziel gleich
@Test fun `after 200 attempts a source takes the last drawn cell`()       // grid 3, clips 1, noises 8 →
                                                                          // terminiert, 9 Quellen
// EchoTest
@Test fun `a source within reach sounds after distance over speed`()      // Ping (0.5, 0.5), Ziel (3, 4):
                                                                          // d = 5 → delayMs 1667
@Test fun `a source exactly at reach sounds, one beyond does not`()
@Test fun `hits are sorted by delay, clips carry their index, noises none`()
@Test fun `a ping that reaches nothing answers with an empty list`()
// PinsTest
@Test fun `the 3 by 3 block holds its edge and refuses the next cell`()   // Ziel (5, 5): x 4.0 drin, 3.999
                                                                          // draußen, 6.999 drin, 7.0 draußen
@Test fun `a pin on the far edge belongs to the last cell`()              // x = 20.0 → Spalte 19
@Test fun `two pins are matched by the smallest sum, in either order`()   // vertauscht → [1, 0]
@Test fun `a tie keeps the pins' order`()
```

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd core && ./mvnw test -Dtest='FieldTest,EchoTest,PinsTest'` · Expected: FAIL.

- [ ] **Step 3: Implementieren**

`place`: erst `clips` Ziele, dann `noises` Störquellen, jede Zelle `Cell(col = random.nextInt(grid), row = random.nextInt(grid))`. Ein Ziel braucht `≥ MIN_CLIP_DISTANCE` zu allen Zielen, eine Störquelle `≥ MIN_SOURCE_DISTANCE` zu allen bisherigen Quellen; nach `ATTEMPTS` Fehlversuchen nimmt die Quelle die letzte gezogene Zelle. Art `KINDS[i % KINDS.size]`. `echoOf`: Treffer bei `d ≤ reach`, `delayMs = (d / speed * 1000).roundToInt()`, `sortedBy { it.delayMs }`. `inBlock` mit `col(x) = min(grid − 1, floor(x).toInt())`.

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd core && ./mvnw test` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Add echo-locate's field, echo and pin rules“)

---

### Task 6: `echolocate` — der Clip

**Files:**
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/echolocate/{ClipPrep,EchoLocateClips}.kt`
- Test: Create `core/src/test/kotlin/org/unividuell/countdown/core/echolocate/{ClipPrepTest,EchoLocateClipsTest}.kt`

**Interfaces:**
- Consumes: Task 4.
- Produces:
  - `object ClipPrep { const val WINDOW_MS = 5; const val FLOOR_SHARE = 0.1; const val ONSET_DB = 6.0; const val HOLD_WINDOWS = 3; const val PRE_ROLL_MS = 15; const val MAX_SECONDS = 3.0; const val FADE_MS = 20; fun cutFrame(mono: FloatArray, sampleRate: Int): Int; fun prepare(wav: ByteArray): ByteArray }`. `cutFrame` ist 15 ms vor dem Einsatz, nie unter 0, und `0` ohne Einsatz (wie der Spike).
  - `@Component class EchoLocateClips(private val pool: AudioPoolQuery) { fun playable(communityId: UUID): List<UUID>; fun prepared(id: UUID): ByteArray? }`; `prepared = pool.wav(id)?.let(ClipPrep::prepare)`.

- [ ] **Step 1: Die fallenden Tests schreiben**

Selbstgebaute Signale, WAV im Test über `javax.sound.sampled` gebaut, Einsatz-Vergleiche auf ein Fenster (5 ms) genau:

```kotlin
@Test fun `silence then a tone cuts 15 ms before the tone`()                // 48 kHz, 300 ms Stille, 440 Hz
@Test fun `noise then a louder tone finds the tone, not the noise`()        // Rauschen −40 dBFS, Ton −10 dBFS
@Test fun `a stereo clip is mixed to mono before it is measured`()          // Ton nur links
@Test fun `a click shorter than the hold is not an onset`()                 // 5-ms-Klick, Stille, Ton
@Test fun `without an onset nothing is cut`()                               // reine Stille → cutFrame 0,
                                                                            // Länge bleibt
@Test fun `a clip shorter than three windows passes unharmed`()             // 8 ms
@Test fun `the output is capped at 3 s, mono, 16 bit, at the pool's rate`() // 5 s Ton, 44,1 kHz, Stereo
@Test fun `it fades in and out over 20 ms`()                                // erstes und letztes Sample ≈ 0,
                                                                            // Sample bei 25 ms voll
@Test fun `a clip shorter than both fades is faded without overrun`()       // 30 ms Ton
// EchoLocateClipsTest (mockk)
@Test fun `a deleted clip prepares to null`()
@Test fun `playable reads the pool's playable ids`()
```

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd core && ./mvnw test -Dtest='ClipPrepTest,EchoLocateClipsTest'` · Expected: FAIL.

- [ ] **Step 3: Implementieren**

Dekodieren mit `AudioSystem.getAudioInputStream` (der Pool hält nur 16-Bit-PCM-WAV, siehe `WavIntake`), Kanäle mitteln nach `FloatArray`. Pegel und Boden nach Entscheidung 9; Einsatz = erstes Fenster `i`, für das `i`, `i + 1`, `i + 2` alle `> Boden + ONSET_DB` sind. Schneiden, auf `MAX_SECONDS` kürzen, linear blenden über `min(FADE_MS, Länge / 2)`. Ausgabe wie `SnippetCutter.wav`, aber Mono. KDoc am Objekt: die Regel stammt aus dem Spike (`d41a6488`), und warum nicht „5 % der Spitze“ (ein Satz).

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd core && ./mvnw test` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Cut echo-locate's clips at the first sound“)

---

### Task 7: Der Adapter `EchoLocateGameType`

**Files:**
- Create: `core/src/main/kotlin/org/unividuell/countdown/core/game/internal/EchoLocateGameType.kt`
- Test: Create `core/src/test/kotlin/org/unividuell/countdown/core/game/EchoLocateGameTypeTest.kt`
- Modify: `core/src/test/kotlin/org/unividuell/countdown/core/gamelab/LabServiceTest.kt`, `core/src/test/kotlin/org/unividuell/countdown/core/songsnippet/SongSnippetBootTest.kt`

**Interfaces:**
- Consumes: Task 1 (`context.difficulty`), Task 2 (`step`, `stagesScore`, `GameStepAnswer`, `InvalidStepException`), Task 5, Task 6.
- Produces (Paket `game.internal`):
  - `data class EchoLocateParams(val clipIds: List<UUID>, val grid: Int, val reach: Double, val speed: Double, val pings: Int, val bedDb: Double, val noiseDb: Double, val targets: List<Cell>, val noises: List<NoiseSource>, val toleranceCells: Int?)`
  - `data class EchoLocatePayload(val grid: Int, val reach: Double, val speed: Double, val pings: Int, val clips: Int, val bedDb: Double, val noiseDb: Double, val toleranceCells: Int?) : GamePayload`
  - `data class EchoLocateEcho(val hits: List<EchoHit>) : GameStepAnswer`
  - `data class EchoLocateSolution(val targets: List<Cell>, val noises: List<NoiseSource>, val toleranceCells: Int?) : GameSolution`
  - `data class EchoLocateOutcome(val distance: Double, val withinTolerance: Boolean?, val pinOf: List<Int>) : GameOutcome`
  - `@Component class EchoLocateGameType(private val clips: EchoLocateClips, private val mapper: ObjectMapper) : GameType<EchoLocateParams>`; `id = "echo-locate"`, `displayName = "Peilung"`; `companion object { GRID = 20; REACH = 12.0; SPEED = 3.0; PINGS = 3; BED_DB = -24.0; NOISE_DB = 0.0; NOISES = 6; TOLERANCE_CELLS = 1 }`.
  - Leitung: Schritt `{ "x": Double, "y": Double }`; Tipp `{ "pins": [{ "x", "y" }], "rings": [[Double]] }`.

- [ ] **Step 1: Die fallenden Tests schreiben**

Gerüst wie `PlacePatchGameTypeTest` (`random(solution, presentation, scene)`, `context(previous, phase, difficulty)`, `fields(value)`); `EchoLocateClips` gemockt (`playable` → drei IDs, `prepared` → kleine WAV-Bytes).

```kotlin
@Test fun `it is registered under a stable id and a German display name`()
@Test fun `difficulty 0 draws one clip, 1 draws two`()
@Test fun `a single playable clip draws one, whatever the difficulty`()
@Test fun `two clips are different`()
@Test fun `clips this edition had are skipped, then filled up from all`()   // drei spielbar, zwei benutzt,
                                                                            // difficulty 1 → der freie + einer
@Test fun `count and clips follow the scene seed only`()
@Test fun `positions follow the solution seed only`()                       // Bauform von GuessHueDrawTest
@Test fun `phase one freezes a tolerance of one cell, phase two none`()
@Test fun `it is not available without a playable clip`()
@Test fun `it never asks for a reveal or scores on time, and its stages only count pings`()
    // requiresReveal, scoresOnDuration false; stages == 4; stagesScore false
@Test fun `payload, step answer, solution and outcome carry exactly their fields`()
    // payload: grid, reach, speed, pings, clips, bedDb, noiseDb, toleranceCells
    // answer: hits; ein hit: sound, clip, delayMs
    // solution: targets, noises, toleranceCells; outcome: distance, withinTolerance, pinOf
@Test fun `a ping answers with the echo of every source in reach`()         // == echoOf(…)
@Test fun `a malformed ping is refused`()
    // InvalidStepException: null, {}, {"x":1}, {"x":"1","y":1}, {"x":-0.1,"y":1}, {"x":20.1,"y":1},
    // {"x":1,"y":1,"z":0}
@Test fun `one clip: a pin in the 3 by 3 block hits, the next cell misses`()
@Test fun `two clips: both pins in their blocks hit, one alone does not`()
@Test fun `two clips in either pin order give the same verdict and pinOf`()
@Test fun `the deviation is the mean distance to the cell centres`()
@Test fun `phase two has no gate`()
@Test fun `the stored guess is exactly pins and rings`()
@Test fun `malformed guesses are refused before anything is written`()
    // InvalidGuessException: ohne pins; Zusatzfeld; ein Pin zu wenig/zu viel; Pin außerhalb [0, 20];
    // Pin mit Zusatzfeld; vier Ring-Listen; zwei Radien in einer Liste bei einem Clip;
    // Radius −0.1 und 40.1; Radius als String
@Test fun `a ring without a ping is accepted`()                             // rings [[5.0]], keine Schritte
@Test fun `one asset per clip, open from the reveal`()                      // clip-0, clip-1; FromStage(0);
                                                                            // audio/wav
@Test fun `a deleted clip is missing from the assets, the other stays`()    // prepared(id0) → null
```

`LabServiceTest`: `@MockkBean lateinit var audio: AudioPoolQuery`; `candidateIds(any())` → `listOf(LAB_CLIP)`, `wav(LAB_CLIP)` → 100 ms Ton als WAV; `"echo-locate" -> {"pins":[{"x":1.5,"y":1.5}],"rings":[]}` in `aValidGuessFor`. `SongSnippetBootTest`: neun Spiele, `"echo-locate"` zwischen `"deduster"` und `"find-pattern"`, Testname „nine“.

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd core && ./mvnw test -Dtest='EchoLocateGameTypeTest,LabServiceTest,SongSnippetBootTest'` · Expected: FAIL.

- [ ] **Step 3: Implementieren**

- `isAvailable`: `clips.playable(context.communityId).isNotEmpty()`.
- `draw`: `wantsTwo = random.scene.nextDouble() < context.difficulty`; `count = if (wantsTwo && playable.size >= 2) 2 else 1`; benutzte IDs aus `previousParams`; `fresh = playable − used`; `first = random.scene.sample(fresh, min(count, fresh.size))`; `clipIds = first + random.scene.sample(playable − first, count − first.size)`. Dann `FieldLayout.place(random = random.solution, grid = GRID, clips = count, noises = NOISES)`; `toleranceCells` aus der Phase.
- `stages = pings + 1`, `stagesScore = false`, `requiresReveal = scoresOnDuration = false`.
- `step`: Eingabe streng lesen (genau `x`, `y`; `isNumber`; endlich; in `[0, grid]`), sonst `InvalidStepException`; Antwort `EchoLocateEcho(echoOf(…))`.
- `judge`: streng lesen wie `PaintRatioGameType` (`hasExactly`), sonst `InvalidGuessException`; `pinOf`, Abstände, Mittelwert; das Gate prüft **jeden** Pin mit `inBlock`; `guess = mapper.valueToTree(mapOf("pins" to …, "rings" to …))`.
- `produceAssets`: je Stelle `i` `clips.prepared(clipIds[i])` → `RoundAsset(name = "clip-$i", visibility = AssetVisibility.FromStage(0), mediaType = "audio/wav", bytes = …)`; fehlt er, `logger.warn { … }` mit ID und Stelle, und das Asset entfällt.
- KDoc am Adapter: die Decke (die Verzögerungen sind lesbar) und Ausbaustufe C als Name, je ein Satz.

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd core && ./mvnw test` · Expected: PASS, auch `ModularityTests`, `LabPointsParityTest`.

- [ ] **Step 5: Commit** (z. B. „Announce echo-locate as a game“)

---

### Task 8: Frontend-Rahmen — Schritt mit Eingabe, Schwierigkeit im Labor

**Files:**
- Modify: `webapp-vue/src/api/types.ts`, `api/rounds.ts`, `rounds/useRound.ts`, `rounds/RoundCard.vue`, `games/GameProps.ts`, `games/GameEntry.ts`, `games/__tests__/gameFixtures.ts`, `gamelab/types.ts`, `gamelab/api.ts`, `gamelab/LabControls.vue`, `pages/c/[slug]/lab/[game]/index.vue`
- Test: Modify `webapp-vue/src/api/__tests__/rounds.spec.ts`, `rounds/__tests__/useRound.spec.ts`, `rounds/__tests__/RoundCard.spec.ts`, `gamelab/__tests__/api.spec.ts`, `gamelab/__tests__/lab-controls.spec.ts`, `gamelab/__tests__/lab-page.spec.ts`

**Interfaces:**
- Consumes: Task 1–3 (Leitung).
- Produces:
  - `api/types.ts`: `export interface StepView { input: unknown; answer: unknown }`; `OtherPlayDto.steps: unknown[]`; `MyPlayDto extends Omit<OtherPlayDto, 'steps'> { steps: StepView[]; … }`.
  - `GameEntry.steps?: readonly unknown[]` (nur Eingaben, Entscheidung 11); `gameEntry()` setzt `steps: []`.
  - `GameProps.steps?: StepView[]` (die eigenen Schritte mit Antwort).
  - `GameEmits.skip: [stage: number, input?: unknown]`.
  - `skipStage(slug: string, roundNumber: number, fromStage: number, input?: unknown)`, Body `{ roundNumber, fromStage, input }`; `useRound.skip(fromStage: number, input?: unknown)`; `RoundCard`-Prop `skip?: ((fromStage: number, input?: unknown) => Promise<void>) | undefined`.
  - `gamelab/types.ts`: `LabRoundResponse.difficulty: number`, `LabRoundResponse.mySteps: StepView[]`, `LabEntryDto.steps: unknown[]`; `skipLabStage(slug, game, seed, phase, fromStage: number, input?: unknown)`, Body `{ fromStage, input }`.
  - `LabControls`-Prop `difficulty?: number | undefined`.

- [ ] **Step 1: Die fallenden Tests schreiben**

```ts
// api/__tests__/rounds.spec.ts
it('sends the step input along with the stage')        // Body {"roundNumber":4,"fromStage":1,"input":{"x":1,"y":2}}
it('sends no input field for a step without one')      // Body {"roundNumber":4,"fromStage":1}
// rounds/__tests__/useRound.spec.ts
it('passes a step input through to the server')
// rounds/__tests__/RoundCard.spec.ts
it('hands the game its own steps with answers')        // props.steps == round.me.steps
it('gives the game inputs only in entries, also for my own row')
                                                        // entries[0].steps == ['a'] bei me.steps [{input:'a',answer:1}]
it('passes a skip with input up to the page')          // game emittiert ('skip', 0, {x:1,y:2}) → skip(0, {x:1,y:2})
// gamelab/__tests__/api.spec.ts
it('sends the lab step input')
// gamelab/__tests__/lab-controls.spec.ts
it('shows the loaded round's difficulty under the seed')   // difficulty 0.7 → „Schwierigkeit 0,7“
it('shows no difficulty line without a round')
// gamelab/__tests__/lab-page.spec.ts
it('hands the game mySteps and passes a skip input to the lab')
```

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd webapp-vue && pnpm test src/api src/rounds src/gamelab` · Expected: FAIL.

- [ ] **Step 3: Implementieren**

- `RoundCard`: `entries` bildet `me` auf `{ ...me, steps: me.steps.map((step) => step.input) }` ab; `:steps="round?.me?.steps ?? []"`; `onSkip(fromStage, input)` ruft `props.skip?.(fromStage, input)`.
- Laborseite: `skip(fromStage, input)`; `:steps="round.mySteps"`; der Platzhalter-Eintrag in `gameEntries` bekommt `steps: current.mySteps.map((step) => step.input)`; `LabControls :difficulty="round?.difficulty"`.
- `LabControls`: Zeile `data-test="lab-difficulty"` unter dem Seed-Formular, Text `Schwierigkeit ${new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(difficulty)}`, Stil wie `lab-award-rule`.
- `song-snippet` bleibt unverändert (sie emittiert ohne Eingabe).

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd webapp-vue && pnpm test && pnpm lint && pnpm typecheck` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Carry step input and lab difficulty in the client“)

---

### Task 9: `echo-locate` im Frontend — Typen, Sonar, Entwurf, Rangliste

**Files:**
- Create: `webapp-vue/src/games/echolocate/{types,sonar,draft,scoreboard}.ts`
- Test: Create `webapp-vue/src/games/echolocate/__tests__/{types,sonar,draft,scoreboard}.spec.ts`

**Interfaces:**
- Consumes: `fingerprint` aus `games/drafts.ts`, `rowHead` (`games/scoreboardColumns.ts`), `withTicks` (`games/ranking.ts`), `GameEntry`, `AwardRule`.
- Produces:
  - `types.ts`:
    - `interface Point { x: number; y: number }`, `interface Cell { col: number; row: number }`, `type NoiseKind = 'BIRDS' | 'BROOK' | 'COW' | 'WIND' | 'RAIN'`, `type Sound = 'CLIP' | NoiseKind`.
    - `interface EchoLocatePayload { grid: number; reach: number; speed: number; pings: number; clips: 1 | 2; bedDb: number; noiseDb: number; toleranceCells: number | null }`
    - `interface EchoHit { sound: Sound; clip: number | null; delayMs: number }`
    - `interface EchoLocateSolution { targets: Cell[]; noises: { cell: Cell; kind: NoiseKind }[]; toleranceCells: number | null }`
    - `interface EchoLocateOutcome { distance: number; withinTolerance: boolean | null; pinOf: number[] }`
    - `interface EchoLocateGuess { pins: Point[]; rings: number[][] }`
    - `asEchoLocatePayload(raw: unknown): EchoLocatePayload | null`, `asEcho(raw: unknown): EchoHit[] | null` (liest `{hits}`), `asPing(raw: unknown, grid: number): Point | null`, `asEchoLocateSolution(raw: unknown): EchoLocateSolution | null`, `asEchoLocateOutcome(raw: unknown, clips: number): EchoLocateOutcome | null`, `asEchoLocateGuess(raw: unknown, payload: EchoLocatePayload): EchoLocateGuess | null` (die Regeln von `judge`).
  - `sonar.ts`: `waveRadius(startMs: number, nowMs: number, speed: number, reach: number): number | null` (`null` vor dem Start und jenseits von `reach`); `ringRadius(startMs: number, tapMs: number, speed: number): number | null` (`null` vor dem Start); `toCell(clientX: number, clientY: number, rect: DOMRect, grid: number): Point` (auf `[0, grid]` geklemmt).
  - `draft.ts`: `interface EchoDraft { rings: number[][]; pins: Point[] }`; `draftPrefix(userId: string): string` (`echo-locate:draft:<userId>:`); `draftKey(input: { userId: string; assetUrl: string }): string`; `loadDraft(storage: Storage | null, key: string, payload: EchoLocatePayload): EchoDraft | null`; `saveDraft(storage: Storage | null, key: string, draft: EchoDraft, now?: number): void`. Format `{ v: 1, at, rings, pins }`, wie `draft.ts` von `paint-ratio`.
  - `scoreboard.ts`: `interface ScoreRow extends ScoreboardRow { distanceLabel: string | null; guess: EchoLocateGuess | null; pings: Point[]; pinOf: number[] | null }`; `formatDistance(cells: number, clips: number): string`; `scoreRows(input: { entries: readonly GameEntry[]; awardRule: AwardRule | null; mineUserId: string | null; payload: EchoLocatePayload }): ScoreRow[]`.

- [ ] **Step 1: Die fallenden Tests schreiben**

```ts
// types.spec.ts — je Einengung: gültig durch, it.each der Ablehnungen → null
it('narrows a payload with one or two clips')       // clips 3, 0, '1'; toleranceCells 1.5; reach NaN → null
it('narrows an echo answer')                        // sound 'VOICE'; clip bei einer Störquelle; delayMs -1 → null
it('reads a ping inside the field only')            // x -0.1, 20.1, '1', Zusatzfeld → null
it('narrows a guess like the server judges it')     // die Ablehnungen aus Task 7 (judge)
it('narrows solution and outcome')                  // pinOf mit falscher Länge → null
// sonar.spec.ts
it('grows the wave at its speed and stops at its reach')   // speed 3: nach 2 s Radius 6; nach 4,1 s null
it('has no wave and no ring before the start')
it('turns a tap time into a ring radius')                  // 1500 ms nach dem Start → 4,5
it('maps a pointer to cell units and clamps it')
// draft.spec.ts (Bauform von paintratio/__tests__/draft.spec.ts)
it('keeps rings and pins per player and round')
it('drops a draft that does not fit the payload')          // zu viele Pins, Ring-Liste über pings, kaputtes JSON
// scoreboard.spec.ts
it('ranks by distance, give-ups last, userId as tiebreak')
it('labels the distance with one decimal, the mean of two with Ø')   // 2.345 → „2,3“; zwei Clips → „Ø 2,3“
it('reads every player's pings from their steps')
it('keeps a row with an unreadable guess or outcome, last, without pings')
```

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd webapp-vue && pnpm test src/games/echolocate` · Expected: FAIL.

- [ ] **Step 3: Implementieren** — Einengung im Stil von `paintratio/types.ts` (`isRecord`, `hasExactly`, `isFiniteNumber`); `formatDistance` mit `Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })`; `scoreRows` wie in `paint-ratio`: `rowHead`, Sortierung, `withTicks`.

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd webapp-vue && pnpm test && pnpm lint && pnpm typecheck` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Add echo-locate's client types, sonar, draft and ranking“)

---

### Task 10: `echo-locate` im Frontend — der Klang

**Files:**
- Create: `webapp-vue/src/games/echolocate/{noise,engine}.ts`, `games/echolocate/sounds/{brook.mp3,cow.mp3,CREDITS.md}`
- Test: Create `webapp-vue/src/games/echolocate/__tests__/{noise,engine}.spec.ts`

**Interfaces:**
- Consumes: `audioGraph`, `START_LOOKAHEAD_SECONDS` aus `@/ui/audio`; `EchoHit`, `NoiseKind` aus Task 9.
- Produces:
  - `noise.ts` (aus dem Spike, ohne `babble` und ohne Einsatz-Schnitt; der Server schneidet): `REF_RMS = 0.1`, `BURST_SECONDS = 1.3`, `rms(samples: Float32Array): number`, `levelled(samples: Float32Array): Float32Array` (auf `REF_RMS`), `bedSamples(rate: number): Float32Array` (rosa, nahtlose Schleife), `burstSamples(kind: 'BIRDS' | 'WIND' | 'RAIN', rate: number): Float32Array`, `dbToGain(db: number): number`.
  - `engine.ts`: `interface Shot { buffer: AudioBuffer; delayMs: number; gain: number }`; `interface EchoSounds { clips: (AudioBuffer | null)[]; noises: Record<NoiseKind, AudioBuffer> }`; `shotsOf(hits: readonly EchoHit[], sounds: EchoSounds, noiseDb: number): Shot[]` (ein `CLIP` ohne Puffer entfällt); `class EchoEngine { constructor(ctx: AudioContext); get headStartMs(): number; startBed(buffer: AudioBuffer, gain: number): void; ping(shots: readonly Shot[]): number /* ms ab jetzt bis zum Ende des letzten Schusses */; hush(): void; dispose(): void }`; `loadSounds(ctx: AudioContext, clipSrcs: readonly (string | null)[]): Promise<EchoSounds & { bed: AudioBuffer }>`.

- [ ] **Step 1: Bach und Kuh beschaffen** — **Clemens** wählt zwei kurze Aufnahmen (Bach, Kuh; CC0, CC BY oder CC BY-NC), Entscheidung 12. Ablegen als `sounds/brook.mp3` und `sounds/cow.mp3`, je höchstens ~2 s; `CREDITS.md` wie `copyblocks/sounds/CREDITS.md`. Bis dahin bleibt der Task hier stehen.

- [ ] **Step 2: Die fallenden Tests schreiben**

```ts
// noise.spec.ts
it.each(['BIRDS', 'WIND', 'RAIN'])('%s bursts are audible, finite and at the reference loudness')
    // 48 kHz: Länge = round(1.3 × rate), kein NaN, rms ≈ REF_RMS, nicht still (max |s| > 0.01)
it('the bed loops at the reference loudness')
it('levels a quiet clip up to the reference loudness')
// engine.spec.ts
it('gives every noise kind a sound')                       // loadSounds mit Fake-Context: alle fünf NoiseKind
                                                            // haben einen Puffer
it('maps hits to shots, noises at the noise level')        // shotsOf: delayMs übernommen, gain = dbToGain(noiseDb),
                                                            // Clips gain 1
it('skips a clip whose sound is missing')                  // clips [null] → kein Schuss, kein Wurf
it('schedules every shot at lookahead plus its delay')     // Fake-Context, currentTime 2: start(2 + 0.05 + d)
it('reports when the last shot ends')                      // ping(…) == max(delayMs + duration × 1000) + Vorlauf
it('puts output latency into the head start')              // outputLatency 0.1, baseLatency 0.01 → 160 ms
```

Fake-Context nach `.claude/guidelines/frontend-state.md` (*Testing*): `vi.resetModules()` und dynamischer Import pro Fall, wo `audioGraph` im Spiel ist.

- [ ] **Step 3: Laufen lassen, sie scheitern** — Run: `cd webapp-vue && pnpm test src/games/echolocate` · Expected: FAIL.

- [ ] **Step 4: Implementieren** — `noise.ts` und `EchoEngine` aus dem Spike übernehmen (Master-Gain, Limiter, Vorlauf); jeder Schreibindex in ein `Float32Array` ganzzahlig. `loadSounds`: Bach und Kuh per `?url`-Import, `fetch` + `decodeAudioData`, dann `levelled`; synthetische Arten aus `burstSamples`; Clips aus den Blob-URLs, ein gescheiterter Clip wird `null`.

- [ ] **Step 5: Laufen lassen, sie bestehen** — Run: `cd webapp-vue && pnpm test && pnpm lint && pnpm typecheck` · Expected: PASS.

- [ ] **Step 6: Commit** (z. B. „Add echo-locate's noise, sounds and audio engine“)

---

### Task 11: `echo-locate` im Frontend — der Ablauf

**Files:**
- Create: `webapp-vue/src/games/echolocate/flow.ts`
- Test: Create `webapp-vue/src/games/echolocate/__tests__/flow.spec.ts`

**Interfaces:**
- Consumes: Task 9 (`Point`, `EchoDraft`, `EchoLocateGuess`, `ringRadius`).
- Produces:
  - `interface Wave { at: Point; startMs: number | null; endMs: number | null }` (`null`: vom Server, ohne Welle)
  - `type FlowPhase = 'closed' | 'pinging' | 'loading' | 'wave' | 'pinning'`
  - `interface FlowState { phase: FlowPhase; clips: number; pings: number; waves: Wave[]; rings: number[][]; pins: Point[]; pending: Point | null }`
  - `type Effect = { kind: 'unlock' } | { kind: 'ping'; stage: number; at: Point } | null`
  - `const LIFT_RADIUS = 1.2`
  - `initialFlow(input: { clips: number; pings: number; steps: readonly Point[]; draft: EchoDraft | null }): FlowState` (immer `closed`; Ringe nur für vorhandene Wellen)
  - `tap(state: FlowState, at: Point, tMs: number, speed: number): { state: FlowState; effect: Effect }`
  - `landed(state: FlowState, startMs: number, endMs: number): FlowState` (die Antwort des offenen Pings ist da)
  - `refused(state: FlowState): FlowState` (der offene Ping kam nicht durch)
  - `synced(state: FlowState, steps: readonly Point[]): FlowState` (Server-Schritte ohne Welle übernehmen)
  - `settle(state: FlowState, nowMs: number): FlowState`
  - `statusLine(state: FlowState): string`
  - `guessOf(state: FlowState): EchoLocateGuess | null` (`null`, solange Pins fehlen)

- [ ] **Step 1: Die fallenden Tests schreiben** (die Feld-Liste der Spec, ohne Canvas)

```ts
it('opens with the first tap and pings nothing')             // closed → pinging, Effect unlock
it('a tap pings at its spot and counts the ping at once')    // Effect ping {stage 0}, phase loading
it('ignores taps while the sonar loads')                     // zweiter Tipp: kein Effect
it('marks rings during the wave, at most clips of them')     // clips 1: zweiter Tipp in der Welle ohne Wirkung
it('marks no ring before the wave starts')                   // tMs < startMs
it('measures a ring from the wave start at the tap time')    // speed 3, 1500 ms → 4,5
it('after the wave the next tap is the next ping')           // tMs ≥ endMs: Effect ping {stage 1}
it('after the last wave a tap sets a pin')
it('lifts a pin by tapping it, sets none beyond clips')      // < 1,2 hebt ab; dritter Pin bei clips 2: nichts
it('a refused ping is not spent')                            // refused → pinging, waves unverändert
it('takes server steps it did not ping, without a wave')     // synced
it('resumes from the server steps and the draft')            // 3 Schritte + Draft-Pins → nach Öffnen pinning
it('follows the status line')                                // alle fünf Texte aus den Global Constraints
it('makes a guess only with all pins, with rings per ping')  // guessOf: rings[i] gehört zu Welle i
```

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd webapp-vue && pnpm test src/games/echolocate/__tests__/flow.spec.ts` · Expected: FAIL.

- [ ] **Step 3: Implementieren** — rein, ohne Vue. `tap` ruft zuerst `settle(state, tMs)`: ein Tipp nach dem Ende einer Welle ist der nächste Ping oder Pin.

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd webapp-vue && pnpm test && pnpm lint && pnpm typecheck` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Model echo-locate's tap flow as a pure state machine“)

---

### Task 12: `echo-locate` im Frontend — Feld und Brett

**Files:**
- Create: `webapp-vue/src/games/echolocate/{SonarField,EchoLocateRules,EchoLocateBriefing,EchoLocateBoard}.vue`
- Test: Create `webapp-vue/src/games/echolocate/__tests__/{SonarField,EchoLocateBoard}.spec.ts`

**Interfaces:**
- Consumes: Task 9–11; `HoldButton` (`ready`, `disabled`, `label`, `@confirm`), `InfoBox`, `AwardBox`, `deviceStorage`.
- Produces:
  - `SonarField.vue`: Props `grid: number; speed: number; reach: number; waves: Wave[]; rings: number[][]; pins: Point[]; pending: Point | null; covered: boolean; solution?: EchoLocateSolution | null; otherPins?: Point[]; links?: [Point, Cell][]`; Emit `tap: [at: Point, tMs: number]` (`tMs = event.timeStamp`). Zeichnet wie `RadarField.vue` des Spikes ohne Nebel und ohne Auto-Echos; Wellen nur für `startMs !== null`; Clips grün, in Phase eins ihr 3 × 3-Block; Störquellen als `V B K W R`.
  - `EchoLocateBriefing.vue`: Props `awardRule`, `awardPoints`, `toleranceCells: number | null`; Texte aus den Global Constraints.
  - `EchoLocateBoard.vue`: Props `payload: EchoLocatePayload; steps: StepView[]; clipSrcs: (string | null)[]; draftKey: string | null; disabled: boolean; awardRule; awardPoints`; Emits `guess: [EchoLocateGuess]`, `skip: [stage: number, input: Point]`.

- [ ] **Step 1: Die fallenden Tests schreiben**

`SonarField.spec.ts` (`getContext` gestubbt wie in `LayerCanvas.spec.ts`, `getBoundingClientRect` gemockt):

```ts
it('emits taps in cell units with the event time')
```

`EchoLocateBoard.spec.ts` (`EchoEngine` und `loadSounds` per `vi.mock` ersetzt, `performance.now` gesteuert, `deviceStorage` wie in `PaintRatioBoard.spec.ts`):

```ts
it('shows how many clips hide in the field')                 // „1 Spruch“, „2 Sprüche“
it('unlocks the sound with the first tap and pings nothing')  // audioSession „playback“, wo vorhanden; kein emit
it('pings with a skip carrying the spot')                    // emitted('skip') == [[0, {x, y}]]
it('starts the wave once the step's answer arrives')         // steps wächst → engine.ping mit shotsOf(hits)
it('gives up a ping the server did not take')                // disabled true → false ohne neuen Schritt: Zeile
                                                              // wieder „Ping + Markieren · noch 3“
it('restores pings from the server and rings and pins from the draft')
it('holds to hand in exactly the pins and rings per ping')   // HoldButton disabled bis alle Pins; confirm →
                                                              // emitted('guess') == [[{pins, rings}]]
it('saves rings and pins as a draft')
it('stays silent at a missing clip')                         // clipSrcs [null] → kein Wurf
```

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd webapp-vue && pnpm test src/games/echolocate` · Expected: FAIL.

- [ ] **Step 3: Implementieren**

- Brett: `flow` als `shallowRef` (`initialFlow` aus `steps` und Entwurf); Tipp → `tap(…)` → Wirkung: `unlock` setzt `navigator.audioSession.type = 'playback'` (wo vorhanden), holt `audioGraph()`, `loadSounds`, startet das Grundrauschen mit `dbToGain(bedDb)`; `ping` emittiert `skip`.
- `watch(() => props.steps.length)`: wächst `steps` um den offenen Ping, `engine.ping(shotsOf(asEcho(answer) ?? [], …))` und `landed(state, now + engine.headStartMs, now + headStart + Dauer)`; sonst `synced`. `watch(() => props.disabled)`: von `true` auf `false` ohne neuen Schritt → `refused`.
- `settle` über einen Zeitgeber bis `endMs`; Wellen zeichnet `SonarField` per `requestAnimationFrame`, solange eine läuft.
- Entwurf (Ringe, Pins) bei jeder Änderung speichern; `HoldButton` „Abgeben“ in einem `size-24`-Rahmen wie bei `paint-ratio`, `disabled` bis `guessOf` ≠ `null`.
- `onBeforeUnmount`: `engine.dispose()`.

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd webapp-vue && pnpm test && pnpm lint && pnpm typecheck` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Add echo-locate's sonar field and board“)

---

### Task 13: `echo-locate` im Frontend — Auflösung, Spiel, Registrierung

**Files:**
- Create: `webapp-vue/src/games/echolocate/{EchoLocateScoreboard,EchoLocateReveal,EchoLocateGame}.vue`
- Modify: `webapp-vue/src/games/registry.ts`, `webapp-vue/src/gamelab/games.ts`
- Test: Create `webapp-vue/src/games/echolocate/__tests__/{EchoLocateReveal,EchoLocateGame}.spec.ts`

**Interfaces:**
- Consumes: Task 8–12; `RevealScoreboard`, `revealChoreography.ts`, `useRevealArming`, `useRevealedLive`, `useSealedAsset`, `sweepDrafts`, `clearDraft`.
- Produces:
  - `EchoLocateScoreboard.vue`: `RevealScoreboard` mit der Spalte `distance` (`Abstand`), Fakt `±1 Zelle` in Phase eins, antippbare Namen (Emit `select: [userId: string]`).
  - `EchoLocateReveal.vue`: Props `payload, solution, rows: ScoreRow[], live, animate, mineUserId`; Karte (`SonarField` mit `solution`, `otherPins`, `covered = false`) und Rangliste. Ein angetippter Name zeigt dessen Ping-Mitten, Ringe, Pins und je eine Linie Pin → Clip nach `pinOf`; ein zweiter Tipp nimmt sie weg.
  - `EchoLocateGame.vue`: Registry-Eintrag; Brett ohne Lösung, Auflösung mit Lösung.
  - `'echo-locate': EchoLocateGame` in `gameComponents`; `{ id: 'echo-locate', title: 'Peilung' }` in `labGameList` nach `paint-ratio`.

- [ ] **Step 1: Die fallenden Tests schreiben**

```ts
// EchoLocateReveal.spec.ts
it('shows clips, their blocks in phase one, the noises and all pins')
it('shows a tapped player's pings, rings, pins and links, and hides them again')
it('heads the distance with ±1 Zelle in phase one only')
// EchoLocateGame.spec.ts
it('shows the board until the solution arrives')
it('shows the reveal once there is a solution, also for a closed round without own guess')
it('emits the board's guess and skip as its own')
it('opens clip-1 only for two clips')                        // ein Clip: kein Abruf von clip-1
it('plays on when a clip asset fails')                       // clip-0 404 → clipSrcs [null], kein Fehler
it('keys the draft by mineUserId and clip-0's address and clears it with the solution')
it('renders nothing playable without a readable payload')   // „Diese Runde lässt sich hier nicht anzeigen.“
it('is registered for rounds and the lab')
```

- [ ] **Step 2: Laufen lassen, sie scheitern** — Run: `cd webapp-vue && pnpm test src/games/echolocate` · Expected: FAIL.

- [ ] **Step 3: Implementieren** — Aufbau wie `PaintRatioGame.vue`: Einengen; `useSealedAsset(() => props.assets, 'clip-0')` und `useSealedAsset(() => (payload.value?.clips === 2 ? props.assets : undefined), 'clip-1')`; Entwurfsschlüssel aus `props.assets.url('clip-0')`; `rows` aus `scoreRows`; `live = awardRule === 'CLOSEST_ONLY'`; `animate = useRevealedLive(solved)`; Takte der Auflösung wie `PaintRatioReveal` (`SOLUTION_DELAY_MS`, `FADE_MS`).

- [ ] **Step 4: Laufen lassen, sie bestehen** — Run: `cd webapp-vue && pnpm test && pnpm lint && pnpm typecheck` · Expected: PASS.

- [ ] **Step 5: Commit** (z. B. „Register echo-locate in rounds and the lab“)

---

### Task 14: Doku nachziehen, Gesamtlauf, Handprobe

**Files:**
- Modify: `.claude/guidelines/game-rounds.md`: unter „Stages generalise the framework, not the game“ der Schritt mit Daten (`step`, Antworten neu berechnet statt gespeichert, `steps.size == stage`), `stagesScore` trennt „Stufen sind die Wertung“ von „Stufen zählen Schritte“; neuer Abschnitt zur Schwierigkeit: der Rahmen sagt, wie schwer, das Spiel, was das heißt; der erste Auftritt ist der leichteste; nicht gespeichert, nur ihre Wirkung.
- Modify: `.claude/guidelines/game-lab.md`: im Labor folgt die Schwierigkeit aus dem Seed, nicht aus einem eigenen Regler, und nicht aus `GameRandom`.
- Modify: `.claude/guidelines/frontend-state.md`, Abschnitt *Sound*: Störgeräusche entstehen im Browser (`games/echolocate/noise.ts`) und werden mit dem Clip auf eine Lautheit gebracht; ein Schreibindex in ein typisiertes Array muss ganzzahlig sein (`arr[1.5] = x` wird stillschweigend verworfen, das Sample bleibt still).
- Modify: `docs/superpowers/specs/2026-10-25-echo-locate-design.md`: Status `umgesetzt (Datum)`.

- [ ] **Step 1: Doku schreiben** (je wenige Sätze, englisch in den Guidelines).

- [ ] **Step 2: Gesamtlauf**

Run: `cd core && ./mvnw clean test` und `cd webapp-vue && pnpm test && pnpm lint && pnpm typecheck && pnpm build`
Expected: alles grün.

- [ ] **Step 3: Commit** (z. B. „Note step input and difficulty in the guidelines“)

- [ ] **Step 4: Handprobe im Labor — für Clemens, auf dem Handy**

Nicht im Browser-Pane prüfbar (siehe *Global Constraints*). Die Liste: Seeds mit Schwierigkeit 0 und ≥ 0,5 (ein und zwei Sprüche); drei Pings, markieren, Pins setzen und abheben, abgeben; Neuladen mitten in einer Welle und nach dem dritten Ping; iPhone mit Stummschalter; Bluetooth-Kopfhörer; Auflösung mit mehreren Testern, Namen antippen; ein im Pool gelöschter Clip; Pegel von Bach und Kuh gegen die synthetischen Arten; Takte.
