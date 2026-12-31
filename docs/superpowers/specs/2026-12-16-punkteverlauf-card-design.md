# Statistik-Card: Punkteverlauf

Dritte Statistik im Karussell aus `2026-12-15-statistik-card-design.md`. Spike: Artifact „Punkterennen
Spike“, Quelle in `.local/artifacts/statistik-rennen.html` (gitignored).

## Warum

Wie ist es zum heutigen Stand gekommen? Das Roster zeigt nur das Ergebnis. Erste Kurve, also auch der
Test, ob der gemeinsame Chart-Stil Achsen trägt.

## Ansätze

| Ansatz | Gewählt |
|---|---|
| A: animiertes Balkenrennen wie im Original | nein — danach bleibt nur der Stand stehen, den das Roster schon zeigt |
| **B: eine Linie je Spieler, Höhe = Punkte** | ja (Entscheidung des Nutzers) |
| C: eine Linie je Spieler, Höhe = Platz | nein — mit 15 Spielern ein Geflecht |

## Darstellung

- Linien in der Profilfarbe der Spieler (Entscheidung des Nutzers). Zu dunkle oder zu helle werden in
  der Helligkeit an den Card-Grund angepasst, der Farbton bleibt.
- **Legende** mit allen Spielern in Roster-Reihenfolge, Gewählte fett (Entscheidungen des Nutzers).
  - Ein Tipp wählt einen Spieler dazu oder ab; gewählte leuchten, der Rest tritt zurück. So sind auch
    zwei oder drei vergleichbar.
  - Ist niemand gewählt, sind alle Linien gleich stark. Kein eigener Knopf dafür: Abwählen genügt
    (Entscheidung des Nutzers).
  - Zu Beginn ist der eigene Spieler gewählt (Entscheidung des Nutzers), ohne eigenen niemand.
  - Eine Reihe ist 28 px hoch (Wunsch des Nutzers): Die Höhe gehört den Linien.
- Name am Linienende, bei gewählten mit Punkten. Überlappende Namen rücken auseinander.
- Achsen: drei bis fünf runde Punktwerte; unten erste und letzte Runde. Beginnt Phase 2 im Bild,
  markiert sie eine gestrichelte Senkrechte.
- **Abspielen:** Die Linien laufen einmal von selbst ein, sobald die Card zu sehen ist, in 8 Sekunden
  unabhängig von der Rundenzahl. Danach Knopf zum Wiederholen; während es läuft, pausiert er und setzt
  fort (beides Entscheidung des Nutzers). Bei reduzierter Bewegung und im Hintergrund steht gleich der
  Endstand, bei reduzierter Bewegung ohne Knopf.
- Erste Statistik im Karussell (Entscheidung des Nutzers): direkt nach dem Countdown, nach dem Ziel
  ganz vorn.

## Zählregel

Summe der Punkte je abgeschlossener Runde im Spielfenster. Der Endwert ist damit die gelbe Zahl im
Roster. Die laufende Runde fehlt aus demselben Grund wie bei den Spielstärken.

## Backend

`GET /api/communities/{slug}/statistics/points` →
`{ rounds: [{ number, awardRule }], points: { <userId>: [n, …] } }`, Runden zeitlich aufsteigend,
`points` je Runde an derselben Stelle. Wer nie gepunktet hat, fehlt. Eine Liste je Spieler statt einer
Zeile je Runde: die UUID steht so einmal statt bis zu 140-mal in der Antwort.

`awardRule` kommt aus der eingefrorenen Runde: Die Schwelle von Phase 2 kann ein Admin nachträglich
verschieben.
