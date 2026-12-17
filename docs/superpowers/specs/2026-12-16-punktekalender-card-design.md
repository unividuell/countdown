# Statistik-Card: Punktekalender

Vierte Statistik im Karussell aus `2026-12-15-statistik-card-design.md`. Spike: Artifact „Punktekalender
Spike“, Quelle in `.local/artifacts/statistik-kalender.html` (gitignored).

## Warum

Wo stehen wir auf dem Weg zum Ziel, und wie lief es bis hierher? Das Original zeigt nur die gespielten
Tage. Hier ist die ganze Laufzeit der Edition zu sehen, vom Spielstart bis zum Ziel (Vorgabe des
Nutzers).

## Ansätze

| Ansatz | Gewählt |
|---|---|
| A: Zeile = Woche, Ziel unten | nein — bei 300 Runden 3 px hohe Balken |
| B: Spalte = Woche wie im Original | nein — bei 300 Runden 5 px kleine Zellen in einer leeren Card |
| **B2: wie B, lange Laufzeiten brechen in Bänder um** | ja (Entscheidung des Nutzers) |
| C: Spirale auf das Ziel zu | nein — keine Wochentage |

## Darstellung

- Eine Zelle je Runde von `gamesFromRound` bis zum Ziel (Runde 1). Spalten sind Wochen, Montag oben.
- **Umbruch:** so viele Bänder (höchstens vier), wie die größten Zellen ergeben. Bis etwa 130 Runden
  ein Band, 300 Runden zwei.
- Ab 22 px steht der Tag in der Zelle. Monatsnamen über der Woche mit dem Ersten.
- **Ziel:** eigene helle Zelle mit Fahne, dazu unten „noch 22 Runden“ und „Ziel Do., 24. Juni 2027“.
- Künftige Runden sind hohl, abgeschlossene gefüllt, die laufende hat einen hellen Rahmen.
- Zum Start ist nichts gewählt, Kopfzeile „Punktekalender“ und „38 von 60 Runden“. Ein Tipp nennt
  „Runde −25: Songblitz“ (Wunsch des Nutzers), Datum und Punkte, ein zweiter hebt die Auswahl auf.
- Anders als die übrigen Statistiken lohnt sich die Card schon vor der ersten abgeschlossenen Runde:
  Laufzeit und Ziel stehen fest.

## Füllung

- **Phase 1:** ein Ton (`chart-mark`), kräftiger = größerer Anteil der Spieler mit Punkt.
- **Phase 2:** Profilfarbe dessen, der die Runde geholt hat (Entscheidung des Nutzers), bei Gleichstand
  geteilt. Das Original summiert die Punkte; dort wächst in Phase 2 nur der Einsatz, und Phase 1
  verblasst daneben.
- Ohne Punkte: leerer Grund. Sieger, die nicht mehr im Roster stehen: `chart-mark`.

## Kein Spoiler für Phase 2

Künftige Runden sehen alle gleich aus. Phase 2 erscheint erst mit ihrer ersten abgeschlossenen Runde,
denn die Card kennt nur deren eingefrorene `awardRule`, nie `phaseTwoStartRound`. Für die Linie im
Punkteverlauf gilt dasselbe.

## Daten

- `GET …/statistics/points` wie beim Punkteverlauf, je Runde ergänzt um `game` (Anzeigename). Beide
  Cards teilen sich eine Antwort.
- Ziel, Zeitzone und Spielfenster aus der Edition der Community, die laufende Runde aus der Antwort der
  Seite. Tage rechnet `roundStart` (`editionGrid.ts`), nur für die Anzeige.

## Animation

Die gespielten Runden füllen sich nacheinander in ihrer Reihenfolge (1,6 s, egal wie viele). Laufende
und künftige Runden stehen von Anfang an.
Einmal, sobald die Card im Bild ist; kein Knopf zum Wiederholen. Bei reduzierter Bewegung und im
Hintergrund steht gleich das Endbild.
