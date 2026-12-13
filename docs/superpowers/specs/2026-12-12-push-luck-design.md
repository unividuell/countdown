# `push-luck` — drücken, bis es knallt, oder vorher sichern

**Status:** beschlossenes Design (2026-12-12). Gegengelesen von einem Bauenden gegen den Code.

**Baut auf:** dem [Runden-Framework](2026-08-11-round-game-selection-design.md), dem
[Spiel-Labor](2026-08-08-game-lab-design.md) und den Schritten von [`echo-locate`](2026-10-25-echo-locate-design.md)
und [`mix-color`](2026-11-24-mix-color-design.md) (`GameType.step`, `StepContext`, `round_plays.steps`).
Phasen, Punkte, Auflösungs-Takt und Zwischenstand übernimmt es von
[`stack-floor`](2026-11-26-stack-floor-design.md) und [`turn-pipes`](2026-11-18-turn-pipes-design.md).

**Berührt:** eine Erweiterung am Spielvertrag (das Spiel bestimmt, was von einem Zug gespeichert wird) samt
ihren Aufrufern in `PlayService` und `LabService`, den Adapter `PushLuckGameType` (id
`push-luck`) in `game.internal`, die reinen Regeln im Modul `pushluck` (`Risk`), im Frontend `games/pushluck/` plus Einträge in `games/registry.ts` und
`gamelab/games.ts`. Keine Migration, keine neue Abhängigkeit.

## Zweck & Spielidee

Ein Spiel um Mut, das sich in einem Satz erklärt.

```
 ┌──────────────────────────┐
 │                          │
 │        ╭────────╮        │
 │        │        │        │  fetter roter Knopf,
 │        │    7   │        │  darin das Risiko des nächsten Klicks
 │        │    %   │        │  Zeichen blasser darunter
 │        ╰────────╯        │
 │                          │
 │        [  Abgabe  ]      │  nur Phase zwei
 │         Reicht mir       │
 └──────────────────────────┘
```

1. Ein fetter roter Knopf. **Klick k brennt mit (k − 1) % durch:** Klick 1 mit 0 %, Klick 2 mit 1 %, …,
   Klick 101 sicher.
2. Jeder Klick ist ein **eigener Wurf auf dem Server, im Moment des Klicks.** Nichts steht vorher fest.
3. **Phase eins:** Wer das verdeckte Ziel N erreicht, hat gewonnen — der Lauf endet von selbst.
4. **Phase zwei: Sichern** beendet den Lauf und sichert die Zahl der überstandenen Klicks.
5. **Brennt** ein Klick **durch**, ist der Lauf vorbei und zählt 0.

Die Zahlen hinter der Spannung: Etwa jeder zweite Lauf, der nie sichert, brennt vor Klick 13 durch. Wer
allein auf den Erwartungswert spielt, steigt nach 10 Klicks aus (≈ 6,3). In der Rangliste reicht das
nicht — wer gewinnen will, drückt weiter, als vernünftig ist.

- **Codename:** `push-luck` (Game-ID), `PushLuck*` (Klassen) — die Mechanik „push your luck“.
- **Anzeigename:** „Drückeberger“ (`push-luck`) — wer drückt, ist hier der Mutige; wer sich drückt, sichert früh.

## Ziele

- Jeder Klick ist ein echter Wurf mit der angezeigten Wahrscheinlichkeit. Der Spieler soll spüren und
  sich darauf verlassen können, dass sein Klick entscheidet.
- **Fair heißt: gleiche Chancen.** Jeder würfelt für sich; das Glück streut zwischen Spielern, die Treppe
  ist für alle dieselbe.
- **Genau ein Lauf** pro Runde, in beiden Phasen. Neuladen setzt nichts zurück.
- **Phase zwei verlangt die Entscheidung:** weiterdrücken oder sichern. **Phase eins ist reines
  Glück** — wie ein Spielautomat: drücken, bis N erreicht ist oder es knallt.

## Nicht-Ziele

- **Keine gemeinsame Bombe** (ein Seed pro Runde, dieselbe Klickzahl für alle) — verworfen: Der Klick
  wäre dann irrelevant, der Ausgang stünde vorher fest.
- **Keine vorab gezogene Bombe je Spieler** — aus demselben Grund. Daher kein „deine Bombe lag bei 17“
  — es gibt sie nicht.
- **Kein Geisterlauf** („du wärst bis Klick 14 gekommen“) — verworfen: Würfelt der Server ohne Klick
  weiter, sagt das Spiel selbst, dass es den Spieler nicht braucht. Jeder Wurf gehört zu einem Klick.
- **Kein Zufall aus dem Client** (Klickzeitpunkt, Nanosekunde): niemand trifft eine Nanosekunde, und
  eine Zeit aus dem Browser ist fälschbar.
- Keine Zeitwertung, kein Gleichstand-Brecher.
- Keine andere Treppe je Schwierigkeit: 1 % je Klick bleibt immer.

## Ansätze

| | Weg | Ergebnis |
|---|---|---|
| **1** | Der Klick ist ein Zug der Leiter. **Das Spiel bestimmt, was vom Zug gespeichert wird**: der Server würfelt und speichert den Wurf. Die Antwort wird wie bisher aus dem Gespeicherten berechnet. | **gewählt** |
| 2 | Eigene Tabelle für Würfe im Spielmodul | verworfen: baut Stufen, Sperre und „ein Zug zur Zeit“ des Rahmens nach |
| 3 | Würfe je Spieler aus einem Rundengeheimnis ableiten (rein, ohne Rahmen-Änderung) | verworfen: der Ausgang stünde vor dem Klick fest (siehe *Nicht-Ziele*) |
| 4 | Client würfelt, schickt die Klickzahl | verworfen: ein Skript sichert 100 |

Keine gemeinsame Bombe (siehe *Nicht-Ziele*) — dass Spieler einander Ergebnisse verraten, war dabei
kein Argument; das regelt die Gruppe.

## Der Zug: was der Server würfelt, wird gespeichert

Heute speichert ein Zug, was der Client schickt (`echo-locate`: Ping `{x, y}`, `mix-color`: Tropfen `{base}`),
und die Antwort wird für jede Antwort neu ausgerechnet. `push-luck` ist der erste Zug, dessen Inhalt
der Server erzeugt.

```
Klick ──► POST step (Eingabe: keine)
            │
            ├─ Spiel: was wird gespeichert?   ← neu, Vorgabe: die Eingabe des Clients
            │     push-luck: schon durchgebrannt? → 400; sonst Wurf {roll: 0…99} aus SecureRandom
            ├─ Rahmen: advanceStage(…, gespeichert)       (wie heute, bedingt auf die Stufe)
            └─ Antwort: step(params, stage, gespeichert)  (wie heute, rein)
                  push-luck: {blown: roll < stage}
```

- **Neuer Haken am Spielvertrag**, Vorbild `Judgement.guess` („das Spiel bestimmt die gespeicherte
  Zeile“): Er bekommt Params, Stufe, Eingabe, `StepContext` und eine Zufallsquelle und gibt zurück, was
  in `round_plays.steps` landet. **Vorgabe: die Eingabe unverändert** — `song-snippet`, `echo-locate`, `mix-color`
  bleiben unberührt. Name und genaue Signatur wählt der Bauende.
- **Die Zufallsquelle wird hineingereicht**, nicht im Spiel gebaut: im Betrieb `SecureRandom`, in
  Tests fest. Nicht `GameRandom` — dessen Ströme sind an die Runde gesät und gleich für alle.
- **Der Wurf ist eine ganze Zahl 0–99**, gleichverteilt. Klick auf Stufe s (= Klick s + 1) brennt bei
  `roll < s` durch. Keine Fließkommazahl im gespeicherten Zug.
- **`step` bleibt rein**: Er liest den gespeicherten Wurf und antwortet `{blown}`. Wird er mit
  Client-Eingabe aufgerufen, wirft er `InvalidStepException`.
- **Nach dem Durchbrennen kein weiterer Zug:** Der neue Haken sieht im `StepContext.earlier` einen
  durchgebrannten Wurf und wirft `InvalidStepException` → 400 — **vor dem Schreiben.** Im `PlayService`
  rollte die Transaktion einen späten Wurf zurück, das Labor (`LabService.skip`, ohne Transaktion)
  behielte ihn.
- **Ein Klick zur Zeit:** `advanceStage` ist bedingt auf die erwartete Stufe; ein Doppelklick ist der
  zweite Aufruf derselben Stufe → 409, wie heute. **Der Client sperrt beide Knöpfe bis zur Antwort.**
- **Sichern gegen einen laufenden Klick** (*Entscheidung des Entwurfs*): `recordGuess` prüft die
  Stufe nicht; trifft beides zugleich ein, kann die Zeile „7 gesichert“ sagen und `steps` einen 8. Wurf
  tragen. Kein Vorteil daraus — gezählt wird, was vor dem Sichern stand. Die Client-Sperre genügt; eine
  Stufenprüfung in `recordGuess` träfe jedes Spiel und wird nicht gebaut.
- **Die Leiter:** `stages = 102` — Stufe 0 vor dem ersten Klick, Klick 101 brennt sicher durch. Eine echte
  Decke, keine verdeckte.
- **Das Labor** nutzt denselben Haken über denselben Weg (`LabService`), Würfe in seinem
  In-Memory-Speicher.
- Zug-Antwort an andere: `OtherPlayDto.steps` trägt nur die gespeicherten Würfe — sie verraten nichts.

## Phasen

| | Phase eins | Phase zwei |
|---|---|---|
| Ziel | **verdecktes N** erreichen; der Lauf endet dort von selbst | die meisten Klicks sichern |
| Sichern | nein | ja |
| Qualifiziert | N erreicht | gesichert |
| `deviation` | `0.0` | `−Klicks` |
| Award | `ALL_QUALIFYING` — 1 Punkt | `CLOSEST_ONLY` — wer am meisten sichert, nimmt alles |

- **N ist das Rundengeheimnis.** Gezogen aus `GameRandom.solution`, nie in der Payload, erst über
  `solution()` nach der eigenen Abgabe. Verdeckt, damit jeder Klick der letzte sein kann — im Guten wie
  im Schlechten. Entscheidung gibt es in Phase eins keine; gezeigt wird N vorher nicht, auch kein Bereich.
- **N hängt an der Schwierigkeit:** ein Fenster, drei breit, das mit ihr wandert — leichteste Runde aus
  6–8, schwerste aus 14–16. Schmal, damit eine schwere Runde nicht leichter ausfällt als eine leichte.
  Erfolgschance einer Person: N = 8 ≈ 75 %, N = 12 ≈ 50 %, N = 14 ≈ 39 %, N = 16 ≈ 28 %. Bei fünf
  Spielern schafft es in der schwersten Runde mindestens einer zu ≈ 86 % (1 − (1 − P)⁵, über 14–16
  gemittelt). 16–18 (≈ 74 %) ließ bei sechs Spielern etwa jede fünfte Runde alle leer ausgehen — zu oft.
- **Erreicht:** Der Klick, der die N. Stufe übersteht, antwortet `reached`. Danach kein weiterer Zug
  (Haken wirft wie nach dem Durchbrennen, vor dem Schreiben).
- **Gleichstand teilt** (`deviation ==`), wie überall.
- `requiresReveal = false`, `scoresOnDuration = false`, `stagesScore = false` in beiden Phasen: der Lauf
  liegt Zug für Zug auf dem Server, ein Neuladen zeigt ihn genau so weiter. Nichts läuft auf Zeit.

## Abgabe

- **Die Abgabe ist ein Tipp ohne Inhalt** (`{}`); `judge` liest alles aus `GuessContext.steps`:
  Klicks = Zahl der Würfe, durchgebrannt oder nicht.
- **Phase zwei:** Sichern schickt die Abgabe. **Nach dem Durchbrennen** (beide Phasen) und **nach dem
  Erreichen** (Phase eins) schickt der Client sie von selbst. `judge` setzt `qualifies` aus den Würfen —
  so steht jeder Lauf mit Outcome in der Auflösung; Aufgeben (ohne Tipp) hätte keins.
- Schickt ein Client nach dem Ende nichts, bleibt die Zeile offen und bekommt keine Punkte; sie bleibt
  wie jede nie abgegebene Zeile verborgen.
- `judge` wirft `InvalidGuessException` bei einem Tipp mit Feldern, bei einer Abgabe ohne Klick und in
  Phase eins bei einer Abgabe, bevor N erreicht oder ein Wurf durchgebrannt ist (kein Sichern).

## Rundengeheimnis: die Ausgänge

| Ausgang | wann | Felder |
|---|---|---|
| Payload `PushLuckPayload` | sofort | `stepPercent` (1) — die Treppe, damit der Client sie nicht selbst kennt; `cashOut` — ob es den Sichern-Knopf gibt |
| Zug-Antwort `PushLuckRoll` | je Klick | `blown`, `reached` |
| Outcome `PushLuckOutcome` | nach eigener Abgabe, an alle | `clicks`, `blown` |
| Lösung `PushLuckSolution` | nach eigener Abgabe | `target` (N) in Phase eins; `null` in Phase zwei |
| Szene | — | `null` |

- Jeder Ausgang bekommt seinen Feldmengen-Test ([game-rounds.md](../../../.claude/guidelines/game-rounds.md)).
- **Das Outcome trägt kein N und keinen Abstand dazu.** Die Punkte der anderen sieht man ohnehin erst
  nach der eigenen Abgabe.
- **Der Client leitet nichts Geheimes ab:** Die angezeigte Wahrscheinlichkeit ist Stufe × `stepPercent`
  — öffentlich. N kennt er erst mit der Lösung.

## Integrität

- **Kein Zufall verlässt den Client.** Der Server würfelt, speichert, antwortet.
- **Die Decke, benannt:** keine. Ein Skript kann nur so klicken wie ein Mensch; es weiß N nicht und
  kennt den nächsten Wurf nicht. Was bleibt, ist Absprache in der Gruppe — akzeptiert.

## Brett

- Mobil zuerst. **Das Brett ist ein fetter roter Knopf** in der Mitte, rund, mit Tiefe. **Im Knopf steht
  das Risiko des nächsten Klicks:** 0, 1, 2, … in Prozent; die Zahl mittig, das %-Zeichen eine Zeile darunter, blasser. Sonst nichts — keine Klickzahl, keine Skala, kein
  Wurf zu sehen; das kommt erst in der Auflösung. **Der Knopf glüht mit jedem Klick heller:** er
  startet gedimmt und hellt anfangs stark auf, dann flacher (1 − e^(−n/6)), weil kaum ein Lauf über
  ~15 Klicks kommt; linear bis 100 sähe man nichts.
- **Sichern-Knopf** (nur Phase zwei) darunter, zurückhaltend: „Abgabe“, darunter kleiner „Reicht mir“.
  Erst nach dem ersten Klick aktiv.
- **Erreicht** (Phase eins): Jubel statt Knall, Abgabe geht von selbst raus.
- **Der Wurf braucht Spannung:** Während der Anfrage zittert der Knopf; die Latenz ist Teil der
  Spannung, nicht Wartezeit. Eine Mindestdauer stellt der Bauende im Labor ein.
- **Überstanden:** kurzer Klack, die Prozentzahl im Knopf steigt.
- **Durchgebrannt:** nur der Knopf blitzt dreimal in einer Sekunde weiß auf (mehr erlaubt WCAG
  nicht), jeweils hart auf einem Knall des Kurzschlusses, und bleibt blass und leer zurück, kein
  Schwarz; bei reduzierter Bewegung kein Blitzen
  ([frontend-ui.md](../../../.claude/guidelines/frontend-ui.md)). Danach geht die Abgabe von selbst raus.
- **Gesichert:** Kasse klingelt, Abgabe geht raus.
- Ton über `useSoundStage()` wie bei den anderen Brettern.

## Auflösung

Wie `stack-floor` und `turn-pipes`: Takt, Zwischenstand; in Phase zwei der Sieger vorn, in Phase eins im
Kopf „Ziel: N Klicks“. **Die Fläche ist so hoch wie die Spuren**, nicht quadratisch wie das Brett: ein leeres Quadrat wirkte, als fehle etwas. Oben rechts die Legende, darunter die Klickzahlen, dann die Spuren.
Darauf die **Klickspuren**: eine Zeile je Spieler, ein Punkt je Klick.

```
                                  ┊N
 Ben  ● ● ● ● ◉ ● ● ● ●           ┊✓
 Ich  ● ● ● ● ● ● ● ◉ ●           ┊✓
 Tom  ● ● ● ● ● 💥                 ┊
 Lea  ● ● 💥                       ┊
```

- **Farbintensität wie eine Heatmap: wie knapp der Wurf war.** Abstand = Wurf − Risiko (beide in
  Prozentpunkten); je kleiner, desto heißer der Punkt. Locker überstanden: blass. Knapp: glühend. Der
  durchgebrannte Klick ist 💥.
- **Ende der Zeile:** ✓ gesichert oder N erreicht, 💥 durchgebrannt.
- **Phase eins:** eine goldene Spalte bei N.
- Würfe der anderen kommen aus `OtherPlayDto.steps` — nicht geheim.
- Antippbare Namen gibt es nicht. Viele Spieler: die Fläche scrollt in sich.

## Labor

Läuft durch denselben Ablauf wie jedes Spiel, Rampe zuschaltbar. N-Bereich und Mindestdauer des Wurfs
werden im Code eingestellt und im Labor geprüft.

## Leitlinien danach

- `game-rounds.md`, *Stages*: „The input is stored, the answer never“ wird zu „what the game chooses to
  store — by default the input — is stored, the answer never“; `push-luck` als erster Zug, den der
  Server erzeugt.
- `game-integrity.md`: `push-luck` als Spiel ohne Decke — der Zufall entsteht auf dem Server, im
  Moment des Zugs.

## Dem Bauenden überlassen

- Name und Signatur des neuen Hakens; wie die Zufallsquelle hineingereicht wird.
- Mindestdauer des Wurfs, Zittern, Klänge.
- Farbskala der Heatmap (hell und dunkel lesbar).
- N-Bereich — vorläufig, im Labor eingestellt.
