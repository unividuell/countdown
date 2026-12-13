# `echo-locate` — einen Spruch im Nebel orten

**Status:** umgesetzt (2026-10-29). Erweitert 2026-11-19: beliebig viele Pings, kurzer Klick pingt,
langer Klick setzt Pins, „Markierungen löschen“, Spalte „Pings“, Phase zwei auf Zeit hinter der
geteilten Versiegelung. Ping-Kosten in der Wertung waren ein Irrweg und sind zurückgenommen
(Clemens, 2026-11-19).

**Baut auf:** dem [Runden-Framework](2026-08-11-round-game-selection-design.md), den
[Runden-Assets](2026-10-17-round-assets-design.md), dem [Spiel-Labor](2026-08-08-game-lab-design.md)
und dem [Audio-Pool](2026-10-24-audio-pool-design.md). Phasen und Punkte übernimmt es wörtlich von
[`paint-ratio`](2026-10-22-paint-ratio-design.md) und `guess-hue`: kein Aufdecken, keine Uhr,
Toleranz nur in Phase eins. Die Stufen-Leiter von [`song-snippet`](2026-08-20-song-snippet-design.md) wird
hier zu einem Schritt mit Daten verallgemeinert. Den Entwurf auf dem Gerät und die antippbaren Namen
in der Auflösung kennt es von `paint-ratio` und [`copy-blocks`](2026-10-16-copy-blocks-design.md).

**Steht neben:** [Anti-Cheat](2026-08-02-anti-cheat-design.md), mit einer benannten Decke (siehe
*Integrität*).

**Reihenfolge:** Erst wird der Audio-Pool gebaut und als eigener PR nach `develop` gemergt (Clemens,
2026-10-25: „erst Ton-Pool, dann Spiel“). `echo-locate` setzt danach auf `develop` auf. Ohne Pool kommt kein
Clip in eine Community, das Spiel bliebe unverfügbar und das Labor ohne Runde — einen Ersatz-Clip-Weg
gibt es deshalb nicht. Zu diesem Plan gehören vom Pool nur der erste Export (`AudioPoolQuery`,
`playableIds`) und seine Umsetzung in `audiopool.internal`.

**Berührt:**

- ein neues Modulith-Modul `echolocate` (Logik und Clip-Aufbereitung, **kein Schema**);
- den Adapter `EchoLocateGameType` in `game.internal`;
- das Framework: zwei Methoden am Vertrag (`GameType.step`, `GameType.stagesScore`), `PlayService.skip`
  und `PlayService.guess`, eine Spalte in `game.round_plays`, die Play-DTOs, `LabService` und
  `LabRoundStore`;
- das Framework, zweitens: die **Schwierigkeit** (`RoundContext.difficulty`, berechnet in
  `RoundMaterialiser`, im Labor aus dem Seed);
- den ersten Export des Audio-Pools (`AudioPoolQuery`, `playableIds`);
- im Frontend ein neues Spielverzeichnis `games/echolocate/`, die Einträge in `games/registry.ts` und
  `gamelab/games.ts`, `GameProps`, `useRound.skip`, `api/rounds.ts`, `gamelab/api.ts` und
  `LabControls` (Anzeige der Schwierigkeit).

## Zweck & Spielidee

Irgendwo auf einer abstrakten Fläche steckt ein Spruch aus der Community, später in der Edition auch
zwei, versteckt zwischen Störgeräuschen. Der Spieler setzt **Pings**: von jedem wächst eine Welle,
und jede Quelle, die sie erreicht, erklingt **genau dann**, wenn die Welle dort ankommt. Hört er einen
Spruch, tippt er aufs Feld, und dort bleibt ein Ring stehen. Drei Ringe schneiden sich ungefähr am
Ziel. Dort setzt er einen **Pin**, einen pro Spruch.

Entstanden aus einem Spike (2026-10-24). Was er gezeigt hat und was daraus folgt:

- **Eine Lautstärke-Glocke ist zu leicht.** Die erste Fassung (der Spruch wird lauter, je näher der
  Finger kommt) löste man per Gehör-Bergsteigen in Sekunden. Verworfen.
- **Vom Spiel gezeichnete Echo-Ringe sind zu leicht.** Mit exakten Kreisen ist die Runde reine
  Geometrie; Clemens traf jedes Mal genau.
- **Selbst markieren ist das Spiel** (Clemens: „Gutes Spiel. Selbst markieren zu müssen ist es.“).
  Die eigene Reaktionszeit macht die Ringe ungenau genug, dass es schwer wird.
- **Drei Pings sind das Minimum.** Mit zweien bleibt ein 50:50 zwischen zwei Schnittpunkten.
  Seit 2026-11-19 gibt es beliebig viele (siehe *Beliebig viele Pings*).
- **Zwei Sprüche gehen mit Selbst-Markieren.** Solange das Spiel zu jeder Antwort einen Kreis zeichnete,
  überforderten zwei: zu viele Kreise. Markiert man selbst, spielen sie sich „auch sehr gut“ und sind
  schwerer (Clemens, 2026-10-26). Aber nicht von Anfang an: eine Runde hat einen oder zwei, nach der
  *Schwierigkeit*.
- **Warten auf den Server stört nicht.** Mit simulierter Latenz (Median 350 ms, Deckel 2,5 s) war der
  Vorlauf vor jeder Welle „gar kein Problem“.
- **Der Spruch muss sofort mit Laut beginnen.** Stille am Anfang verschiebt jeden Ring. Der Schnitt am
  ersten Laut ist spielentscheidend (siehe *Der Clip*).

Referenz zum Anfassen: Branch `feature/audio-snippet-game-mechanics-473e7c` (Stand `20db6a38`), Seite
`/c/[slug]/spike/radar`, Code unter `webapp-vue/src/spike/listen/`. Der Spike rechnet alles im
Browser; hier rechnet der Server. Die Clips des Spikes liegen gitignored und sind nicht im Repo.

- **Codename:** `echo-locate` (Game-ID), `echolocate` (Modul), `EchoLocate*` (Klassen).
- **Anzeigename:** „Peilung“ (`echo-locate`, gewählt 2026-10-25): man peilt eine Quelle über ihr Signal an, und wer
  „keine Peilung hat“, hat keinen Plan — das Gefühl im Nebel.

## Die Regeln

**Das Feld:** 20 × 20 Zellen, quadratisch. Jede Quelle sitzt auf einer Zellmitte, je zwei mindestens
2 Zellen auseinander, zwei Clips mindestens 5 (siehe *Der Tipp*). Auf dem Feld liegen **ein oder zwei
Clips** (siehe *Schwierigkeit*) und **sechs Störquellen**, deren Arten reihum vergeben werden: Vögel,
Bach, Kuh, Wind, Regen, Vögel. Wie viele Clips es sind, steht auf dem Feld.

**Ein Ping** startet an der getippten Stelle eine Welle, die mit **3 Zellen pro Sekunde** wächst, bis
zu einem Radius von **12 Zellen** (60 % der Feldbreite). Jede Quelle innerhalb dieses Radius erklingt
einmal, und zwar `Abstand / Tempo` Sekunden nach dem Start der Welle. Der nächste Ping geht erst, wenn
Welle und Nachklang vorbei sind. Pings gibt es **beliebig viele**, bis zu einer Obergrenze, die
niemand sieht (999). Alle Pings sind nach dem Tipp für die Mitspieler sichtbar.

**Selbst markieren:** Ein Tipp aufs Feld, während eine Welle läuft, lässt einen Ring stehen — um den
Ping, mit dem Radius, den die Welle im Moment des Tipps hatte. So viele pro Welle, wie Clips auf dem
Feld liegen; ein Ring sagt nicht, zu welchem Spruch er gehört. Die Ringe sind ein
Werkzeug des Spielers und werden nicht gewertet. Sie reisen mit dem Tipp, damit die Auflösung zeigt,
wie jeder geschätzt hat (siehe *Der Tipp*). Automatische Echo-Ringe und Nebel aus dem Spike gibt es im
Spiel nicht.

**Die Pins:** genau einer pro Clip, ohne Namen. Ein langer Klick (500 ms) setzt einen Pin, ein langer
Klick auf einen Pin hebt ihn wieder ab — jederzeit, auch während einer Welle (Clemens, 2026-11-19).
Abgegeben wird mit dem `HoldButton`, sobald alle Pins stehen (siehe *Das Feld*).

**Die Phasen** (Phase zwei seit 2026-11-19 auf Zeit, wie `turn-pipes` und `place-patch`):

| | Phase eins | Phase zwei |
|---|---|---|
| Aufdecken | nein, das Feld ist sofort da | ja: die geteilte Versiegelung, mit der Anzahl der Sprüche |
| Zeit | läuft nicht ins Ergebnis ein | ab dem Aufdecken; sie ist die Wertung |
| Gate | **jeder** Pin im Toleranzkreis seines Clips | dasselbe |
| Award | `ALL_QUALIFYING`: jeder Treffer 1 Punkt | `CLOSEST_ONLY`: der schnellste Treffer nimmt alles |

Wenige Pings lohnen sich in Phase zwei von selbst: jeder Ping samt Welle kostet Zeit.

Im Vertrag: `requiresReveal = scoresOnDuration = timed` (Phase zwei). **`deviation` ist der euklidische
Abstand vom Pin zur Mitte der Zielzelle, in Zellen; bei zwei Clips der Mittelwert der beiden.** Welcher
Pin zu welchem Clip gehört, entscheidet die kleinste Summe der Abstände, wie im Spike. Das Gate ist
ein Kreis mit Radius 1,5 um die Mitte der Zielzelle (Durchmesser 3; Clemens, 2026-10-31, statt des
3 × 3-Blocks): Ein Pin trifft, wenn sein Abstand höchstens 1,5 ist. Bei zwei Clips trifft
nur, wessen **beide** Pins sitzen (Clemens, 2026-10-26); sonst wäre der zweite Spruch in Phase eins nur
Störung. Ein Tipp pro Spieler und Runde.

## Der Klang

**Jeder Clip** ist ein Asset der Runde (siehe *Der Clip*). Die **Störgeräusche spielt der Browser**:
ein rosa Grundrauschen, das die ganze Runde läuft (−24 dB gegen den Clip), und pro Störquelle eine
Antwort von 1,3 s (0 dB; Bach und Kuh 1,5 s, siehe unten). Alle Teile werden auf dieselbe Lautheit
(RMS) gebracht, auch die Clips; die dB-Werte sind also Signal-Rausch-Abstände.

**Die Störquellen sind Geräusche vom Land** (Clemens, 2026-10-26: „Vögel, Bäche, Kühe etc ist viel
besser geeignet“):

- **Wind, Regen, Vögel** synthetisiert wie im Spike (`noise.ts`).
- **Bach und Kuh** als kurze Aufnahmen (meine Festlegung): eine synthetische Kuh überzeugt nicht. Sie
  liegen im Frontend unter `games/echolocate/sounds/`, als MP3, weil jeder Browser es dekodiert. Sie
  sind gemeinfrei (CC0) oder unter CC BY mit sichtbarer Nennung; Quelle und Lizenz stehen in einer
  README daneben. Es sind keine Community-Inhalte und nichts Geheimes, sie gehören also ins Repo.
  Ihre Antwort dauert 1,5 s statt 1,3 s (Clemens' Wahl der Aufnahmen, geschnitten 2026-10-29); die
  synthetisierten Arten bleiben bei 1,3 s.
- **Keine Stimmen.** Der Spike hatte eine Quelle aus rückwärts gespielten Sprüchen; die hat man nicht
  verstanden (Clemens), sie fällt weg.

- **Mono, kein Stereo.** Links und rechts würden die Richtung verraten.
- **Ein Graph** (`audioGraph()` aus `ui/audio.ts`), wie `frontend-state.md` es für kurze Clips verlangt.
- **Ton freischalten:** Es gibt keine eigene Abdeckung mehr (2026-11-19). Der erste kurze Klick aufs
  Feld setzt auf iOS `navigator.audioSession.type = 'playback'` (sonst schweigt Web Audio am
  Stummschalter), startet den Graphen und pingt zugleich. Er löst beim Loslassen aus: erst das ist für
  iOS eine Geste, die Ton starten darf. Jeder weitere Klick holt einen angehaltenen Graphen zurück.
- **Welle und Ton treffen sich:** Die Welle startet um den Vorlauf des Graphen plus die Ausgabelatenz
  des Geräts später (`START_LOOKAHEAD_SECONDS + outputLatency + baseLatency`), damit sie dort ist, wo es
  klingt. Bei Bluetooth bleibt ein Rest; das ist hingenommen.

## Der Zug

```kotlin
data class EchoLocateParams(
    val clipIds: List<UUID>,        // ein oder zwei, verschieden
    val grid: Int,                  // 20
    val reach: Double,              // Radius der Welle in Zellen: 12.0
    val speed: Double,              // Zellen pro Sekunde: 3.0
    val pings: Int,                 // 999, Obergrenze (bis 2026-11-19: 3)
    val bedDb: Double,              // −24.0
    val noiseDb: Double,            // 0.0
    val targets: List<Cell>,        // Zielzelle je Clip, gleiche Reihenfolge — das Rundengeheimnis
    val noises: List<NoiseSource>,  // Zelle und Art — ebenfalls geheim
    /** Kreis um die Mitte der Zielzelle (1.5), in beiden Phasen; bis 2026-11-19 `null` in Phase zwei. */
    val toleranceRadius: Double?,
    /** Phase zwei: versiegelter Start, Zeit als Wertung. */
    val timed: Boolean = false,
)

data class EchoLocateScene(val grid: Int, val clips: Int)  // für die Versiegelung, aus dem Scene-Strom

data class Cell(val col: Int, val row: Int)
data class NoiseSource(val cell: Cell, val kind: NoiseKind)  // BIRDS, BROOK, COW, WIND, RAIN
```

**Flexibel ohne Regler**, wie bei `paint-ratio`: alle Zahlen werden beim Ziehen eingefroren, und alles danach
liest nur dort. Andere Werte sind später eine Änderung der Konstanten; alte Runden behalten ihre.

**Die Ströme:**

- **Anzahl und `clipIds` aus `random.scene`:** die Clips erklingen beim ersten Ping und ihre Assets
  liegen schon vor dem Aufdecken bereit, beides ist also vor dem Tipp öffentlich. Zwei Clips mit der
  Wahrscheinlichkeit `context.difficulty`, sonst einer (siehe *Schwierigkeit*); einer auch, wenn nur
  ein Clip spielbar ist. Gewählt wird gleichverteilt und ohne Wiederholung aus
  `playableIds(communityId)` (die eigenen, sonst die globalen), ohne die dieser Edition
  (`context.previousParams`); reichen die übrigen nicht, wird aus allen aufgefüllt — die Regel von
  `deduster` und `place-patch`.
- `targets` und `noises` aus `random.solution`. Zielzellen zuerst, untereinander mindestens 5 Zellen
  auseinander, dann die Störquellen, jede mit Mindestabstand 2 zu allen vorigen; nach 200 Versuchen
  nimmt eine Quelle die letzte gezogene Zelle (wie im Spike, bei 8 Quellen auf 400 Zellen praktisch
  nie).
- `toleranceRadius` = 1,5 in beiden Phasen, `timed` = Phase zwei.

**Verfügbar** ist das Spiel, wenn `playableIds(communityId)` nicht leer ist.

### Der erste Export des Audio-Pools

Wie beim Bild-Pool bringt das erste Spiel die Schnittstelle mit:

```kotlin
interface AudioPoolQuery {
    /** Die Clip-IDs eines Pools in stabiler Reihenfolge. `null` meint den globalen Pool. */
    fun candidateIds(communityId: UUID?): List<UUID>

    /** Das gespeicherte WAV, oder `null`, wenn der Clip gelöscht ist. */
    fun wav(id: UUID): ByteArray?
}

/** Die eigenen Clips der Gemeinschaft; die globalen nur, wenn sie keine hat. */
fun AudioPoolQuery.playableIds(communityId: UUID): List<UUID> =
    candidateIds(communityId).ifEmpty { candidateIds(null) }
```

Ohne ein Wort Spielwissen. Den Schnitt macht `echolocate`, nicht der Pool.

## Der Clip

`produceAssets` holt jedes WAV über `AudioPoolQuery.wav`, bereitet es auf und legt **ein Asset pro
Clip** ab:

| Asset | Sichtbarkeit | Medientyp | warum |
|---|---|---|---|
| `clip-0`, `clip-1` | `FromStage(0)` | `audio/wav` | aus dem Scene-Strom; bei einem Spiel ohne Aufdecken öffnet das automatische Öffnen der Karte den Schlüssel |

Die Nummer ist die Stelle in `clipIds`. Die Größe eines Assets nennt nur seinen Clip, wie beim
Brett von `place-patch`; der Clip ist ohnehin öffentlich.

**Aufbereitung** (`echolocate`, reines JVM, `javax.sound.sampled` wie `SnippetCutter`):

1. Dekodieren, auf Mono mitteln.
2. **Der erste Laut** — die Regel aus dem Spike, Stand `d41a6488`, wörtlich:
   - Fenster von 5 ms, Lautheit je Fenster in dB (RMS);
   - Rauschboden = das 10. Perzentil aller Fenster;
   - Einsatz = das erste Fenster, das mehr als 6 dB über dem Boden liegt **und** die beiden folgenden
     ebenfalls (15 ms gehalten);
   - geschnitten wird **15 ms vor** dem Einsatz, damit der Anlaut des ersten Lauts bleibt.

   Warum nicht „5 % der Spitze“: bei einer leisen, verrauschten Aufnahme liegt schon das Rauschen
   darüber, und vor der Stimme blieben 130 ms Stille stehen (gemessen am Clip `alter`). Findet die Regel
   keinen Einsatz, wird nicht geschnitten — **markieren statt abweisen**: die Runde läuft trotzdem.
3. **Höchstens 3 s** ab dem Schnitt (meine Festlegung): ein langer Clip überdeckt die anderen Antworten.
   Das ist eine Entscheidung dieses Spiels, nicht des Pools.
4. 20 ms Ein- und Ausblenden gegen Knacken. Ausgabe als WAV, 16 Bit, Mono, Abtastrate wie im Pool.

**Feste Zahlen statt Augenmaß:** ein Test mit selbstgebauten Signalen (Stille + Ton, Rauschen + Ton,
Stereo) prüft den Einsatz auf 5 ms genau.

**Ein Clip ist verschwunden** (zwischen Ziehen und Materialisieren gelöscht): `produceAssets` loggt
eine Warnung und lässt sein Asset weg, wie `place-patch`. An seiner Stelle schweigt die Runde; die übrigen
Quellen klingen. Dass das passiert, ist unwahrscheinlich, und es kostet keine weitere Maschinerie.

## Schwierigkeit: neu im Rahmenwerk

Kein Spiel kennt bisher eine Schwierigkeit. `echo-locate` braucht eine (Clemens, 2026-10-26): Zwei Sprüche
sind schwerer als einer, und wer das Spiel kennenlernt, soll mit einem anfangen. Je weiter die Edition,
desto wahrscheinlicher zwei. Andere Spiele sollen später eigene Regeln beitragen.

**Aufteilung wie bei „Das Spiel urteilt, der Rahmen vergibt“:** Der Rahmen sagt, *wie schwer* eine
Runde sein soll, das Spiel, was das für es heißt. Die Spiele kennen nur die Zahl, nicht, woraus sie
entsteht. Fließt später anderes ein, etwa eine Einstellung der Community, ändert sich der Rahmen und
kein Spiel.

```kotlin
data class RoundContext(
    // … wie bisher
    /** Wie schwer die Runde sein soll: 0.0 (leichteste) bis 1.0. Was das heißt, sagt das Spiel. */
    val difficulty: Double = 0.0,
)
```

**Die Regel:**

- **Der erste Auftritt eines Spiels in einer Edition hat 0**, egal wie spät er kommt. Wer ein Spiel zum
  ersten Mal sieht, lernt es kennen (Clemens: „Die erste Peilung einer Edition hat immer eine
  Quelle“). Bei neun Spielen und zufälliger Wahl kommt ein Spiel etwa jede neunte Runde, der erste
  Auftritt kann also weit hinten liegen. Das gilt für jedes Spiel, also steht die Regel im Rahmen und
  nicht in `echo-locate` (Clemens, 2026-10-26: „1. Ausgabe des Spiels immer Schwierigkeit 0 – im Rahmen“).
- **Danach der Fortschritt der Edition**, linear von 0 in ihrer ersten Spielrunde bis 1 in
  `gamesUntilRound`.

```
difficulty = 0                                          wenn previousParams leer
           = (erste − n) / (erste − gamesUntilRound),   auf [0, 1] begrenzt, sonst
erste      = älteste Runde dieser Edition mit Spiel (der letzte Eintrag von history)

Spiele von T-30 bis T-0: `echo-locate` erstmals in T-12 → 0; wieder in T-6 → (30 − 6) / 30 = 0,8
```

- **Die älteste gespielte Runde, nicht `gamesFromRound`:** Das Fenster darf nach oben offen sein
  (`null`), und eine Edition, die mitten im Fenster angelegt wird, beginnt mit ihrer ersten echten
  Spielrunde. Eine Regel für beide Fälle (meine Festlegung).
- **Wo:** eine reine Funktion `difficultyOf(…)` in `game`, aufgerufen in `RoundMaterialiser` nach der
  Wahl des Spiels, im selben `context.copy(…)` wie `previousParams` — sie braucht die früheren Runden
  dieses Typs. `isAvailable` und die Spielwahl sehen deshalb 0.
- **Der Default 0.0** ist die sichere Richtung: ein Aufrufer, der nichts sagt, bekommt die leichteste
  Runde. Er spart außerdem jede Testzeile, die einen `RoundContext` baut.
- **Nicht gespeichert, nicht angezeigt.** Eingefroren wird die Wirkung in den Params, bei `echo-locate` die
  Zahl der Clips. Ein später verschobenes Fenster ändert nur kommende Runden. Die Spieler sehen „2
  Sprüche“, keine Schwierigkeit.
- **Labor:** kein Regler (Clemens, 2026-10-26). Die Schwierigkeit folgt aus dem Seed,
  `seed.mod(11) / 10.0`, also 0,0 bis 1,0 in Zehnteln. Ein neuer Seed würfelt sie mit. Seed und Phase
  bleiben der Schlüssel der Laborrunde. Bewusst nicht aus `GameRandom`: ein Zug aus einem der drei
  Ströme würde alles verschieben, was das Spiel danach zieht.
- **Anzeige im Labor** (Clemens, 2026-10-26): unter dem Seed im Nav-Menü eine Zeile „Schwierigkeit
  0,7“. Der Wert kommt vom Server, auf demselben Weg wie `awardRule`: Feld `difficulty` in
  `LabRoundResponse` (Kotlin und `types.ts`), von der Laborseite als Prop an `LabControls`. Er gehört
  wie die Regelzeile zur geladenen Runde, nicht zur URL, und wird nicht im Browser aus dem Seed
  nachgerechnet.

**`echo-locate`:** zwei Clips mit der Wahrscheinlichkeit `difficulty`, sonst einer. Am Anfang der Edition
also fast sicher einer, am Ende fast sicher zwei. Die Abbildung ist eine Funktion im Spiel; sie
nachzustellen ist eine Änderung dort.

## Pings: die Leiter wird ein Schritt

`song-snippet` hat eine **Stufen-Leiter**: `stage` am `RoundPlay`, „mehr hören“ über `POST
/current/skip` mit `fromStage` als Schutz gegen doppelte Klicks. Genau das braucht ein Ping auch —
einen Zähler pro Spieler, einen geschützten Schritt, Zustand nach dem Neuladen, ein Labor, das ihn
nachspielt. Nur `song-snippet` benutzt die Leiter heute; die Änderung lässt sich an einem Spiel prüfen.

**Was heute fest an „mehr als eine Stufe“ hängt** und für `echo-locate` nicht gilt:

1. In Phase eins kostet ein falscher Tipp unterhalb der letzten Stufe eine Stufe, statt gewertet zu
   werden (`guessActionFor`). Hier würde ein falscher Pin einen neuen Ping kaufen.
2. Die Abweichung ist die Stufe (`PlayService.guess`: `stages > 1 -> play.stage`, ebenso `LabService`).
   Hier ist sie der Abstand.
3. Eine Stufe öffnet vorab berechnete, versiegelte Assets. Das bleibt, wie es ist: `echo-locate` hat nur
   `FromStage(0)`.

Und was fehlt: der Schritt trägt keine Daten und gibt keine Antwort.

**Die Änderung am Vertrag:**

```kotlin
/**
 * Die erreichte Stufe ist die Wertung: ein falscher Tipp in Phase eins kostet eine Stufe, und die
 * Abweichung ist die Stufe (`song-snippet`). `false`: Stufen zählen nur Schritte; der Tipp wird gewertet
 * wie in einem einstufigen Spiel.
 */
fun stagesScore(params: P): Boolean = stages(params) > 1

/**
 * Ein Schritt von [stage] auf `stage + 1`, mit der Eingabe des Spielers. Rein: dieselben Argumente
 * ergeben dieselbe Antwort, deshalb wird sie nicht gespeichert, sondern bei jeder Antwort neu
 * berechnet. `null` heißt: dieser Schritt hat keine Antwort (`song-snippet`). Eine ungültige Eingabe
 * ist `InvalidStepException` → 400.
 */
fun step(params: P, stage: Int, input: JsonNode?): GameStepAnswer? {
    if (input != null) throw InvalidStepException("this game takes no step input")
    return null
}
```

- `guessActionFor` bekommt `stagesScore` statt sich auf `stages > 1` zu verlassen; ebenso die
  Abweichungs-Zeile in `PlayService.guess` und `LabService`. Für `song-snippet` ändert sich nichts.
- **Speicher:** `game.round_plays.steps JSONB NOT NULL DEFAULT '[]'`, die Eingaben in Reihenfolge.
  Der Zähler `stage` bleibt die Wahrheit über die Anzahl. Der bestehende geschützte UPDATE
  (`WHERE stage = :expected`) erhöht `stage` und hängt im selben Statement die Eingabe an — beides oder
  nichts.
- **Anfrage:** `SkipRequest` bekommt `input: JsonNode? = null`. Pfad und Schutz bleiben.
- **Antwort:**
  - `MyPlayDto.steps: List<StepDto>` mit `input` und `answer`, die Antwort per `step(params, i, input)`
    neu berechnet.
  - `OtherPlayDto.steps: List<JsonNode>` nur die Eingaben — gelistet wird ein anderer ohnehin erst,
    wenn er fertig ist; die Auflösung braucht seine Ping-Stellen, nicht seine Antworten.
- **Kein Schritt nach dem Tipp** und keiner über die letzte Stufe hinaus — beides gibt es schon als
  Ausnahme (`AlreadyGuessedException`, `StageMovedOnException`); der Umsetzer prüft, dass der UPDATE den
  Tipp mit abdeckt.
- **Labor:** `LabRoundStore` hält die Eingaben pro Spieler, `LabService.skip` spiegelt
  `PlayService.skip` samt Antwort.

Für `echo-locate`: `stages(params) = pings + 1` (Stufe = verbrauchte Pings), `stagesScore = false`.

## Die Ping-Antwort

Eingabe: `{ "x": 7.31, "y": 12.08 }`, Zellkoordinaten als Kommazahl in `[0, grid]`. Alles andere →
`InvalidStepException`.

```kotlin
data class EchoLocateEcho(val hits: List<EchoHit>) : GameStepAnswer
data class EchoHit(
    val sound: Sound,   // CLIP, BIRDS, BROOK, COW, WIND, RAIN
    val clip: Int?,     // bei CLIP die Stelle in clipIds, also das Asset clip-<n>; sonst null
    val delayMs: Int,
)
```

`step` misst von der Ping-Stelle zu jeder Zellmitte, nimmt jede Quelle mit Abstand ≤ `reach` und gibt
`delayMs = round(Abstand / speed × 1000)` zurück, aufsteigend sortiert. Keine Positionen. Ein Ping, der
nichts erreicht, antwortet mit einer leeren Liste.

## Rundengeheimnis: die Ausgänge

Jeder Ausgang ist durch einen Feldmengen-Test gepinnt:

| Ausgang | wann | Felder |
|---|---|---|
| Payload `EchoLocatePayload` | sofort | `grid, reach, speed, pings, clips, bedDb, noiseDb, toleranceRadius` |
| Schritt-Antwort `EchoLocateEcho` | pro Ping, nur dem Spieler | `hits[].sound, hits[].clip, hits[].delayMs` |
| Scene `EchoLocateScene` | versiegelt, vor dem Aufdecken | `grid, clips` |
| Lösung `EchoLocateSolution` | nach dem eigenen Tipp | `targets, noises, toleranceRadius` |
| Outcome `EchoLocateOutcome` | nach dem eigenen Tipp, für alle | `distance, withinTolerance, pinOf` |

`clips` ist die Anzahl. `distance` ist der Mittelwert, `pinOf[i]` der Pin, der Ziel `i` zugeordnet
wurde. `withinTolerance` ist `null` nur in Runden von vor 2026-11-19 (Phase zwei ohne Gate). Die Lösung wird nach dem Tipp ohnehin gezeigt, also
darf das Outcome Abstand und Zuordnung tragen. So zeichnet die Auflösung die Zuordnung des Servers,
statt sie in TypeScript nachzurechnen.

## Der Tipp

```json
{ "pins": [{ "x": 9.62, "y": 4.10 }, { "x": 15.2, "y": 13.9 }], "rings": [[5.81, 9.40], [], [7.24]] }
```

- `pins`: genau `clips` Einträge, jeder mit `x`, `y` in `[0, grid]`. Die Reihenfolge sagt nichts.
- `rings`: die selbst gesetzten Ringe pro Ping, als Radien in Zellen; die Stelle in der äußeren Liste
  ist die Nummer des Pings, eine leere Liste heißt: zu diesem Ping kein Ring. Höchstens `pings` Einträge
  mit je höchstens `clips` Radien in `[0, 2 × grid]` (ein Tipp während des Nachklangs darf über `reach`
  hinausgehen). Ohne Pings eine leere Liste.

Alles andere ist `InvalidGuessException` → 400, vor jedem Schreiben.

**Warum die Ringe im Tipp reisen** (Clemens, 2026-10-25: „Die Schätzung pro Ping wäre auch
interessant“): Sie entstehen nur im Browser, sind bei der Abgabe vollständig und werden nicht gewertet.
Der Tipp ist genau das, was das Framework anderen veröffentlicht, sobald sie selbst getippt haben, und
was die Historie behält — also genau dann und dort, wo die Auflösung die Ringe braucht. In die Leiter
passen sie nicht: ein Ring entsteht erst nach der Antwort eines Schritts und ist selbst kein Schritt.

`judge` prüft nicht, ob es zu einem Ring einen Ping gab; es kennt die Stufe nicht, und ein Ring ohne
Ping verrät und gewinnt nichts. Die Auflösung zeichnet einen Ring nur, wo es Ping und Radius gibt.

`judge`:

- **Zuordnung:** die Permutation der Pins auf die Ziele mit der kleinsten Summe der Abstände
  `hypot(x − (col + 0.5), y − (row + 0.5))`; bei zwei Clips gibt es zwei Kandidaten. Sie ergibt `pinOf`.
- `deviation` = Mittelwert der zugeordneten Abstände; in Phase zwei ersetzt der Rahmen ihn durch die
  Zeit seit dem Aufdecken (`scoresOnDuration`);
- `qualifies = toleranceRadius == null ||` jeder Pin liegt im Kreis seines Ziels: sein Abstand
  zur Zellmitte ist `≤ toleranceRadius`;
- `guess` neu aufgebaut aus genau `pins` und `rings`.

**Warum zwei Clips mindestens 5 Zellen auseinander liegen** (meine Festlegung): Kreise mit Radius 1,5
überlappen bei 5 Zellen Abstand nie, und ein Pin in seinem Kreis liegt mindestens 3,5 vom anderen
Clip. Wer in beiden je einen Pin hat, bekommt genau diese Zuordnung (über Kreuz wären es mindestens
2 × 3,5 = 7 gegen höchstens 3). Gate und Zuordnung können sich so nicht widersprechen.
Nebenbei klingen zwei Sprüche seltener gleichzeitig.

## Integrität — die Decke, benannt

**Der Server kennt die Positionen, der Browser nur Verzögerungen.** Im Spike lagen die Positionen im
Browser; ein Blick in die Entwickler-Werkzeuge löste die Runde.

**Die Decke:** Die Antworten sind lesbar, mit Klangart. Wer drei Pings macht und die Verzögerungen in
Abstände umrechnet, kennt die Zielzelle exakt. Das ist hingenommen (Clemens: kein Showstopper, wie bei
mehreren Spielen).

**Ausbaustufe C, benannt und nicht gebaut:** Der Server mischt die Antwort auf jeden Ping zu einer
fertigen Tonspur — Clip und Störantworten an ihren Stellen — und schickt nur sie. Keine Zahlen mehr,
nur Samples: der Grundsatz der Anti-Cheat-Spec, das Lösungstragende von *parsebar* nach *perzeptuell*
zu verschieben. Die Decke wäre dann Signalanalyse. Was C kostet:

- **feste Länge** jeder Tonspur (`reach / speed` plus die längste Antwort), sonst verrät die Dateigröße
  die fernste Quelle;
- Störgeräusche auf dem Server erzeugen oder als Dateien mitbringen;
- rund 200 KB und etwas mehr Vorlauf pro Ping (der getestete Vorlauf lag schon im Bereich).

**B ist ein Teil von C:** Schritt-Endpunkt, Speicher der Eingaben und Neuberechnung bleiben; nur die
Art der Antwort wechselt.

## Frontend

```
games/echolocate/
  EchoLocateGame.vue        Ablauf: Feld → Auflösung (keine Hülle)
  EchoLocateBriefing.vue    InfoBox („echo-locate“) + AwardBox, mit EchoLocateRules.vue
  EchoLocateBoard.vue       Feld, Anzahl, Zustandszeile, HoldButton „Abgeben“
  SonarField.vue            Canvas: Boden, Punkt-Raster, Wellen, Ringe, Pins, Funken, Lade-Puls
  sonar.ts                  Wellenradius zur Zeit, Ringradius aus dem Tipp-Zeitpunkt — rein
  noise.ts                  Grundrauschen, Wind, Regen, Vögel — rein, aus dem Spike
  sounds/                   Bach, Kuh als MP3, dazu README mit Quelle und Lizenz
  engine.ts                 Graph: Grundrauschen-Schleife, eine Antwort pro Treffer, Vorlauf
  draft.ts                  Ringe und Pin auf dem Gerät
  EchoLocateReveal.vue      Karte, Rangliste
  EchoLocateScoreboard.vue  + scoreboard.ts
  types.ts                  Payload, Antwort, Lösung, Outcome, Tipp — defensiv eingeengt
```

Dazu `'echo-locate': EchoLocateGame` in `games/registry.ts` und `{ id: 'echo-locate', title:
'Peilung' }` in `labGameList`. Die Clips kommen über die `assets`-Prop und `useSealedAsset`, wie bei
den Bildspielen.

**Die Leiter im Frontend:** Das Spiel emittiert `skip` mit Stufe **und** Eingabe
(`skip: [stage: number, input?: unknown]`); `useRound.skip`, `skipStage` und `skipLabStage` reichen die
Eingabe durch. `GameProps` bekommt `steps` (die eigenen Schritte mit Antwort) für das Feld und die
Schritte der anderen über `entries` für die Auflösung.

### Das Feld

**Das UI ist das des Spikes** (Clemens: „vom UI/UX reicht mir der Spike“), Stand `20db6a38`, mit
dessen Standardwerten. Was ein Klick tut, entscheiden Ablauf und Länge des Klicks — kein Umschalter
(ein „Ping | Pin“-Umschalter war kurz da und „zu kompliziert/nervig“, Clemens, 2026-11-19).

- Abstrakte, dunkle Fläche, Punkt-Raster an den Zellmitten, kaum sichtbar. Funken nur, wo ein Ping
  losgeht — nicht beim Markieren, nicht beim Pin (Clemens, 2026-11-19); ohne Information über den Ton.
- **Keine eigene Abdeckung:** Das Feld ist sofort offen, der erste Klick ist der erste Ping. Bis dahin
  steht blass „1 Spruch“ / „2 Sprüche“ mitten auf dem Feld (meine Festlegung). In Phase zwei liegt
  davor die geteilte Versiegelung (`RevealCover`) über einem leeren Feld; ihr Hinweis nennt die Anzahl
  aus der Scene, groß und fett im Slot `note` des `RevealCover` (Clemens: schon beim Einzählen
  sichtbar). Nach dem Aufheben läuft das Spiel sofort.

**Der Ablauf:**

```
┌──────── Feld ────────┐
│      2 Sprüche       │   bis zum ersten Ping
└──────────────────────┘
 1. Klick: Ping, 2. Klick: Markieren
 Lang drücken: Pin setzen oder entfernen
       ( Abgeben ) (🧹)

Klick ──▶ Ping ──Welle + Nachklang──▶ Klick ──▶ Ping …
           │  Klicks in der Welle: markieren (bis zu clips)
           └  danach: der nächste Klick ist der nächste Ping
langer Klick, jederzeit: Pin setzen / abheben
```

**Kurz oder lang** (meine Festlegung): ab 500 ms gehalten ist ein Klick lang und meldet sich sofort;
sein Loslassen sagt nichts. Ein kurzer meldet sich beim Loslassen, mit Ort und `timeStamp` vom
Aufsetzen — der Ring bleibt so reaktionsgenau, und erst das Loslassen darf auf iOS den Ton starten.
Kontextmenü und iOS-Callout sind auf dem Feld aus.

1. **Ping:** kurzer Klick → `skip` mit `{x, y}` → bis zur Antwort pulsiert ein Ring an der Stelle
   („Sonar lädt …“), weitere kurze Klicks werden ignoriert → mit der Antwort startet die Welle, die
   Treffer werden im Graphen geplant. Der Ping zählt beim Klick als verbraucht. An der Obergrenze tut
   ein kurzer Klick nichts mehr.
2. **Markieren:** Ein kurzer Klick, solange Welle und Nachklang laufen, setzt einen Ring um den Ping
   mit `(Aufsetzen − Wellenstart) / 1000 × speed`, bis zu `clips` pro Welle, alle gleich gezeichnet;
   weitere in dieser Welle werden ignoriert. Wer nicht markiert, verliert nichts.
3. **Pin:** Ein langer Klick setzt einen Pin, solange welche fehlen; auf einem Pin (näher als 1,2
   Zellen) hebt er ihn ab. Mit allen Pins setzt ein langer Klick daneben nichts; die kleine Zeile sagt
   dann 3 s lang „Du musst zuerst einen anderen Pin entfernen, um einen neuen zu setzen.“ (Clemens,
   2026-11-19). Die Pins stehen in der Farbe des eigenen Avatars (Clemens, 2026-10-31).

**„Markierungen löschen“** (Clemens, 2026-11-19): ein runder Icon-Knopf ohne Text, Besen
(`lucide/brush-cleaning`), rechts neben „Abgeben“ auf derselben Mittellinie; „Abgeben“ bleibt mittig —
gebaut wie der Skip von `song-snippet` neben Play. `aria-label` nennt ihn. Er löscht nur die Ringe; Pins und Pings
bleiben. Geht jederzeit, auch in einer
Welle; ein geleerter Ping trägt danach eine leere Ringliste, der Tipp behält seine Form. Ohne Ringe
ausgegraut.

**Darunter** die Zeile, die sagt, was ein kurzer Klick gerade tut (der erste Teil von Clemens,
2026-10-31): „1. Klick: Ping, 2. Klick: Markieren“, während einer Welle „Markieren“, beim Laden „Sonar
lädt …“; darunter klein „Lang drücken: Pin setzen oder entfernen“. **Darunter** der `HoldButton`
„Abgeben“, aktiv, sobald genau `clips` Pins stehen.
- **Abgeben:** Halten schickt `{pins, rings}` — die Pins und die Radien der eigenen Ringe, je Ping.
- **Neuladen:** Die Pings kommen vom Server (`steps`), ihre Mitten stehen wieder da; Ringe und Pin aus
  dem Entwurf. Wellen werden nicht wiederholt. Ein Ping, dessen Antwort nie ankam, ist auf dem Server
  trotzdem verbraucht, wenn der Server ihn gezählt hat — das Neuladen zeigt ihn dann mit seiner Antwort,
  aber ohne Welle.

**Entwurf** wie `paint-ratio` (`games/drafts.ts`): Ringe und Pin je Spieler, Runde und Phase auf dem Gerät.
Pins im Entwurf gelten auch, wenn danach weiter gepingt wurde.
Den Schlüssel nimmt der Umsetzer aus dem, was die Runde benennt (in der echten Runde `?round=`, im
Labor Seed und Phase), wie dort beschrieben.

### Auflösung und Historie

1. **Kopf:** in Phase eins über „Abstand“ die Angabe „Toleranz“ mit „≤ 1,5“ (Clemens, 2026-11-19: ein Abstand ist nie negativ, „±“ war falsch), wie „Lösung“ bei `guess-hue` (Clemens, 2026-10-31).
2. **Die Karte:** dasselbe Feld, darauf die Clips (grün), in Phase eins ihre Toleranzkreise
   hervorgehoben, die Störquellen (V, B, K, W, R) und alle Pins, jeder in der Farbe seines Spielers
   (Clemens, 2026-10-31). **Wer einen Namen antippt, sieht dessen Pings** (Mitten), **dessen Ringe und
   Pins** hervorgehoben (die Pins größer, weiß umrandet), dazu je eine Linie vom Pin zu seinem Clip
   (`pinOf`), wie die Ebenen bei `paint-ratio`; ein zweites Antippen nimmt sie wieder weg. Die Ping-Stellen
   kommen aus `steps`, die Radien aus dem Tipp. Unter der Karte eine kleine Legende: „V Vögel · B Bach ·
   K Kuh · W Wind · R Regen“, „Spruch“ und in Phase eins „Toleranzkreis“ (Clemens, 2026-10-31).
3. **Die Rangliste:** **Name · Abstand · Pings · Pkt**, Abstand in Zellen mit einer Nachkommastelle,
   aufsteigend, bei zwei Clips der Mittelwert („Ø 2,3“); Aufgegebene zuletzt, `userId` als Tiebreak.
   „Pings“ ist die Zahl aller Pings, in beiden Phasen, ohne Erklärung (Clemens, 2026-11-19: wer wenig
   braucht, wird als Experte wahrgenommen). Als pure `scoreboard.ts`.

   **Spalten:** Name · Pings · Abstand · (Zeit) · Pkt — was entscheidet, steht rechts bei den Punkten
   (Clemens, 2026-11-19); die Zeit setzt der Rahmen wie in jeder Rangliste direkt vor „Pkt“. Pings
   3rem, Abstand 3,5rem.

   **Phase zwei** läuft auf Zeit: Die Rangliste sortiert wie `turn-pipes` (`rankByClock`): Punkte, ein
   Treffer vor einem Fehlgriff, die schnellere Zeit. Die
   Beschriftung sagt „Treffer nach Zeit sortiert“. Die `AwardBox` sagt: „Dein Pin im Toleranzkreis —
   und von allen, die das schaffen, die kürzeste Zeit.“ („Beide Pins …“).

   *Verworfen* (Clemens, 2026-11-19, „Irrweg“): Ping-Kosten in der Wertung — Abstand + Pings × 0,1,
   als Balken in der Zelle mit ausgeschriebener Formel und *-Legende. Die Formel war nicht ohne
   Erklärung zu lesen; auf Zeit belohnt Phase zwei wenige Pings von selbst.

   **Kein Ton-Schalter:** Der globale Schalter (`useGameSound`) gilt nur, wo Ton Dekoration ist; in
   `echo-locate` ist er das Spiel (`frontend-state.md`). `echo-locate` liest ihn nicht und bekommt keinen.

Die Karte zeigt **alle** Pings des angetippten Spielers, auch die vor einem „Markierungen löschen“,
aber nur die Ringe, die bei der Abgabe standen.

Eine abgeschlossene Runde sieht in der Historie genauso aus. **Takt** aus `revealChoreography.ts`,
Feinabstimmung im Labor.

**Umsetzung (2026-10-29):** Zwei Entscheidungen, die die Spec offen ließ.

- **Die Karte zeigt immer nur einen angetippten Spieler.** „Mehrere zugleich“ bräuchte eine Farbe pro
  Spieler (zweimal „1 2 3“ auf einem Feld sind nicht zu trennen), und die Spec gibt keine. Verschoben;
  dann wird aus der Auswahl eine Liste samt Farben.
- **Die Karte öffnet auf dem eigenen Spiel.** Wer gespielt hat, sieht sein Feld, wie er es verlassen
  hat; die Karte blendet unter seinen Pings ein. Ohne eigenes Spiel (nicht mitgespielt, aufgegeben)
  bleibt sie ohne Auswahl, bis ein Name angetippt wird.

### Erklärung

`InfoBox` mit Storage-Key `echo-locate`. Alle Texte stehen in der Zahl der Sprüche dieser Runde
(Clemens, 2026-10-31); hier Einzahl, in Klammern die Mehrzahl. Kurztext: „Irgendwo im Nebel steckt
ein Spruch. Peil ihn an.“ („… stecken zwei Sprüche. Peil sie an.“)

- Ein Ping schickt eine Welle los. Was sie erreicht (Spruch oder Ablenkung), erklingt in dem Moment, in dem sie dort ankommt.
- Eine Welle reicht nicht übers ganze Feld: Was zu weit weg liegt, hörst du bei diesem Ping nicht.
- Hörst du den Spruch, klick aufs Feld: dort bleibt ein Ring stehen. Dieser Ring ist eine reine
  Markierung für dich – er fließt nicht in die Bewertung ein. („Hörst du einen Spruch, … stehen,
  bis zu zwei pro Welle. Diese Ringe sind … – sie fließen nicht …“)
- Ein Pin ist deine Schätzung: Drück lang auf die Stelle, wo du den Spruch vermutest. Noch mal lang
  drücken nimmt ihn weg. („Drück lang auf jede Stelle, wo du einen Spruch vermutest. …“)
- „Markierungen löschen“ räumt die Ringe ab. Zum Abgeben „Abgeben“ gedrückt halten.
  (Bis 2026-11-19: „Drei Pings, …“.)

„Klick“, nicht „Tipp“: ein Tipp ist bei uns die Abgabe einer Runde (Clemens, 2026-11-19).

Was die Runde zahlt und welche Toleranz gilt, sagt die `AwardBox`: „Dein Pin muss im Toleranzkreis
um den Spruch liegen.“ („Beide Pins müssen im Toleranzkreis um ihren Spruch liegen.“), „Der kleinste
Abstand zum Spruch.“ („Der kleinste mittlere Abstand zu beiden Sprüchen.“). Deutscher Text im UI mit
`„…“`.

## Labor

`echo-locate` / „Peilung“ in `labGameList` und `registry`. Der Phasenschalter zeigt beide Gesichter,
der Seed über die Schwierigkeit (siehe dort) auch einen oder zwei Clips. Die Clips entstehen über
`produceAssets` im Arbeitsspeicher, aus dem Pool der Labor-Community. Der Seed in der URL macht Clips
und Positionen reproduzierbar. Die Pings laufen über `LabService.skip`. Hier
werden Tempo, Reichweite, Pegel und Takte nachgestimmt.

## Tests

**Kotlin**

- **Schwierigkeit:** `difficultyOf` — erster Auftritt eines Typs 0, auch spät in der Edition; danach
  linear von der ältesten Spielrunde bis `gamesUntilRound`; offenes Fenster; begrenzt auf [0, 1].
  `RoundMaterialiser` reicht sie an `draw` durch; das Labor nimmt `seed.mod(11) / 10.0`, auch bei
  negativem Seed in [0, 1].
- **Zug:** Anzahl und Clips aus dem Scene-Strom; Schwierigkeit 0 → ein Clip, 1 → zwei; nur ein
  spielbarer Clip → einer; zwei verschiedene; Clips dieser Edition ausgeschlossen, Auffüllen aus allen;
  Positionen variieren nur mit dem Solution-Seed (Bauform von `GuessHueDrawTest`); Mindestabstände 2
  und 5; Arten reihum; `toleranceRadius` aus der Phase; nicht verfügbar ohne Clips.
- **Clip:** Einsatz auf 5 ms genau bei Stille + Ton, Rauschen + Ton, Stereo; kein Einsatz → kein
  Schnitt; Deckel bei 3 s; Ausgabe Mono 16 Bit; ein gelöschter Clip fehlt unter den Assets, der andere
  bleibt.
- **Schritt:** Treffer innerhalb der Reichweite, Verzögerungen, Sortierung, `clip` nur bei Clips,
  leere Antwort; ungültige
  Eingabe → 400; ein Ping über der Obergrenze → 409; nach dem Tipp → Ablehnung.
- **Framework:** `stagesScore = false` — ein falscher Tipp in Phase eins wird gewertet, die Abweichung
  kommt aus `judge`; ein Schritt mit Eingabe erhöht die Stufe und speichert die Eingabe atomar;
  `MyPlayDto.steps` trägt die neu berechnete Antwort; `OtherPlayDto.steps` nur die Eingaben;
  `song-snippet` verhält sich unverändert (bestehende Tests grün); Labor spiegelt.
- **`judge`:** Rand des Kreises drinnen (1,5), knapp draußen (1,51), die alte Blockecke draußen;
  zwei Clips: beide drin trifft, einer drin nicht, Pins in vertauschter Reihenfolge ergeben dasselbe; Mittelwert und `pinOf`; Phase zwei
  ohne Gate; ungültige Tipps, auch falsche Zahl Pins, zu viele oder unzulässige Ringe; der gespeicherte
  `guess` enthält genau `pins` und `rings`.
- **Ausgänge:** Feldmengen-Tests für Payload, Antwort, Lösung, Outcome.
- `LabPointsParityTest` bleibt grün; `ModularityTests`: `game → echolocate`, `echolocate → audiopool`.

**Vitest**

- `sonar.ts`: Wellenradius zur Zeit, Ringradius aus dem Tipp-Zeitpunkt, kein Ring vor dem Wellenstart.
- `noise.ts`: Wind, Regen und Vögel liefern hörbare Samples ohne NaN auf der Ziel-Lautheit. (Im Spike
  blieben die Vögel stumm: ein Startindex mit Nachkomma schreibt in ein `Float32Array` ins Leere.)
- Bach und Kuh: jede Art in `NoiseKind` hat einen Klang, keine bleibt stumm.
- Feld: kurzer Klick beim Loslassen mit Zeit vom Aufsetzen, langer nach 500 ms, abgebrochener Finger
  nichts; der erste kurze Klick startet den Ton und pingt; „Sonar lädt“ ignoriert kurze Klicks; in der
  Welle höchstens `clips` Ringe, danach ist der nächste Klick ein Ping; langer Klick setzt und hebt
  Pins jederzeit, kein Pin über `clips` hinaus; „Markierungen löschen“ leert nur Ringe; an der
  Obergrenze pingt nichts mehr; die Zustandszeile folgt; Abgeben erst mit allen Pins; Neuladen zeigt die
  Pings vom Server; Halten ergibt einen Tipp mit genau den Pins und den Ringen je Ping.
- Versiegelt: `RevealCover` mit der Anzahl aus der Scene über leerem Feld, sein Start ist `reveal`.
- Rangliste: Spalte „Pings“; Phase zwei nach Zeit (`rankByClock`), Treffer vor Fehlgriff.
- `LabControls`: die Zeile „Schwierigkeit“ zeigt den Wert der geladenen Runde, keine Zeile ohne Runde.
- `draft.ts`, `scoreboard.ts`, `types.ts` wie bei `paint-ratio`.

## Bewusst verschoben

- **Ausbaustufe C** (Echo als Tonspur) — siehe *Integrität*.
- **Aufnahmen auch für Wind, Regen, Vögel** (etwa von ambiph.one) statt Synthese — Lizenz an der Quelle
  prüfen.
- **Automatische Echo-Ringe und Nebel** — im Spike gespielt, verworfen.
- **Mehr als zwei Clips** und **Ringe mit Farbe pro Spruch** — mit zweien gespielt, ohne Farben.
- **Mehrere Spieler zugleich auf der Karte** — braucht eine Farbe pro Spieler, siehe *Auflösung und Historie*.
- **Schwierigkeit in anderen Spielen** — der Rahmen liefert sie allen, nur `echo-locate` liest sie.
- **Ein Schnitt-Werkzeug im Audio-Pool** — Ausbaustufe 2 des Pools.
- **Die Zahl der Pings in Phase eins** — dort bleibt es beim Toleranzkreis.

## Folgen für andere Dokumente

- **`game-rounds.md`** bekommt den Schritt: die Leiter trägt Daten, `stagesScore` trennt „Stufen sind
  die Wertung“ von „Stufen zählen Schritte“, Antworten werden neu berechnet, nicht gespeichert. Und die
  Schwierigkeit: der Rahmen sagt, wie schwer, das Spiel, was das heißt; der erste Auftritt eines Spiels
  ist der leichteste; nicht gespeichert, nur ihre Wirkung.
- **`game-lab.md`**: im Labor folgt die Schwierigkeit aus dem Seed, nicht aus einem eigenen Regler.
- **`frontend-state.md`**: Störgeräusche aus dem Browser, und die Falle mit dem Index mit Nachkomma in
  typisierten Arrays.
