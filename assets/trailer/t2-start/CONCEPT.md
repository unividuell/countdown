# Trailer 2 – Start

Schnittplan zum Mithören: privates Artefakt, Quelle `timeline/` (Abschnitte dort = Abschnitte hier).

## Wozu

Zweiter Teil der Kampagne für die Spieler des Originals (`huettehuette.unividuell.org`). Trailer 1
(Silvester, hell) hat sich vom Original verabschiedet und „Demnächst“ versprochen. Trailer 2 löst
das ein: Er führt den neuen Namen und die Adresse ein und sagt „Jetzt“.

Publikum: alte Spieler, viele IT-Nerds. Verteilt wird nur intern, selbst gehostet wie Trailer 1.
Erscheinungszeitpunkt: TBD, entweder 24 h vor dem Start oder zum Start. Die Schlusskarte sagt
„Jetzt“ (entschieden); erscheint er 24 h vorher, ändert sich nur dieses Wort.

## Ziele

- Name und Adresse einführen: `daily`, `daily.unividuell.org`, „Jetzt“.
- Mit Spielinhalten Lust machen: kurze Ausschnitte aus allen 14 Spielen, in Bewegung.
- Das v5-Gerüst behalten: Aufbau „Jeden Tag“ / „Eine Runde“ / „Ein Versuch“, Drop, der schnelle
  Schnitt im letzten Drittel. Zeitraster und Schnittlängen wie in v5.
- Dunkel (Dark Theme), als Gegenstück zum hellen Trailer 1.
- Weniger `guess-hue`: zwei Auftritte statt sechs.

## Nicht-Ziele

- Keine neue Dramaturgie, keine Namenskarten wie in Trailer 1, keine Community-Momente (Streak,
  Rangeln).
- Kein „unividuell präsentiert“.
- Kein Datum auf der Schlusskarte.

## Anti-Ziele (dann ist er gescheitert, auch wenn er läuft)

- Text liegt über einem App-Bild. Text steht nur auf dunklen Textkarten.
- Eine Lösung oder Auswertung nach der Runde ist sichtbar: Lösungswert, Rangliste, Tipp-Tabelle,
  vergebene Punkte.
- Eine Anleitungsbox eines Spiels ist aufgeklappt.
- Ein Clip zeigt den App-Stand von v5 (13.12.) statt des aktuellen.
- Der Ton übersteuert (True Peak über −1 dBFS).

Erlaubt: alles, was man beim Spielen sieht, auch Rückmeldung während des Spiels (Punktestand,
Treffermarken, Wasser am Ziel, Platzen). Verboten ist nur die Auswertung nach der Runde. Ausnahme
(im Review entschieden): das Wasser der Lösung durch ein zufälliges Labor-Brett von `turn-pipes`,
nur das Brett, ohne Tabelle. Bei
`spot-object` darf der gesuchte Begriff (oben Mitte) unscharf gemacht werden; Entscheidung im
Review.

## Rahmen

- 9:16, 1080×1920, 30 fps, App-Schrift (Systemschrift), dunkel.
- Musik: Pixabay 647807 „Percussion – Percussion Music“ (ViacheslavStarostin), ganz und
  ungekürzt (30,90 s, Original 0:31), `music/percussion-647807.mp3`. 150 BPM, Schlag 0,4 s,
  Raster `B(b) = 0.4437 + b * 0.4`, Takt = 4 Schläge, Drop bei Schlag 32, letzter Schlag 68.
  Ende wie v5 bei `B(68) + 2,9` = 30,54 s (danach fast stumm, −55 dB).
  Lizenz: frei, keine Nennung; Content ID registriert (egal, selbst gehostet).
- Pegel: Die Quelle ist schon heiß (−7,4 LUFS, True Peak +0,7 dBFS). Musik −2 dB, sonst keine
  Bearbeitung (kein Limiter, kein Kompressor): True Peak ≈ −1,3 dBFS.
- Aufnahmen: lokal (`localhost:5173`, Login über die Testnutzer-Auswahl, `state.json`), dunkel,
  wie v5 (`motion.mjs`): Spiele im Labor (`/c/huettehuette/lab/<game>`, Runden frei wählbar, kaum
  echter Inhalt), Punktetafel und Countdown auf der Community-Seite. Anleitungsboxen vor jeder
  Aufnahme zugeklappt.
- Endet auf der Schlusskarte, nicht auf Schwarz.

## Ablauf

Zeiten in Musikzeit = Videozeit, Schläge nach `B(b)`. Ein Clip pro Zelle, immer in Bewegung.

| # | Schläge | Zeit | Inhalt |
|---|---|---|---|
| 1 | 0–8 | 0:00–3,6 | Auftakt: die Punktetafel wacht auf, Mitglieder fliegen ein, Kamera zieht auf |
| 2 | 8–12 | 3,6–5,2 | Karte „Jeden Tag“ |
| 3 | 12–16 | 5,2–6,8 | Countdown tickt, Kamera schwenkt über die Countdown-Karte |
| 4 | 16–20 | 6,8–8,4 | Karte „Eine Runde“ |
| 5 | 20–29 | 8,4–12,0 | Je 2 Schläge: `stack-floor`, `push-luck`, `mix-color`, `turn-pipes` (Wasser der Lösung läuft, 3 Schläge) |
| 6 | 29–32 | 12,0–13,2 | Karte „Ein Versuch“ auf dem Build, wächst leicht |
| 7 | 32–40 | 13,2–16,4 | Drop mit Blitz, je 2 Schläge: `turn-pipes`, `guess-hue`, `paint-ratio`, `copy-blocks` |
| 8 | 40–48 | 16,4–19,6 | Neu, je 2 Schläge: `deduster`, `find-pattern`, `place-patch`, `match-scale` |
| 9 | 48–52 | 19,6–21,2 | Je 1 Schlag: `echo-locate`, `song-snippet`, `spot-object`, `copy-blocks` (Nachbau) |
| 10 | 52–60 | 21,2–24,4 | Je ½ Schlag, 16 Bilder, nah dran: alle 14 Spiele je einmal, dazu `turn-pipes` (Wasser) und `stack-floor` noch einmal; gleiche Spiele nie direkt hintereinander |
| 11 | 60–64 | 24,4–26,0 | Takt 15 atmet: Punktetafel mit Avataren, verlangsamt |
| 12 | 64–68 | 26,0–27,6 | Letzter Takt: Kamera stößt hart in die Countdown-Karte |
| 13 | 68–Ende | 27,6–30,5 | Blitz in die Wortmarke „daily“, dann `daily.unividuell.org` und „Jetzt“ |

Gegenüber v5: Kapitel 8 war die Auflösung von `guess-hue` (Tipps auf dem Ring, Rangliste) und
fällt weg, ebenso die Auflösungs-Bilder in Kapitel 10. Kapitel 9 tauscht `stack-floor` und
`push-luck` gegen `song-snippet` und `spot-object`. Kapitel 10 hat ein `guess-hue`-Bild statt
zwei. `guess-hue` kommt damit zweimal vor (7 und 10).

## Ansätze

- **1 – v5-Gerüst behalten, Inhalt tauschen (gewählt).** Zeitraster, Karten und schneller Schnitt
  bleiben; jeder Platz bekommt einen frischen Clip. Schnell, und was funktioniert, bleibt.
- **2 – Neuer Schnitt auf demselben Track.** Namenskarten wie Trailer 1, Community-Momente.
  Verworfen: mehr Zeit, und der Teil, der an v5 gefällt, stünde zur Disposition.

## Was der Bau entscheidet

- Welcher Moment je Spiel: der bewegteste, lesbare, ohne Lösung. Ausschnitt und Kamera je Zelle.
- Ob tiefe Zooms scharf gerendert werden müssen (`camera.mjs`, wie Kapitel 4 in Trailer 1).
- Ablauf: erst Clips aufnehmen, dann der Schnittplan zum Mithören (`timeline/`), dann Render v6.

## Prüfen

- Kontaktbogen des Renders gegen die Anti-Ziele.
- `ebur128`: True Peak ≤ −1 dBFS.
- `check-frames`-Referenz für Trailer 2 neu setzen, sobald v6 abgenommen ist (die alte hält v5).
