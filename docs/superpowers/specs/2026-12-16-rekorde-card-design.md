# Statistik-Card: Rekorde

Fünfte Statistik im Karussell aus `2026-12-15-statistik-card-design.md`. Spike: Artifact „Rekorde und
Weltkarte Spike“, Quelle in `.local/artifacts/statistik-rekorde-weltkarte.html` (gitignored).

## Warum

Wer hält in welchem Spiel den Bestwert, und wie gut bin ich selbst? Jeder Spieler soll zu jedem
sinnvollen Spiel seinen Rekord sehen (Vorgabe des Nutzers).

## Ansätze

| Ansatz | Gewählt |
|---|---|
| **A: Steckbrief — alle Spiele, Spieler unten wählbar** | ja (Entscheidung des Nutzers) |
| B: Raster Spiel × Spieler | nein — die Werte stehen erst nach einem Tipp da |
| C: Rangliste für ein Spiel | nein — das Profil eines Spielers braucht 14 Tipps |

## Darstellung

- Zwei Spalten, ein Feld je Spiel nach Name sortiert: Name, Wert, darunter eine Linie mit einem Punkt
  je Spieler. Ganz rechts ist der Bestwert.
- Ohne Auswahl stehen die Bestwerte der Community mit Kürzel da, bei Gleichstand die Anzahl („2×“).
- Ein Tipp auf einen Spieler zeigt dessen Rekorde mit Platz; ein Bestwert ist hinterlegt. Kopfzeile:
  Kürzel, Zahl der Rekorde und Bestwerte.
- Ein Tipp auf ein Spiel nennt oben, was gemessen wird („Abstand auf dem Farbkreis“).
- Legende wie beim Punkteverlauf. Zu Beginn ist nichts gewählt, ein zweiter Tipp hebt auf.
- Abstand auf der Linie: Verhältnis zum Bestwert. So passen Grad, Prozent und Sekunden auf dieselbe
  Linie, und ein Ausreißer drückt die anderen nicht zusammen.

## Was ein Rekord ist

Eine Funktion nennt ihn für alle Spiele (`personalBestOf`), aus einer abgeschlossenen, abgegebenen Runde.
Die Spiele selbst wissen nichts von Rekorden; ein Test verlangt für jedes eine Regel:

| Spiel | Rekord |
|---|---|
| `guess-hue`, `match-scale`, `mix-color`, `paint-ratio` | kleinster Abstand, auch außerhalb der Toleranz |
| `echo-locate` | kleinster Abstand in Feldern, in beiden Phasen |
| `deduster` | schnellste Reaktion im Schnitt, nur vollständige Läufe |
| `song-snippet` | wenigste gehörte Sekunden, nur gelöst |
| `stack-floor` | meiste Etagen |
| `push-luck` | meiste Klicks, nur gesichert oder am Ziel |
| `copy-blocks`, `find-pattern`, `place-patch`, `spot-object`, `turn-pipes` | schnellste Zeit, nur gelöst |

Letzte Zeile: Wo die Dauer zählt, ist sie der Rekord.

- Gestrichene Tipps zählen nicht, vom Spielleiter bestätigte schon (`effectiveQualifies`).
- Ein Spiel ohne Rekord fehlt. Die Zeitspiele fehlen deshalb in Phase 1: **kein Spoiler**, dass es
  später auf Zeit geht.
- Die laufende Runde fehlt wie bei den Spielstärken.
- Bestwert und Platz gelten unter den Spielern im Roster.

## Backend

`GET /api/communities/{slug}/statistics/records` →
`[{ id, displayName, higherIsBetter, records: { <userId>: 2.91 } }]`. Rohwerte; Einheit und Format
kennt das Frontend (`statistics/records.ts`), ein Test verlangt für jedes Spiel einen Eintrag.

## Animation

Die Punkte laufen Zeile für Zeile von links an ihren Platz, beide Spalten gleichzeitig (1,4 s). Der
Bestwert und sein Halter blenden dabei ein.
Einmal, sobald die Card im Bild ist; kein Knopf zum Wiederholen. Bei reduzierter Bewegung und im
Hintergrund steht gleich das Endbild.
