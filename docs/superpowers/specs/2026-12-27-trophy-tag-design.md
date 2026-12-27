# Tag-Schablone für den Wanderpokal

Maße und 3D-Modell des Pokals: [`assets/trophy/`](../../../assets/trophy/README.md).

## Ziel

- Jeder Mitspieler von HütteHütte kann im Profil freihand seinen Tag auf den 3D-Pokal malen.
- Gewinnt er eine Edition, entsteht daraus eine gedruckte Frässchablone für die obere Stirnfläche.
- Reines Angebot: Freihand fräsen geht immer. Wer nichts malt, wird nirgends erinnert.

## Nicht-Ziele

- Keine STL-Erzeugung in Browser oder Backend.
- Keine Platzverwaltung auf dem Ring. Tags dürfen sich Bereiche teilen, auch übereinander; wo einer
  sitzt, entscheidet sich beim Gravieren.
- Keine fremden Tags sehen, kein Tippen von Text, keine Stiftwahl, keine Farben.
- Keine Verwaltungsoberfläche. Export per SQL.

## Woran es scheitern würde

- Malen und Bewegen kommen sich auf dem Handy in die Quere.
- Ein Tag sieht in der App gut aus, lässt sich aber nicht als Schablone drucken oder fräsen.

## Ansätze

1. Flache Malfläche, 3D-Pokal nur als Vorschau. Kein Gestenkonflikt, aber zwei Ansichten.
2. **Gewählt: direkt auf dem 3D-Pokal malen.** Ein Finger malt, zwei Finger schieben und zoomen.
   Kein Umschalter. Schräg gesehen wird der Strich ungenauer, deshalb geht der Blick immer senkrecht
   von oben.
3. Nur flach, ohne 3D. Am billigsten, das Gefühl für Größe und Ort fehlt.

## Freischaltung

- Konfiguration `countdown.trophy.community-slug: huettehuette`. Slugs ändern sich nie.
- `CommunityResponse.hasTrophy: Boolean`; das Frontend kennt den Slug nicht.
- Die Endpunkte antworten für jede andere Community mit 404.
- Ohne Mitgliedschaft (Super-Admin) erscheint die Box nicht.

## Oberfläche

Eigene Box im Community-Profil, direkt unter „Bei HütteHütte“:

```
Schablone für den Pokal
Wer gewinnt, graviert seinen Tag in den Pokal. Freihand
geht immer. Keine Lust darauf? Mal deinen Tag hier auf,
dann gibt es eine Schablone zum Nachfräsen.

[ dein Tag, klein, flach ]        (nur wenn gespeichert)
[ Tag malen ]  /  [ Tag ändern ]
```

Der Knopf öffnet den Editor bildschirmfüllend. In der Seite selbst würde ein malender Finger das
Scrollen blockieren.

```
 Abbrechen                      Speichern
 ┌──────────────────────────────────────┐
 │          Pokal von oben,             │
 │   das Malfeld füllt die Breite       │
 └──────────────────────────────────────┘
 Ein Finger malt, zwei schieben und zoomen.
 Rückgängig   Leeren   Ansicht zurücksetzen
```

- Leer speichern löscht den Tag. Abbrechen mit ungespeicherten Strichen fragt nach.
- three.js lädt erst beim Öffnen des Editors, der Knopf zeigt es an. Ohne WebGL steht dort ein Satz wie in `copy-blocks`.

### Malfeld

- Oberseite des Pokals, Mitte bei (0, 0, -41,9) im Modell. Buchstaben stehen mit dem Kopf nach außen,
  auf dem Bildschirm also aufrecht.
- Seiten fluchten zur Ringachse, in der Feldmitte 35 mm auseinander, am Rand 39,7, an der Bohrung 24,9;
  oben und unten die Bögen des ebenen Rings (r 32,3 und 51,5 mm). Das Feld ist sichtbar abgesetzt.
- Der ganze Strich samt Breite bleibt darin, seine Mittellinie hält also 1,25 mm
  Abstand zu den Seiten, und 33,55 ≤ r ≤ 50,25. Punkte außerhalb fallen weg; der Server prüft
  dieselben Grenzen.
- Ein Strich ist auf dem Bildschirm immer 2,0 mm breit, wie die Inschrift: so breit wird er gefräst.
  Der Schlitz der Schablone hat 2,5 mm; damit rechnen nur Grenzen, Stege und rote Stellen.
  Größe ergibt sich aus dem, was man malt; kein Regler.
- Striche liegen als frisch gefrästes Metall auf der Fläche (Farbton „Blank“ des Modells).

### Gesten

| Eingabe | Wirkung |
|---|---|
| ein Finger / linke Maustaste im Feld | malen |
| ein Finger außerhalb des Feldes | nichts |
| zwei Finger schieben / rechte Maustaste ziehen / scrollen | Ansicht verschieben |
| zwei Finger spreizen / Strg oder ⌘ + scrollen | zoomen |

- Immer Draufsicht. Drehen und Kippen gab es zuerst; es störte beim Schieben und brachte beim Malen
  nichts.
- Der erste von zwei Fingern landet immer kurz allein. Kommt der zweite innerhalb von 250 ms, wird der
  angefangene Strich verworfen; später wird er behalten und beendet.
- Nach einer Zwei-Finger-Geste malt der liegengebliebene Finger nicht weiter, erst ein neues Aufsetzen.

### Stege

Umschließt ein Strich eine Fläche („O“, „e“), fiele sie aus der Schablone. Nach jedem Strich setzt der
Browser je Insel zwei Stege von 1,8 mm; sie erscheinen als Lücken im Strich. Inseln unter 2 mm²
bleiben ohne Steg und fallen beim Druck weg. Stege werden mitgespeichert, damit nur eine Stelle sie
berechnet.

### Enge Stellen

Wände unter 1 mm zwischen zwei Strichen brechen in der Schablone. Die App färbt sie nach jedem Strich
ein und schreibt einen Satz dazu. Sie warnt nur; Speichern geht trotzdem. Wer es so lässt, fräst die
Stelle freihand nach.

Spitze Winkel wie im „v“ laufen immer unter 1 mm aus und stören kaum; sie warnen nicht.

## Speicherung

Eigene Tabelle, damit das Mitgliederverzeichnis die Striche nicht mitlädt:

`community.trophy_tags`: `id`, `member_id` (eindeutig, FK auf `community_members`, `ON DELETE CASCADE`),
`drawing JSONB`, `created_at`, `updated_at`.

```json
{ "version": 1, "strokes": [[-1200, 300, -1180, 340]], "webs": [[-400, 0, -400, 250]] }
```

- Ganze Zahlen in 1/100 mm, Draufsicht. Ursprung ist die Feldmitte, x nach rechts, y nach außen.
- `webs`: Mittellinien der Stege, `x1, y1, x2, y2`.

`GET | PUT | DELETE /api/communities/{slug}/me/trophy-tag`, nur der eigene Tag. `GET` ohne Tag: 204.
Der Server prüft Form und Grenzen: Version 1, mindestens ein Strich, höchstens 200 Striche, 4000 Punkte
und 100 Stege, alle Koordinaten im Feld. Sonst 400.

## Vom Tag zur Schablone (außerhalb der App)

- `assets/trophy/README.md` bekommt die SQL-Abfrage, die den Tag eines Mitglieds als JSON ausgibt.
- `assets/trophy/tag.py <tag.json> <Versatz in mm> <Ausgabe>` erzeugt die STL. Der Versatz schiebt den
  Tag zur Mitte oder nach außen, passend zu dem, was schon graviert ist.
- Teil: 1,5 mm dünne Platte auf der Stirnfläche, daran ein kurzer Federring, der 15 mm tief in die
  Bohrung greift (ein Drittel bis die Hälfte der Dicke). Keine Rastnasen unten. Er klemmt und lässt
  sich auf jeden Winkel drehen.
- Das Skript prüft: wasserdicht, ein Teil, Schlitze offen. Es warnt bei Wänden unter 1 mm.

## Pokalmodell in der App

Portiert aus `assets/trophy/viewer/main.js`, nur Variante B in „Blank“, ohne Fräsklammer und Schalter.
Die Texturen dort sind 4096 px breit und werden beim Laden gerechnet; fürs Handy kleiner.
Der Viewer unter `assets/` bleibt unverändert, die Dopplung ist gewollt.

## Prüfung

- Backend: 404 für andere Communities, Nichtmitglieder und fremde Slugs; Grenzen; Löschen mit der
  Mitgliedschaft.
- Frontend, reine Funktionen: Punkt im Feld, Gestenlogik mit zweitem Finger, Inseln, Stege, enge
  Stellen.
- `tag.py` mit einem Beispiel-Tag samt „O“.
- Handprobe am Handy: malen, schieben, zoomen, Ladezeit. Offen bleibt der echte Druck.

## Dem Umsetzer überlassen

Kamera-Empfindlichkeit, Darstellung der Striche im Modell, Verfahren für Stege und enge Stellen,
Texturgrößen, Schnitt der Komponenten.
