# Trailer 2 – Start: Bauplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Trailer 2 als `t2-start/out/trailer-v6.mp4` rendern: v5-Gerüst, frische dunkle Clips,
Schluss „daily · daily.unividuell.org · Jetzt“.

**Architektur:** Die Engine bleibt, wie sie ist. `audio.mjs` lernt einen Pegel für die Musik,
`lib.mjs` klappt die Anleitungsboxen vor dem App-Start zu, `t2-start/motion.mjs` nimmt alle Clips
neu auf, `t2-start/comp.html` bekommt die Schnittliste aus dem Konzept. Vor dem Render hört der
Nutzer den Schnittplan ab.

**Tech Stack:** Node (≥ 22, `node --test`), playwright-core mit installiertem Chrome, ffmpeg.

**Spec:** `assets/trailer/t2-start/CONCEPT.md`

## Globale Vorgaben

- Alle Pfade relativ zu `assets/trailer/`. Befehle laufen aus `assets/trailer/`, außer wo anders
  angegeben.
- 1080×1920, 30 fps, dunkel. Raster `B(b) = 0.4437 + b * 0.4`, Ende `B(68) + 2.9`.
- Musik `music/percussion-647807.mp3`, ganz, −2 dB, sonst unbearbeitet.
- Text nur auf Textkarten, nie über einem App-Bild. Keine Auswertung nach der Runde im Bild
  (Lösungswert, Rangliste, Tipp-Tabelle, vergebene Punkte). Rückmeldung während des Spiels ist
  erlaubt.
- Medien liegen über `./media.sh` in `.local/trailer/` des Hauptcheckouts. Nichts pushen.
- Kommentare und Commits englisch, knapp. Commit-Identität `cleemansen@gmail.com`, Trailer
  `Co-Authored-By` des ausführenden Modells.
- Lokale App auf dem Stand von `origin/develop`: Backend `:8080`, Vite `:5173`. Vor dem Aufnehmen
  das cwd des Vite-Prozesses prüfen (`lsof -a -p <pid> -d cwd`), es muss ein Checkout auf
  `origin/develop` oder diesem Branch sein. `curl -s -o /dev/null -w '%{http_code}'
  localhost:5173/` → `200`.

## Review Focus

1. **Ein Clip läuft vor dem Schnitt aus** und friert auf seinem letzten Bild ein (die Engine
   klemmt still). Erwartet: jeder Clip reicht bis zum Ende seines Shots. Test in Task 4.
2. **Eine Anleitungsbox ist offen**, weil ein Spiel einen anderen Schlüssel nutzt als seine ID.
   Erwartet: alle Boxen zu. Test in Task 2, Sichtprüfung in Task 3.
3. **Ein Auswertungsbild rutscht in einen Clip**, weil die Aufnahme über das Abgeben hinaus läuft.
   Erwartet: Clips enden vor der Auswertung. Kontaktbogen je Clip in Task 3.
4. **Gleiches Spiel zweimal hintereinander** im schnellen Teil (`water` und `pipes` sind beide
   `turn-pipes`). Test in Task 4.
5. **Der Pegel übersteuert trotzdem**, weil die −2 dB nicht im Filter landen. `ebur128` in Task 6.

---

### Task 1: Musik leiser

**Files:**
- Modify: `audio.mjs`
- Test: `audio.test.mjs`

**Interfaces:**
- Produces: `audioArgs({ music, gain?, overlays? })`, `gain` in dB für die Musik. Ohne `gain`
  bleibt die Ausgabe wie heute.

- [ ] **Step 1: Failing test in `audio.test.mjs`**

```js
test('the music can be lowered in dB', () => {
  const a = audioArgs({ music: 'm.mp3', gain: -2 }).join(' ')
  assert.match(a, /\[1:a\][^;]*volume=-2dB/)
  assert.match(a, /-map \[a\]/)
})

test('gain and ducking share the music chain', () => {
  const a = audioArgs({ music: 'm.mp3', gain: -2, overlays: [{ src: 'g.flac', at: 5, duck: { level: 0.2, down: 0.3, up: 0.6, until: 7 } }] }).join(' ')
  assert.match(a, /\[1:a\]volume=-2dB,volume='if/)
})
```

- [ ] **Step 2:** `node --test audio.test.mjs` → die zwei neuen Tests FAIL, die alten PASS.
- [ ] **Step 3:** `gain` in `audioArgs` umsetzen: Mit `gain` läuft auch die Musik ohne Overlays über
  `-filter_complex` mit `[1:a]volume=<gain>dB[a]`. Mit Overlays steht `volume=<gain>dB` vorn in der
  Musik-Kette. Kommentarkopf (`spec = …`) um `gain` ergänzen.
- [ ] **Step 4:** `node --test audio.test.mjs` → alle PASS.
- [ ] **Step 5:** Commit `Lower the music by a gain in dB`.

### Task 2: Anleitungsboxen zuklappen

**Files:**
- Modify: `lib.mjs`
- Test: `lib.test.mjs`

**Interfaces:**
- Produces: `export const INFO_BOXES` (Array der Schlüssel) und `session(path, { fold = false, … })`.
  Mit `fold: true` setzt ein Init-Skript vor dem App-Start `localStorage['infobox:<key>'] = 'true'`
  für jeden Schlüssel. `lab(game, opts)` reicht `fold` durch.
- Schlüssel (aus `webapp-vue/src`, `storage-key=`): die 14 Game-IDs `copy-blocks deduster
  echo-locate find-pattern guess-hue match-scale mix-color paint-ratio place-patch push-luck
  song-snippet spot-object stack-floor turn-pipes` und `spot-object-review`.

- [ ] **Step 1: Failing tests in `lib.test.mjs`**

```js
test('every game keeps its info box folded', () => {
  // storageKeys(): alle /storage-key="([^"]+)"/g aus den .vue-Dateien unter ../../webapp-vue/src, rekursiv
  assert.deepEqual([...INFO_BOXES].sort(), storageKeys().sort())
})

test('fold writes the keys before the app boots', async () => {
  // Kontext mit addInitScript(foldScript()), dann eine Seite öffnen und lesen
  for (const key of INFO_BOXES) assert.equal(await p.evaluate((k) => localStorage.getItem(`infobox:${k}`), key), 'true')
})
```

  Der erste Test macht ein neues Spiel mit eigener Box rot. Der zweite braucht
  eine Seite mit Origin (`page.goto('data:…')` hat kein `localStorage`): `page.route` auf eine
  erfundene `http://fold.test/`-Adresse, wie `trophy/render.mjs`.
- [ ] **Step 2:** `node --test lib.test.mjs` → die neuen Tests FAIL (kein `INFO_BOXES`).
- [ ] **Step 3:** `INFO_BOXES`, `foldScript()` und die `fold`-Option in `session` umsetzen
  (`context.addInitScript` vor `page.goto`, neben `prepare(context)`).
- [ ] **Step 4:** `node --test lib.test.mjs` → alle PASS.
- [ ] **Step 5:** Commit `Fold the games' info boxes before recording`.

### Task 3: Clips neu aufnehmen

**Files:**
- Modify: `t2-start/motion.mjs`

**Interfaces:**
- Consumes: `lab(game, { fold: true, … })`, `session(path, { fold: true, … })` aus Task 2.
- Produces: Clip-Ordner unter `t2-start/clips/` mit diesen Namen (Task 4 verweist darauf):

| Clip | Spiel | Clip | Spiel |
|---|---|---|---|
| `boot` | Community-Seite, Tafel wacht auf | `dust` | `deduster` |
| `tick` | Community-Seite, Countdown | `pattern` | `find-pattern` (neu) |
| `stack` | `stack-floor` | `patch` | `place-patch` (neu) |
| `luck` | `push-luck` | `scale` | `match-scale` (neu) |
| `mix` | `mix-color` | `echo` | `echo-locate` |
| `water` | `turn-pipes`, Wasser läuft | `song` | `song-snippet` |
| `pipes` | `turn-pipes`, Drehen | `spot` | `spot-object` (neu) |
| `hue` | `guess-hue` | `build` | `copy-blocks`, Nachbau |
| `paint` | `paint-ratio` | `blocks` | `copy-blocks` |

- [ ] **Step 1:** Jeden bestehenden Block auf `fold: true` umstellen; `reveal` entfernen (fällt laut
  Konzept weg). Neue Blöcke `pattern`, `patch`, `scale`, `spot` nach dem Muster der bestehenden:
  `lab('<game>', { fold: true })`, ein bewegter Moment ohne Auswertung, `record(page, name, { clip,
  frames, step })`. Länge: mindestens so viele Bilder, wie der längste geplante Shot des Clips
  braucht (`from + Shotdauer × 30 × rate`), plus Reserve. Moment und Ausschnitt entscheidet der Bau.
- [ ] **Step 2:** Probelauf `CLIPS_DIR=/tmp/t2-try SCALE=2 node motion.mjs <name>` aus `t2-start/`
  je Clip; daraus ein Kontaktbogen (`ffmpeg -i <dir>/%04d.jpg -vf "select=not(mod(n\,10)),scale=180:-1,tile=8x4" …`).
  Prüfen: dunkel, Box zu, kein Auswertungsbild, App-Stand aktuell (Streak-Abzeichen an den Avataren).
- [ ] **Step 3:** Alle Clips mit `SCALE=6 node motion.mjs` aus `t2-start/` aufnehmen. Erwartet: 18
  Ordner, jeder mit der in `CLIPS` (Task 4) genannten Bildzahl.
- [ ] **Step 4:** Kontaktbogen aller Clips an den Nutzer schicken; sein OK ist das Gate für Task 4.
- [ ] **Step 5:** Commit `Re-record trailer 2 from the current app`.

### Task 4: Schnittliste v6

**Files:**
- Modify: `t2-start/comp.html`
- Create: `t2-start/comp.test.cjs`

**Interfaces:**
- Consumes: Clip-Namen aus Task 3, `gain` aus Task 1.
- Produces: `comp.html` mit `Trailer.start({ fps: 30, end: END, music: { music:
  'music/percussion-647807.mp3', gain: -2 }, clips: CLIPS, timeline })`.

- [ ] **Step 1: Failing tests in `t2-start/comp.test.cjs`** (liest `comp.html` als Text, für den
  Clip-Test per Playwright geladen wie `check-frames.mjs`)

```js
test('shots start on the v5 beats', () => {
  // alle B(x) in der Reihenfolge der timeline
  assert.deepEqual(beats, [0, 8, 12, 16, 20, 22, 24, 26, 29, 32, 34, 36, 38, 40, 42, 44, 46,
    48, 49, 50, 51, 52, 52.5, 53, 53.5, 54, 54.5, 55, 55.5, 56, 56.5, 57, 57.5, 58, 58.5, 59, 59.5,
    60, 64, 68])
})
test('chapter 8 shows the four new games', () => assert.deepEqual(clipsFrom(40, 48), ['dust', 'pattern', 'patch', 'scale']))
test('chapter 9 is echo, song, spot, build', () => assert.deepEqual(clipsFrom(48, 52), ['echo', 'song', 'spot', 'build']))
test('the fast cut shows all 14 games, the same game never twice in a row', () => {
  const fast = clipsFrom(52, 60).map(game)  // game(): Clip → Game-ID laut Tabelle in Task 3
  assert.equal(fast.length, 16)
  assert.equal(new Set(fast).size, 14)
  fast.forEach((g, i) => i && assert.notEqual(g, fast[i - 1]))
})
test('guess-hue twice', () => assert.equal(allClips.filter((c) => c === 'hue').length, 2))
test('no reveal, no caption, no text over the app', () => {
  assert.doesNotMatch(comp, /reveal|caption|präsentiert|Demnächst/)
})
test('the end card says daily, the address and Jetzt', () => assert.match(comp, /daily<\/div>[\s\S]*daily\.unividuell\.org[\s\S]*Jetzt/))
test('the music is 2 dB down', () => assert.match(comp, /gain: -2/))
test('no clip runs out before its shot ends', async () => {
  // im Browser: für jeden Clip-Shot from + (last - first) * (rate ?? 1) <= CLIPS[clip] - 1
})
```

- [ ] **Step 2:** `node --test t2-start/comp.test.cjs` → FAIL (v5-Liste).
- [ ] **Step 3:** `timeline` nach Konzept „Ablauf“ umbauen: v5-Einträge behalten, wo Konzept und v5
  übereinstimmen (Kapitel 1–7, 11–13); Kapitel 8, 9, 10 neu; Caption in Kapitel 1 entfernen;
  `logoCard` sagt „Jetzt“ statt „Demnächst“; `CLIPS` mit den Bildzahlen aus Task 3. Kameras je Shot
  an die neuen Clips anpassen (`node render.mjs t2-start preview` → Standbilder in `preview/`).
- [ ] **Step 4:** `node --test t2-start/comp.test.cjs` und die ganze Suite `node --test engine/
  audio.test.mjs lib.test.mjs camera.test.mjs t1-silvester/ t2-start/` → PASS.
- [ ] **Step 5:** Commit `Cut trailer 2 v6 from the new clips`.

### Task 5: Schnittplan zum Abhören

**Files:**
- Modify: `t2-start/timeline/template.html` (Liste `S`)

- [ ] **Step 1:** `S` auf die 13 Abschnitte des Konzepts setzen (Titel und Beschreibung wie die
  Tabelle „Ablauf“), `python3 build.py` aus `t2-start/timeline/`.
- [ ] **Step 2:** Das bestehende Schnittplan-Artefakt für Trailer 2 mit `index.html` +
  `percussion.mp3` aktualisieren (nicht neu anlegen). Link an den Nutzer; sein OK ist das Gate für
  Task 6.
- [ ] **Step 3:** Commit `Update trailer 2's cut plan`.

### Task 6: Render v6

**Files:** keine getrackten; Ausgabe `t2-start/out/trailer-v6.mp4`.

- [ ] **Step 1:** `node render.mjs t2-start out/trailer-v6.mp4`. Erwartet: 30,5 s, 1080×1920, 30 fps.
- [ ] **Step 2:** `ffmpeg -nostats -i t2-start/out/trailer-v6.mp4 -filter_complex ebur128=peak=true -f null -`
  → `Peak` ≤ −1,0 dBFS.
- [ ] **Step 3:** Kontaktbogen (1 Bild/s) gegen die Anti-Ziele prüfen: kein Text über App, keine
  Auswertung, keine offene Box. Kopie für das Handy (`scale=360:-2 -crf 26`), weil > 30 MiB dort nicht
  abspielt. Beides an den Nutzer.
- [ ] **Step 4:** Erst nach seinem OK: `node check-frames.mjs t2-start save t2-start/preview/ref`
  (die alte Referenz hält v5) und `node check-frames.mjs t2-start compare t2-start/preview/ref` →
  `identical`.
