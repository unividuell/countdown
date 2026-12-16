# Statistik-Card: Spielverteilung

Spike (Zustände + Kuchen-Varianten): Artifact „Statistik-Card Spike“, Quelle in `.local/artifacts/statistik-card.html`
(gitignored).

## Warum

Spaß und Neugier für alle Mitglieder: Wie oft kam in der laufenden Edition welches Spiel dran? Erste
von mehreren Statistiken. Jede Statistik ist eine eigene Card, sie teilen kaum etwas außer dem
Chart-Stil.

## Ziele

- Eine Card mit einem Donut: ein Stück je Spiel, das in der laufenden Edition schon dran war.
- Die Card lebt im Slot, in dem heute unter der Spielrunde der Countdown steht. Der Slot wird ein
  Karussell: Index 0 Countdown, Index 1 Statistik. Wischen schaltet.
- Ein gemeinsamer Chart-Stil für alle künftigen Charts (Achsen und Kurven kommen sicher).

## Nicht-Ziele

- Weitere Statistiken. Das Karussell nimmt sie später auf, gebaut wird nur diese.
- Bestehende Charts (`DedusterChart`, `MixPie`) auf den neuen Stil umstellen. Sie hängen an
  Spielerfarben und am Spiel; umgestellt wird erst, wenn sie ohnehin angefasst werden.
- Statistik über frühere Editionen.

## Anti-Ziele

- Eine Chart-Lib, die selbst zeichnet und stylt (Chart.js, ECharts): genau der Ärger aus dem Original
  — große API, Brüche beim Versionssprung, Stil nicht an Farbrollen und Dark Mode zu hängen.
- 14 Farben für 14 Spiele: nicht unterscheidbar, auch nicht mit Legende.
- Die Statistik verrät das Spiel von morgen (siehe Zählregel).

## Ansätze

| Ansatz | Gewählt |
|---|---|
| Komplette Chart-Lib | nein (Anti-Ziel) |
| Eigenbau ohne Lib | nein — trägt für den Donut, aber Achsen und Kurven kommen sicher |
| **Eigenbau mit d3-shape als Geometrie** | ja (Entscheidung des Nutzers) — reine Pfad-Funktionen, kein Zeichnen, keine Stile, API seit v3 (2021) stabil |
| Karussell-Lib (Embla o. ä.) | nein — Abhängigkeit für etwas, das CSS kann |
| **Native Wisch-Leiste, CSS Scroll-Snap** | ja |
| Kuchen A: ein Ton, antippen | nein |
| Kuchen B: Name im Stück, zwei Töne, Liste | nein |
| **Kuchen C: Name im Stück, ein Ton, antippen** | ja (Entscheidung des Nutzers) |
| Kürzel (Vokale raus, groß) statt Namen | nein — Nutzer wollte danach volle Namen; passen am Handy (gemessen bei 375 px) |

## Zustände der Seite

Gemessen am Code (Spike, Teil 1). Das Spielfenster endet immer bei Runde 0: `gamesUntilRound` ist
systemverwaltet, DB-Default 0, nirgends gesetzt. Ab Runde 1 (Ziel-Zeit) gibt es kein Spiel mehr.

| | Wann | Hauptplatz | Slot darunter heute | Slot darunter neu |
|---|---|---|---|---|
| S1 | keine Edition | „Noch kein Termin“ | – | – |
| S2 | Runde ≤ 0, kein Spiel (vor dem Fenster, oder kein Spieltyp) | Countdown | – | – (Entscheidung des Nutzers: kein Karussell) |
| S3 | Runde ≤ 0, Spielrunde | Spielrunde | Countdown | **Karussell: Countdown · Statistik** |
| S5 | Runde ≥ 1, mit Punkten | Abschlussposter | – | **Statistik** (Slot ohne Countdown) |
| S6 | Runde ≥ 1, ohne Punkte | „Viel Spaß“ | – | **Statistik** |

„Abgeschlossene Runden“ hängt in jedem Zustand mit Runden darunter, unverändert. Der Slot sitzt
zwischen Hauptplatz und Historie.

In S5/S6 hat der Slot nur die Statistik: keine Karussell-Steuerung, keine Punkte.

## Keine Statistik zu nur einem Spiel

Entscheidung des Nutzers, nachdem eine Weltkarte der `spot-object`-Tipps schon gebaut war:

- Sie verriete das Spiel, bevor es zum ersten Mal dran war. Hält man sie bis dahin zurück, kommt ihr
  Punkt erst nach dem Laden dazu, also sichtbar zu spät.
- Alle anderen Statistiken handeln von allen Spielen; eine für ein einzelnes braucht es nicht.

## Zählregel

- Gezählt werden die Runden der aktiven Edition mit `round_games`-Zeile, deren Nummer **≤ der laufenden
  Runde** ist und im Spielfenster liegt (`gamesFromRound ≤ n ≤ gamesUntilRound`, wie
  `RoundGameStore.previousRound`).
- Die laufende Runde zählt mit: Welches Spiel kommt, ist kein Geheimnis (`NotRecentlyPlayed`). Die
  nächste Runde `n + 1` ist schon einen Tag vorher materialisiert und zählt **nicht**.
- „Dran“ heißt angekündigt, nicht „von jemandem gespielt“.
- Ein Spiel mit 0 Runden bekommt kein Stück. Unter dem Donut steht nichts dazu (der Spike hatte
  „Noch nicht dran: …“ als Zeile außerhalb der Card; nicht übernommen, die Card ist quadratisch und voll).
- Ohne gezählte Runde (z. B. S6 einer Edition ohne je ein Spiel) zeigt der Slot nichts.

## Backend

- Eigenes Modul `statistics` (Entscheidung des Nutzers): künftige Statistiken haben mit Spielen nichts
  zu tun, also gehören sie nicht ins `game`-Modul. Endpunkte unter
  `/api/communities/{slug}/statistics/…`, diese z. B. `GET …/statistics/games` →
  `[{ "id": "song-snippet", "displayName": "Songblitz", "rounds": 19 }]`.
- Das `game`-Modul stellt die Zählung als öffentliche Abfrage bereit (Muster wie `CountdownQuery`);
  `statistics` ruft sie auf und liest keine fremde Tabelle.
- Zugang wie die Runden: aktive Mitglieder und Super-Admin; sonst die Antwort, die
  `AnnouncementService.resolve` heute gibt.
- `displayName` aus dem Katalog. Ein Spiel, das nicht mehr im Katalog steht, aber Runden hat: zählt mit,
  Name = ID.
- Eine `GROUP BY game_type`-Abfrage auf `game.round_games`.

## Frontend

### Chart-Basis `ui/chart/`

- `d3-shape` als Abhängigkeit (nur `pie`, `arc`). `d3-scale` kommt erst mit dem ersten Achsen-Chart.
- Farben als Rollen in einer eigenen Datei, z. B. `ui/chart/chart.css` mit eigenem `@theme`-Block,
  von `main.css` importiert (Entscheidung des Nutzers). Die Regel in `frontend.md` wird allgemeiner:
  Jeder Farbwert ist genau einmal zentral definiert, in einer oder mehreren Theme-Dateien — keine
  Ausnahme für Charts. Rollen (`light-dark`), z. B. `--color-chart-mark`, `--color-on-chart-mark`,
  `--color-chart-mark-selected`, `--color-on-chart-mark-selected`. Im Spike: Stücke `#92b7fe` /
  ausgewählt `#f0abfc` auf dunklem Grund, im Dark Mode `#0e3b9d` / `#86198f` auf hellem.
- Eine Donut-Komponente: Stücke mit Wert und Name, ausgewählter Schlüssel, Ereignis bei Antippen, Inhalt
  der Mitte als Slot.
- Die Kopfzeile „Spielverteilung · 140 Runden“ und die Card selbst gehören nicht zur Chart-Basis.

### Donut (aus dem Spike, Variante C)

- Größtes Stück zuerst, Start oben, im Uhrzeigersinn; gleiche Zahl nach Name.
- Ein Ton für alle Stücke, 2 px-Lücken (`padAngle`), runde Ecken.
- Name im Stück entlang des Radius, links gedreht, damit lesbar. 12 px, sonst 11, sonst 10, sonst kein
  Name. Ring: innen 0,42 R.
- Antippen hebt ein Stück hervor; in der Mitte Name (so groß, wie das Loch erlaubt, höchstens 26 px)
  und „19 von 140“. Anfangs ist nichts ausgewählt und die Mitte leer; ein zweiter
  Tipp hebt die Auswahl auf.
- Kopfzeile der Card: „Spielverteilung“ fett links, „140 Runden“ rechts, wie bei allen Statistiken.
- Card-Grund wie der Countdown (`bg-inverse-surface`, `round-bleed`, `aspect-square`).

### Karussell

- Native horizontale Wisch-Leiste, `scroll-snap-type: x mandatory`, ein Snap-Kind je Card.
- Steuerung nur über Punkte, **keine Pfeile** (Entscheidung des Nutzers). Die Punkte sitzen unten in der
  Card, relativ groß, jeder ein Knopf mit 44 px-Trefferfläche; ein Klick springt zur Card. Damit
  kommen auch Maus und Tastatur ohne Scrollbalken weiter.
- Beim Wechsel klappen die Punkte um wie auf der Flip-Dot-Anzeige (Wunsch des Nutzers): der alte aus,
  der neue an. Ein Sprung über mehrere Cards läuft durch die Punkte dazwischen.
- Der Countdown-Inhalt rückt dafür nach oben: Er hängt heute schon schief an der Unterkante der Card
  (Entscheidung des Nutzers). Die Statistik-Card hält dieselbe Punkte-Zeile an derselben Stelle frei.
- S5/S6 (nur eine Card): keine Punkte.
- S3: Statistik wird geladen, sobald die Statistik-Card zum ersten Mal sichtbar wird.
- S5/S6: Statistik wird sofort geladen, der Slot hält solange ein Quadrat frei (wie
  `fallback-placeholder`), damit „Abgeschlossene Runden“ nicht springt. Kommt nichts zurück, fällt das
  Quadrat weg — nur in einer Edition ohne je ein Spiel.

### Karten-Labor

- Neuer Eintrag „Statistiken“ in `cardlab/cards.ts` (Entscheidung des Nutzers): das Karussell wie in
  S3 mit allen vorhandenen Statistik-Cards, mit Beispieldaten. So sind Donut und Karussell ohne
  laufende Edition prüfbar.

## Dem Builder überlassen

- Genaue Pfade, Struktur der Komponenten.
- Wann die Statistik neu geladen wird (z. B. beim Rundenwechsel).
- Barrierefreiheit im Detail (Tastatur durch die Stücke, Textalternative zum Donut).
