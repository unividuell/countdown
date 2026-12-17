# Statistik-Card: Spielstärken

Zweite Statistik im Karussell aus `2026-12-15-statistik-card-design.md`. Spike mit vier Varianten:
Artifact „Spielstärken Spike“, Quelle in `.local/artifacts/statistik-staerken.html` (gitignored).

## Warum

Wer ist in welchem Spiel gut? Im Original ein gestapelter Balken je Spieler aus summierten Punkten.
Zwei Gründe dagegen: Phase 2 vergibt bis zu 58 Punkte in einer Runde und verzerrt die Summe, und 14
Spiele brauchen 14 unterscheidbare Farben.

## Ansätze

| Ansatz | Gewählt |
|---|---|
| A: Balken je Spieler, ein Spiel hervorgehoben | nein — zeigt nur ein Spiel auf einmal |
| B: Balken je Spiel, Abschnitte in Spielerfarben | nein — ab 10 Spielern unleserlich |
| **C: Raster, Zeile = Spiel, Spalte = Spieler** | ja (Entscheidung des Nutzers) |
| D: Spinnennetz, alle Spieler in ihrer Farbe | nein — bei 15 Spielern ein Knäuel |

## Zählregel

- +1 je Runde mit mehr als 0 Punkten, in beiden Phasen (Entscheidung des Nutzers).
- Ein Feld zeigt den **Anteil** an den Runden dieses Spiels, sonst leuchtet nur, was oft drankommt.
- Verpasste Runden zählen als nicht gewonnen.
- **Nur abgeschlossene Runden** im Spielfenster. Die laufende verriete, wer schon gepunktet hat, und
  ist in Phase 2 noch vorläufig. Der Kuchen zählt sie mit, die Rundenzahlen dürfen also um eins
  abweichen.

## Darstellung

- Zeilen alphabetisch nach Anzeigename (Entscheidung des Nutzers: vorhersagbar). Nur Spiele, die schon
  abgeschlossen dran waren.
- Spalten in der Reihenfolge des Rosters auf der Seite (Entscheidung des Nutzers). Die Card nimmt die
  Liste, die oben steht: dieselbe Reihenfolge, derselbe Spoiler-Schutz, keine zweite Sortierung.
- Ein Ton (`chart-mark`), Deckkraft = Anteil; 0 bleibt leer. Jeder Anteil über 0 ist sichtbar.
- Zum Start ist nichts gewählt, Kopfzeile: „Gewonnene Runden“ und „42 Runden“. Tippen oder
  Pfeiltasten wählen ein Feld: „Fry · Songblitz“ und „5 von 6 gewonnen“. Ein zweiter Tipp darauf hebt
  die Auswahl auf (Entscheidung des Nutzers).
- Noch keine Runde abgeschlossen: ein Satz statt des Rasters.

## Karussell

- Vor dem Ziel: Countdown · Spielverteilung · Spielstärken. Der erste Wisch lädt beide Statistiken.
- Nach dem Ziel: Spielverteilung · Spielstärken. Leere oder fehlgeschlagene Cards fallen weg.

## Daten

Kein eigener Endpunkt: Die Card rechnet aus `GET …/statistics/points` (`statistics/wins.ts`), wie
Punkteverlauf und Punktekalender. Zuerst gab es `/statistics/wins`; seit jede Runde dort ihr Spiel
nennt, war er doppelt.

## Animation

Alle Felder wachsen gleichzeitig an ihren Platz (0,6 s; Entscheidung des Nutzers, zuerst war es eine
Welle).
Einmal, sobald die Card im Bild ist; kein Knopf zum Wiederholen. Bei reduzierter Bewegung und im
Hintergrund steht gleich das Endbild.
