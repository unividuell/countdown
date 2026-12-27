# Trailer 1 – Silvester

Schnittplan zum Mithören: privates Artefakt, Quelle `timeline/` (Abschnitte dort = Abschnitte hier).

## Wozu

Kampagne aus zwei Trailern für die Spieler des Originals (`huettehuette.unividuell.org`, Nuxt +
Firebase). Trailer 1 erscheint an Silvester und kündigt an: Das Original wurde komplett
überarbeitet. Es ist schneller und selbst gehostet, bietet mehr Inhalt, und das Beste daraus bleibt
erhalten. Spielstart: „Demnächst“. Trailer 2 (= v5, dunkel, `t2-start/`) ist fertig und geparkt.
Er kommt vermutlich 24 h vor dem Rollout.

Publikum: alte Spieler, viele davon IT-Nerds. Verteilt wird nur intern.

## Ziele

- Erst Abschied: Das Original wirkt wie zu Ende, wehmütig und dankbar. Dann die Wende auf das Neue.
- Was neu ist, zeigt das Bild selbst: einheitliche Farben und Schrift (der Rahmen), Animation
  (Member fliegen ein, Rangeln nach Punktzuwachs), mehr Spiele, eigene Infrastruktur.
- Hell (Light Theme), ruhiger als v5.

## Nicht-Ziele

- Keine Ladezeit-Vergleiche und kein Firebase-Kaltstart im Bild.
- Kein `guess-hue`-Vergleich (sieht fast gleich aus).
- `paint-ratio` alt → neu bleibt nur Option, in v1 nicht im Bild.

## Anti-Ziele (dann ist er gescheitert, auch wenn er läuft)

- Der neue Name oder die URL ist sichtbar: „daily“, `daily.unividuell.org`, auch nicht im Header
  einer Aufnahme. Der interne Name „countdown“ in Logs ist erlaubt.
- Kuratierter Spielinhalt ist sichtbar: Begriffe, Beschreibungstexte, Kategorien, Pool-Fotos.
  Die 14 Spielnamen sind erlaubt.
- Der Gag-Spruch steht im Klartext im Repo. Die Datei heißt `music/gag-source.flac`, im Code steht
  nur „Gag“.
- Trailer 2 rendert nach dem Umbau anders als vorher.

## Rahmen

- 9:16, 1080×1920, 30 fps, App-Schrift (Systemschrift wie in v5), hell.
- Musik: Pixabay 146972 „Nature Report“, ganz (96,05 s), `music/nature-report-146972.mp3`.
  110,04 BPM, Schlag 0,5453 s, Takt 2,1812 s, Taktraster `T(n) = 0.05 + n * 2.1812` (Takt 10 = Drop
  bei 21,86 s). Gemessen an den Anschlägen (Pegelanstieg), nicht am Lautheitsmaximum.
  Phrasen à 4 Takte. Lizenz: frei, keine Nennung; Content ID → YouTube-Claim möglich.
- Endet auf einem Endbild, nicht auf Schwarz.

## Ablauf

Zeiten in Musikzeit = Videozeit.

| # | Musik | Inhalt | Quelle |
|---|---|---|---|
| 1 | 0:00–0:04,4 Anschwellen | Aus kurzem Weiß: Kamerafahrt über den ersten Bildschirm des Originals, Sepia | Prod |
| 2 | 0:04,4–0:21,9 Intro | Ein Schnitt auf jeden Schlag (2 × 3: 0:04,4 / 0:06,6 / 0:08,8 und 0:13,1 / 0:15,3 / 0:17,5), Sepia. Schlag 1: „2024 — 2026“. Schlag 2: Musterung (Markierung wandert). Schlag 3 bis 4: Farbausmalung (Rad dreht, 2 Takte). Schlag 4: „Drei tolle & spannende Ausgaben“, zentriert. Ab Schlag 5 Terminal, schwarz: `firebase hosting:sites:delete huettehuette` (Balken läuft hin und her, dann „Site huettehuette deleted. Bye bye“), `rm firebase.json`, `figlet RIP` (ASCII-Banner), dann wartet der Cursor lange blinkend (wirkt wie das Ende) | Prod; alte Spiele: Original-Stack lokal (localhost:5002) |
| 3 | 0:21,9–0:28,4 Drop (3 Takte) | Genau auf dem Drop `ssh meine-kiste`, „Welcome“, dann `docker compose up -d && docker compose logs -f`: ein Fortschrittsbalken wie bei apt in der Zeile unter dem Befehl, die Container starten darunter; danach laufen die Logs (echte Starts, alle Dienste, auch Caddy) im Sechzehntel-Takt ohne Stopp weiter, bis in die Löcher des nächsten Kapitels | simuliert, Logs echt |
| 4 | 0:28,4–0:43,7 (7 Takte) | Neuer Rahmen als eine durchgehende Kamerafahrt, scharf gerendert: Start tief in einem Punkt der Countdown-Karte: ein riesiges Loch, horizontal zentriert (pro Bild ausgerichtet, da die Seite die Punkte einen Bruchteil Pixel neben die DOM-Lage malt), viel größer als das Bild, dahinter das Terminal. Raus, bis der Kreis das Bild beschneidet, weiter bis zur Punktspalte (~1,7 s); die Löcher schließen sich mit einem halben Flip (der Punkt klappt aus der Kante auf, gleich in seiner Farbe), dann flippt der obere Punkt. Schnell raus auf die ganze Seite, lange Ruhe mit leichtem Restzoom, ein Tipp auf den Countdown setzt die Kopf-Tafel neu (Ton aus, Mitglieder schon da). Einen Schlag später schnell zum Lautsprecher: aus, dann an, exakt auf dem Schlag (nur sichtbar) | lokale App, hell |
| 5 | 0:43,7–0:56,8 (6 Takte = 24 Schläge) | Statistik-Karussell (Karten-Labor, 140 Runden, 10 Spieler, 1 offen, FRY abgewählt), ohne Options-Knöpfe, oben bündig. Schlag 0–15 Punkteverlauf (Rennen 8 s), 15–18 Durchflug zum Punktekalender, 18–21 Kalender, 21–22 Wisch zu den Rekorden, 22–24 Rekorde | Labor lokal, hell |
| 7 | 0:56,8–1:05,5 | 14 Runden-Poster, eins pro Schlag, auf das Namensband gerahmt, fünf davon in Phase 2 (andere Farbe). Nach dem fünften die Textkarte „Mehr Abwechslung“ (1 Schlag), dann drei Poster, dann „Viel mehr Abwechslung!“ (1 Schlag), dann die restlichen sechs | Labor (`?ramp=1`) |
| 8 | 1:05,5–1:14,2 (16 Schläge) | Wanderpokal, in three.js gerendert (`trophy/`, Variante B, Gravur blank): 6 Schläge dreht sich der Ring ein, „HütteHütte“ durch die Bohrung lesbar. 2 Schläge „Gewinner für die Ewigkeit“. 8 Schläge Gravur: „Bender“, „Leela“, „Fry“ brennen nacheinander in die obere Stirnfläche, wie von einem unsichtbaren Laser, jeder in eigener Handschrift und Größe, unregelmäßig über den Ring verteilt; der Ring dreht jeden Namen nach hinten, zum Schluss steigt die Kamera über alle drei | `node trophy/render.mjs spin engrave` |
| 9 | 1:14,2–1:22,9 Ausklang | Rangeln: volle Mitgliederleiste (fünf Spieler tippen vorher daneben), Fry dreht das `guess-hue`-Rad, trifft genau und überholt alle. Ganzer erster Bildschirm, Spiel sichtbar (kein Spoiler, Original-Spiel) · „Komplett überarbeitet.“ | Labor, hell |
| 10 | 1:22,9–1:25,1 Gong | „Wir sehen uns 2027“, leitet die Reprise ein | – |
| 11 | 1:25,1–1:36,1 Gong, Ausklang | Reprise: Community-Seite baut sich erneut auf, Mitglieder fliegen ein; läuft mit der Musik aus, Blende nach Weiß | lokale App, hell |

Jeder Text steht auf einer eigenen Karte, nie über einem Bild. Kein Gag: `echo-locate` und `gag-source.flac` sind raus.

## Ansätze

- **A – v5-Schnittliste kopieren.** Schnell, aber zwei Kopien desselben Programms laufen auseinander.
- **B – gemeinsamen Kern herauslösen (gewählt).** Kamera, Ebenen, Karten und Rendern kommen in
  ein geteiltes Modul. Jede `comp.html` hält nur noch ihre Schnittliste. Kostet einen Umbau von
  Trailer 2. Abgesichert: Werkzeug und Schnittlisten sind vor dem Umbau committet (`dc331835`),
  ein Zurück ist jederzeit möglich.
- **C – Clips liefern, der Nutzer schneidet selbst.** Verworfen: kein bildgenaues Raster, keine
  Kamerafahrten, jede Änderung ist Handarbeit.

## Bau

**Gemeinsamer Kern** (`trailer/engine.js` + `engine.css`). Er übernimmt aus `t2-start/comp.html`:
- die Bühne (Ebenen fill/img/soft/card/caption/black/white) und Bildladen mit Cache,
- Kamera (`cam`, log-Zoom, ease) und Clip-Bild-Zuordnung,
- Karten, Caption, Blenden und Flash,
- `frameOf`, `window.totalFrames`, `window.renderFrame`.

Eine Schnittliste liefert nur: Musik, Raster, `CLIPS`, `timeline`, Theme und eigene Karten (z. B.
`logoCard` für Trailer 2).

**Neu im Kern für Trailer 1:**
- Theme hell/dunkel (Bühne, Karten, Caption). Trailer 2 bleibt dunkel.
- Szene „Terminal“: Zeilen erscheinen auf dem Takt, Tippen beschleunigt, die Logs scrollen.
- Platzhalter-Karte (für #6 und #8, deutlich als Platzhalter erkennbar).
- Audio-Schnittliste statt eines einzelnen Tracks: Musik durchgehend, Gag bei 80,75 s darübergelegt,
  die Musik wird währenddessen abgesenkt (Ducking mit weichen Rampen). `render.mjs` mischt per
  ffmpeg.

**Abnahme des Umbaus:** Trailer 2 rendert danach bildgleich zu `t2-start/out/trailer-v5.mp4`. Zur
Prüfung dienen Stichproben-Bilder über alle Shots, verglichen gegen Renders aus Stand `dc331835`.

**Aufnahmen:**
- Prod-Original: Playwright gegen `huettehuette.unividuell.org`, ohne Login, hell. Einmal aufnehmen
  und behalten, denn der Inhalt der Live-Seite kann sich täglich ändern.
- Neue App: lokal, `colorScheme: 'light'`, Clips wie in v5 mit der Fake-Clock.
  - Fly-in beim Laden der Community-Seite.
  - Rangeln: andere Testnutzer tippen vorher, wie beim v5-Reveal.
  - Vor der Verwendung jede Aufnahme auf „daily“ prüfen.
- Labor: `deduster?seed=8` (das Gruppenbild ist Pool-Bild 52 von 73; der Seed ändert sich, wenn sich
  der lokale Pool ändert), 14 Game-Header, `echo-locate`-Brett.
- Trophäe: prozedurales Modell aus der Gravur-Schablone (`assets/trophy/viewer/main.js`, Branch `feature/wanderpokal-gravur-schablone-aa2052`), kopiert nach `trophy/scene.js`.

## Dem Bauer überlassen

- Platzhalter-Texte bis zum Feinschliff.
- Inhalt des Terminals: echte lokale Boot-Logs, bereinigt (keine Hosts, Tokens, persönlichen Pfade).
- Kamerafahrten und Schnitte innerhalb eines Abschnitts.
- Ducking-Pegel und Rampen (Vorschlag: ~20 %, 0,3 s runter, 0,6 s rauf).
- Ton der Welle: Im Spiel macht die Welle selbst keinen Ton. Sie löst die Klänge der Quellen aus,
  die sie erreicht. Deshalb erklingt der Gag in dem Moment, in dem die Welle die Quelle erreicht. Ein
  eigener Ping entfällt, die Bild-Ton-Sync liegt beim Bauer.

## Offen beim Nutzer

- Ob und wann gepusht wird: Das Repo ist öffentlich, ein Push zeigt die Kampagne vorab.
