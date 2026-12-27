# Trailer 1 – Silvester: Bauplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Trailer 1 (Silvester, hell, 1:36) als `t1-silvester/out/trailer-t1-v1.mp4` rendern, auf
einem gemeinsamen Schnitt-Kern, mit dem Trailer 2 unverändert weiter rendert.

**Architektur:** Der Render-Kern wandert aus `t2-start/comp.html` nach `assets/trailer/engine/` (klassische
Skripte, weil `comp.html` über `file://` lädt und ES-Module dort blockiert sind). Jede `comp.html`
ruft nur noch `Trailer.start({...})` mit ihrer Schnittliste. `render.mjs` mischt den Ton nach einer
Audio-Schnittliste. Aufnahme-Helfer wandern aus `t2-start/motion.mjs` nach `lib.mjs`.

**Tech Stack:** Node (≥ 22, `node --test`), playwright-core mit installiertem Chrome, ffmpeg.

**Spec:** `assets/trailer/t1-silvester/CONCEPT.md`

## Globale Vorgaben

- Alle Pfade relativ zu `assets/trailer/`. Befehle laufen aus `assets/trailer/`, außer wo anders angegeben.
- 1080×1920, 30 fps, Schrift `var(--app-font)` (Systemschrift, wie v5).
- Raster Trailer 1: `T(n) = 0.05 + n * 2.1812`, Schlag `0.5453`; Drop = `T(10)` = 21,86 s.
- Musik T1: `music/nature-report-146972.mp3` (96,05 s, ganz). Gag: `music/gag-source.flac` ab 1,75 s,
  Länge 1,89 s, Einsatz bei `T(37)` = 80,75 s. Ducking: Pegel 0,2, 0,3 s abwärts, 0,6 s aufwärts.
- Nie sichtbar: „daily“, `daily.unividuell.org` (Ausnahme: Trailer 2). Nie im Repo im Klartext: der Gag-Spruch.
- Medien, Renders, `state.json` bleiben ungetrackt (`assets/trailer/.gitignore`). Nichts pushen.
- Kommentare und Commits englisch, knapp. Commit-Identität `cleemansen@gmail.com`, Trailer `Co-Authored-By` des
  ausführenden Modells.
- Lokale App: Backend `:8080`, Vite `:5173` laufen (prüfen mit `curl -s -o /dev/null -w '%{http_code}' localhost:5173/` → `200`).

## Review Focus

1. **Name leakt in eine Aufnahme:** Ein Header oder Titel zeigt „daily“. Erwartet wird, dass die
   Aufnahme abbricht statt still zu speichern. Abgedeckt durch `assertNoName` in Task 4.
2. **Trailer 2 rendert nach dem Umbau anders:** Erwartet werden bildgleiche Stichproben.
   Abgedeckt durch den Referenz-Vergleich in Task 1.
3. **Prod-Seite hat sich geändert:** Das Original zeigt an einem anderen Tag etwas anderes als
   „Spielfrei“. Erwartet wird, dass eine vorhandene Aufnahme nicht überschrieben wird. Abgedeckt
   durch den Schutz ohne `--force` in Task 5.
4. **Schnitt neben dem Schlag:** Abschnittsgrenzen müssen auf `frameOf(T(n))` liegen. Abgedeckt
   durch den Rastertest in Task 7.
5. **Gag-Ton verrutscht oder Musik bleibt leise:** Erwartet werden der Gag genau bei 80,75 s und volle
   Musik ab 82,94 s. Abgedeckt durch den Test auf `audioArgs` in Task 3.

---

### Task 1: Gemeinsamen Kern herauslösen (Trailer 2 bildgleich)

**Files:**
- Create: `engine/engine.css`, `engine/engine.js`, `check-frames.mjs`
- Modify: `t2-start/comp.html` (nur noch Schnittliste + `Trailer.start`)

**Interfaces:**
- Produces: `window.Trailer.start(cfg)` mit
  `cfg = { fps: 30, end: number, music: string | AudioSpec, clips: Record<string, number>, timeline: Shot[], theme?: 'dark' | 'light' }`.
  Setzt `window.totalFrames`, `window.renderFrame(frame)`, `window.MUSIC` bzw. `window.AUDIO`, `window.timeline`
  (Shots mit `first`/`last`).
- `Shot` wie in v5 (`t`, `clip`/`src`, `from`, `rate`, `cams`, `ease`, `caption`, `captionUntil`,
  `fadeIn`, `fadeOut`, `flash`, `dof`, `scale`). Neu: `card` darf `string` **oder**
  `(secondsIn) => string` sein. Damit entfällt `logo: true`, `logoCard` bleibt in `t2-start/comp.html`.
- `window.cam(cx, cy, w, rot = 0)` global.
- `check-frames.mjs`: `node check-frames.mjs <trailer> save <dir>` und
  `node check-frames.mjs <trailer> compare <dir>`, rendert PNGs der Frames `first+2` und `last-2`
  jedes Shots. Gibt `identical N/N` aus und endet mit Code 1 bei Abweichung.

- [ ] **Step 1:** `check-frames.mjs` schreiben (nutzt dieselbe Seite wie `render.mjs`, `page.screenshot({ type: 'png' })`).
- [ ] **Step 2:** Referenz vor dem Umbau: `node check-frames.mjs t2-start save t2-start/preview/ref`.
  Erwartet: N PNGs (2 × Shot-Anzahl der v5-Timeline).
- [ ] **Step 3:** Stil und Bühne (die `.layer`-Divs) nach `engine/engine.css` / `engine/engine.js`
  verschieben. Die Bühne baut `start()` ins `body`. Laden, `place`, Kamera, Karten, Caption, Blenden
  und `frameOf` kommen aus `t2-start/comp.html`, unverändert in der Logik.
- [ ] **Step 4:** `t2-start/comp.html` auf
  `<link rel="stylesheet" href="../engine/engine.css"><script src="../engine/engine.js"></script>`
  und einen `Trailer.start({...})`-Aufruf reduzieren. Der Logo-Shot wird zu `{ t: B(68), card: logoCard, flash: 0.5 }`.
- [ ] **Step 5:** `node check-frames.mjs t2-start compare t2-start/preview/ref`. Erwartet: `identical N/N`, Exit 0.
- [ ] **Step 6:** Commit `Split the trailer engine out of the edit list`.

### Task 2: Kern für Trailer 1: Theme, Platzhalter, Terminal

**Files:**
- Create: `engine/terminal.js`, `engine/terminal.test.cjs`
- Modify: `engine/engine.css`, `engine/engine.js`

**Interfaces:**
- Consumes: `Trailer.start` aus Task 1.
- Produces:
  - `cfg.theme: 'light'` setzt `#stage[data-theme=light]`: Bühne und Karte `#fff`, Schrift `#18181b`,
    Caption dunkel mit weißem Schein, Vignette auf ≤ 25 % Deckkraft. `'dark'` (Default) = v5.
  - Blenden folgen dem Theme: `fadeIn`/`fadeOut` gehen in `light` auf Weiß, in `dark` auf Schwarz.
  - Shot `{ placeholder: 'Trophäe' }` → Karte im Theme mit gestricheltem Rahmen und dem Text
    `Platzhalter · Trophäe`.
  - Shot `{ terminal: TerminalLine[] }`, `TerminalLine = { at: number /* s ab Shot-Start */, text: string, kind: 'cmd' | 'log' }`.
    Schwarz in jedem Theme, Monospace, Prompt `$ ` vor `cmd`.
  - `terminalState(lines, secondsIn, { typeCps = 28, maxLines = 22 }) -> { rows: string[], cursor: boolean }`
    in `engine/terminal.js`. Klassisches Skript, das zusätzlich `module.exports = { terminalState }`
    setzt, wenn `module` existiert. Regeln: Ein `cmd` erscheint ab `at` Zeichen für Zeichen mit
    `typeCps`. Ein `log` erscheint ab `at` ganz. Sichtbar sind die letzten `maxLines` Zeilen. Der
    Cursor blinkt mit 2 Hz am Ende der letzten Zeile.

- [ ] **Step 1: Failing test** `engine/terminal.test.cjs`:

```js
const { test } = require('node:test'); const assert = require('node:assert')
const { terminalState } = require('./terminal.js')
const L = [{ at: 0, text: 'rm firebase.json', kind: 'cmd' }, { at: 1, text: 'log a', kind: 'log' }]
test('typing', () => assert.deepEqual(terminalState(L, 0.25, { typeCps: 20 }).rows, ['$ rm fi']))
test('log appears whole', () => assert.deepEqual(terminalState(L, 1.0).rows, ['$ rm firebase.json', 'log a']))
test('nothing before start', () => assert.deepEqual(terminalState(L, -0.1).rows, []))
test('scrolls', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ at: 0, text: `l${i}`, kind: 'log' }))
  const rows = terminalState(many, 1, { maxLines: 22 }).rows
  assert.equal(rows.length, 22); assert.equal(rows[21], 'l29')
})
```

- [ ] **Step 2:** `node --test engine/` → FAIL (`terminalState` fehlt).
- [ ] **Step 3:** `terminalState` implementieren, im Kern rendern (eigene `.layer#term`), Theme und Platzhalter ergänzen.
- [ ] **Step 4:** `node --test engine/` → PASS. `node check-frames.mjs t2-start compare t2-start/preview/ref` → weiter `identical N/N`.
- [ ] **Step 5:** Commit `Add light theme, placeholder and terminal shots`.

### Task 3: Audio-Schnittliste in `render.mjs`

**Files:**
- Create: `audio.mjs`, `audio.test.mjs`
- Modify: `render.mjs`

**Interfaces:**
- Produces: `AudioSpec = { music: string, overlays?: Overlay[] }`,
  `Overlay = { src: string, at: number, from?: number, duck?: { level: number, down: number, up: number, until: number } }`
  (Sekunden; `until` = Zeitpunkt, an dem die Musik wieder voll ist).
- `audioArgs(spec) -> string[]`: ffmpeg-Eingabe- und Filter-Argumente ab den Audio-Eingängen (Index 1 ff.).
  Liefert für `{ music }` ohne Overlays genau `['-i', music]` und `-map 1:a`, damit Trailer 2 gleich klingt.
  Mit Overlay: Musik-Lautstärke als stückweise lineare `volume=…:eval=frame`-Kurve
  (1 → `level` in `[at-down, at]`, `level` bis Overlay-Ende, → 1 bis `until`). Das Overlay wird mit `atrim=start=from`,
  `adelay` = `at` in ms und `amix=inputs=2:normalize=0` gemischt.
- `render.mjs` liest `window.AUDIO ?? { music: window.MUSIC }`.

- [ ] **Step 1: Failing test** `audio.test.mjs`:

```js
import { test } from 'node:test'; import assert from 'node:assert'; import { audioArgs } from './audio.mjs'
test('plain music unchanged', () => assert.deepEqual(audioArgs({ music: 'm.mp3' }), ['-i', 'm.mp3', '-map', '1:a']))
test('gag ducked', () => {
  const a = audioArgs({ music: 'm.mp3', overlays: [{ src: 'g.flac', at: 80.75, from: 1.75,
    duck: { level: 0.2, down: 0.3, up: 0.6, until: 82.94 } }] }).join(' ')
  assert.match(a, /-i g\.flac/); assert.match(a, /atrim=start=1\.75/); assert.match(a, /adelay=80750/)
  assert.match(a, /amix=inputs=2:normalize=0/); assert.match(a, /80\.45/); assert.match(a, /82\.94/)
})
```

- [ ] **Step 2:** `node --test audio.test.mjs` → FAIL.
- [ ] **Step 3:** `audioArgs` implementieren und in `render.mjs` statt `'-i', MUSIC` einsetzen
  (Video bleibt `-map 0:v`, Audio aus `audioArgs`).
- [ ] **Step 4:** `node --test audio.test.mjs` → PASS. Gegenprobe: `node render.mjs t2-start out/t2-check.mp4`,
  `ffprobe` meldet ≈ 30,53 s, Audiospur vorhanden.
- [ ] **Step 5:** Commit `Mix trailer audio from an edit list`.

### Task 4: Aufnahme-Helfer teilen, helles Farbschema, Namensschutz

**Files:**
- Modify: `lib.mjs`, `record.mjs`, `t2-start/motion.mjs`

**Interfaces:**
- Produces in `lib.mjs`:
  - `open({ scale, state, theme = 'dark' })` (`theme` → `colorScheme`)
  - `session(path, { height, settle, scale, theme })`
  - `lab(game, { seed, ...opts })` (ohne `seed` zufällig wie bisher)
  - `clipOf(page, selector, pad, extra)`
  - `assertNoName(page, clip)`: wirft, wenn ein sichtbares Element im Rechteck `clip` den Text `daily`
    (ohne Groß-/Kleinschreibung) oder `daily.unividuell.org` enthält, auch als `alt`/`aria-label`.
- `record.mjs` schreibt nach `${process.env.CLIPS_DIR ?? 'clips'}/<name>`.
- `t2-start/motion.mjs` importiert sie und behält nur die Clips.

- [ ] **Step 1:** Helfer verschieben, `theme` durchreichen, `assertNoName` schreiben.
- [ ] **Step 2:** Probe Namensschutz: `node -e` mit `session('/c/huettehuette/')` und `assertNoName(page, [0,0,360,640])`.
  Läuft er ohne Fehler durch, ist kein Name sichtbar. Wirft er, ist der Fundort zu notieren: Er gilt
  für alle Aufnahmen von Trailer 1 und wird dort per Clip-Rechteck ausgespart.
- [ ] **Step 3:** Gegenprobe Trailer 2, ohne dessen Clips zu überschreiben (eine Neuaufnahme zeigt eine
  andere Uhrzeit): `cd t2-start && CLIPS_DIR=$TMPDIR/clips SCALE=2 node motion.mjs tick` → `tick 150 frames`.
- [ ] **Step 4:** Commit `Share capture helpers, add theme and name guard`.

### Task 5: Original von Prod aufnehmen

**Files:**
- Create: `t1-silvester/capture-original.mjs`

**Interfaces:**
- Consumes: `open` aus Task 4 (ohne `state`, `theme: 'light'`).
- Produces: `t1-silvester/clips/orig-header`, `orig-members`, `orig-card` (je ≥ 150 Frames, 30 fps,
  `record` mit Fake-Clock) und `t1-silvester/shots/orig-full.png` (ganze Seite, Scale 6).
  Basis-URL `https://huettehuette.unividuell.org/`, ohne Login.
  Ein vorhandenes Zielverzeichnis wird nur mit `--force` überschrieben.

- [ ] **Step 1:** Skript schreiben. Die Rechtecke kommen aus dem DOM: Countdown-Header oben, die runde
  Avatar-Reihe und die Karte mit der Rundenzeile („…: Spielfrei“).
- [ ] **Step 2:** `cd t1-silvester && SCALE=6 node capture-original.mjs`. Erwartet: drei Clip-Ordner und ein PNG.
  Das PNG ansehen: Mitgliederliste und Karte sind sichtbar.
- [ ] **Step 3:** Ein zweiter Lauf ohne `--force` endet mit Hinweis und Exit 1, ohne zu überschreiben.
- [ ] **Step 4:** Commit `Capture the original from production`.

### Task 6: Neue App aufnehmen (hell)

**Files:**
- Create: `t1-silvester/motion.mjs`

**Interfaces:**
- Consumes: `session`, `lab`, `clipOf`, `assertNoName`, `prepare`, `record` (Task 4, `record.mjs`).
- Produces unter `t1-silvester/clips/`. Vor jedem `record` läuft `assertNoName`:
  - `frame`: Community-Seite `/c/huettehuette/`, Fly-in der Member, 2,5× verlangsamt wie `boot` in v5
    (≥ 360 Frames, reicht für 6 Takte bei `rate` ≤ 1).
  - `speaker`: Header-Ausschnitt, ein Klick auf das Lautsprecher-Icon schaltet sichtbar von aus auf an (≥ 90 Frames).
  - `rangeln`: Rangliste, in der ein Member nach Punktzuwachs überholt. Erzeugt wie das v5-`reveal`:
    Andere Testnutzer tippen vorher auf demselben Seed, dann folgt die Auflösung (≥ 240 Frames).
  - `deduster`: `lab('deduster', { seed: 8 })`. Der Lauf wird mit perfekten Taps in virtueller Zeit
    gespielt, ohne Screenshots, bis 3 Kacheln vor Schluss. Danach werden die letzten 3 aufgenommen
    (≥ 130 Frames). `order`, `cols`, `rows` und `intervalMs` liest das Skript aus der Lab-Antwort,
    die Kachelposition ergibt sich aus der Brett-Box. Prüfung vorab: Das Brett zeigt das Gruppenbild.
  - `header-<id>` für alle 14 Game-IDs aus `docs/superpowers/game-names.md`: Header-Leiste der
    Laborseite, Standbild als `shots/header-<id>.png`, nur die Header-Leiste im Rechteck.
  - `echo-wave`: Nahaufnahme `canvas[aria-label="Sonarfeld"]`, ein Ping, die Welle läuft (≥ 90 Frames).
    Notiert wird der Frame, in dem die Welle die erste Quelle erreicht (Konsole), für den Ton-Sync in Task 7.

- [ ] **Step 1:** Clips einzeln bauen, je mit `SCALE=2` probieren, dann `SCALE=6 node motion.mjs <name>`.
- [ ] **Step 2:** Jedes Ergebnis per Kontaktbogen prüfen (`ffmpeg -pattern_type glob -i 'clips/<name>/*.jpg' -vf "select=not(mod(n\,30)),scale=180:-1,tile=6x4" -frames:v 1 preview/sheet-<name>.jpg`):
  - nirgends „daily“,
  - kein kuratierter Inhalt (Begriffe, Beschreibungen, Pool-Fotos außer dem Gruppenbild),
  - `deduster` zeigt das fast freie Gruppenbild.
- [ ] **Step 3:** Commit `Record trailer 1 clips from the light app`.

### Task 7: Schnittliste Trailer 1 und Render

**Files:**
- Create: `t1-silvester/comp.html`, `t1-silvester/terminal-lines.js`, `t1-silvester/grid.test.cjs`

**Interfaces:**
- Consumes: `Trailer.start` (Task 1–2), `AudioSpec` (Task 3), Clips (Task 5–6).
- Produces: `t1-silvester/out/trailer-t1-v1.mp4`.
- `terminal-lines.js` setzt `window.TERMINAL_LINES: TerminalLine[]`. Darin: `rm firebase.json`,
  `docker compose up -d`, danach 15–25 Zeilen aus einem echten lokalen Boot (`docker compose logs`
  bzw. Spring-Log). Bereinigt: keine Hosts außer `localhost`, keine Tokens, keine Pfade unter `/Users`.
  Die Folge endet mitten im Hochfahren, ohne „Started …“.
- Raster in `comp.html`: `const T = (n) => 0.05 + n * 2.1812`, `const BEAT = 0.5453`, `END = 96.05`.

- [ ] **Step 1: Failing test** `t1-silvester/grid.test.cjs`: Die Abschnittsgrenzen aus `comp.html`
  (per Regex `t: T\((\d+)\)`) müssen genau `[2, 5, 9, 10, 16, 20, 22, 26, 30, 34, 37, 38, 42]` enthalten.
  Zusätzlich gilt `Math.abs(T(10) - 21.86) < 0.01`.
- [ ] **Step 2:** `node --test t1-silvester/` → FAIL (keine `comp.html`).
- [ ] **Step 3:** `comp.html` nach der Tabelle in CONCEPT.md bauen, `theme: 'light'`:

  | # | Shot-Start | Inhalt |
  |---|---|---|
  | 1 | `0` | Weiß, `orig-header` blendet ein (`fadeIn` weiß) |
  | 2 | `T(2)` | `orig-header` → `orig-members` → `orig-card` |
  | 2 | `T(5)` | Caption „Danke für 3 Jahre!“ |
  | 2 | `T(9)` | Blende auf Weiß, Karte „Aber …“ |
  | 3 | `T(10)` | `frame` mit `flash`, `speaker` |
  | 4 | `T(16)` | `{ terminal: TERMINAL_LINES }` |
  | 5 | `T(20)` | `deduster`, Caption „Das Beste bleibt.“ |
  | 6 | `T(22)` | `{ placeholder: 'frei' }` |
  | 7 | `T(26)` | 14 `header-<id>`-Stills, je ein Schlag ab `T(26)`, dann Karte „14 Spiele“ für die letzten 2 Schläge |
  | 8 | `T(30)` | `{ placeholder: 'Trophäe' }`, Caption „Wer trägt sich ein?“ |
  | 9 | `T(34)` | `rangeln`, Caption „Komplett überarbeitet.“ |
  | 10 | `T(37)` | `echo-wave`, ab ~79,5 s im Bild; Schnitt bei `T(37)` |
  | 11 | `T(38)` | `frame` ruhig, Karte „Demnächst“ |
  | 12 | `T(42)` | „Demnächst“ steht bis `END` |

  Audio: `{ music: 'music/nature-report-146972.mp3', overlays: [{ src: 'music/gag-source.flac', at: 80.75, from: 1.75, duck: { level: 0.2, down: 0.3, up: 0.6, until: 82.94 } }] }`.
  Liegt der in Task 6 notierte Wellen-Frame nicht bei 80,75 s, wird das Bild verschoben, nicht der Ton.
- [ ] **Step 4:** `node --test t1-silvester/` → PASS.
- [ ] **Step 5:** `node render.mjs t1-silvester preview` und Stills durchsehen: kein „daily“, Captions lesbar auf Weiß.
- [ ] **Step 6:** `node render.mjs t1-silvester out/trailer-t1-v1.mp4`. Erwartet:
  - `ffprobe` meldet 96,0 ± 0,1 s,
  - das letzte Bild zeigt „Demnächst“,
  - `ffmpeg -ss 80.6 -t 2.5 … -af volumedetect` zeigt den Pegelabfall.
- [ ] **Step 7:** README um Trailer 1 ergänzen. Commit `Cut trailer 1 v1`.
