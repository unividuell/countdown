# Beitritt ohne Bestätigung

## Ziel

- Wer den Einladungslink öffnet und angemeldet ist, spielt sofort mit.
- Admins greifen nachträglich ein: entfernen und wieder zulassen.
- Die Mitgliederliste zeigt genug, um Fremde zu erkennen.

## Nicht-Ziele

- Keine Übernahme offener Anfragen: Die App ist noch nicht veröffentlicht.
- Keine Benachrichtigung bei neuen Mitgliedern.
- Keine E-Mail und kein „zuletzt gespielt“ in der Liste.
- Link, Code und 7 Tage Laufzeit bleiben, wie sie sind.

## Woran es scheitern würde

- Entfernte kommen mit demselben oder einem neuen Link wieder rein.
- Wer selbst austritt, kann nicht zurück.

## Ansätze

Was nach dem Rauswurf gilt:

1. **Gewählt: Das Konto ist für die Community gesperrt**, Admins können es wieder zulassen.
2. Link wird ungültig: trifft alle, und der nächste Link lässt die Person wieder rein.
3. Nichts weiter: Der Rauswurf hält nur bis zum nächsten Öffnen des Links.

Wie die Sperre gespeichert wird (Vorschlag):

1. **Status `REMOVED` an der Mitgliedschaft.** Keine Migration. Spitzname, Farbe und Pokal-Tag
   überleben, falls die Person zurückkommt.
2. Eigene Sperrtabelle: saubere Trennung, aber Migration und zweite Quelle für dieselbe Frage.

Grenze: Gesperrt ist das Konto, nicht der Mensch. Ein zweites GitHub-Konto kommt rein.

## Regeln

`MemberStatus` ist künftig `ACTIVE | REMOVED`; `PENDING` entfällt.

| Ausgangslage | Aktion | Ergebnis |
|---|---|---|
| keine Mitgliedschaft | Link öffnen | `ACTIVE`, weiter in die Community |
| `ACTIVE` | Link öffnen | weiter in die Community |
| `REMOVED` | Link öffnen | 403, Hinweis auf der Beitrittsseite |
| `ACTIVE` | Admin entfernt | `REMOVED`, Adminrecht weg |
| `REMOVED` | Admin lässt wieder zu | `ACTIVE`, ohne Adminrecht |
| `ACTIVE` | selbst austreten | Zeile gelöscht, Rückkehr per Link möglich |

- Der letzte Admin kann weiterhin weder entfernt werden noch austreten (409).
- Entfernte sehen die Community wie Fremde: 404.
- Zum Admin machen und das eigene Community-Profil gehen nur mit `ACTIVE`.
- Gespielte Runden bleiben gespeichert, wie heute.

## Schnittstelle

- `POST /join/{token}` antwortet mit `name` und `slug`. Der Status entfällt: Jeder Erfolg führt in
  die Community.
- `POST /{slug}/members/{userId}/approve` wird zu `…/readmit`.
- `GET /{slug}/members` bleibt Admins vorbehalten und liefert je Mitglied: `userId`, `identity`
  (Name und Avatar wie im Spiel), `githubLogin`, `githubName`, `provider`, `status`, `isAdmin`,
  `joinedAt`.
- `pendingCount` entfällt.

## Oberfläche

Mitglieder nach Beitritt, Entfernte nach Rauswurf, jeweils neueste zuerst. Datum als ISO in UTC:

```
Mitglieder

(AMY)  Amy · Admin
       amy-gh · Amy Muster
       seit 2027-01-02
       [Admin entz.] [Entfernen]
------------------------------------
(BOB)  Bob
       bob42
       seit 2026-12-14
       [Zu Admin] [Entfernen]

Entfernt                 (nur wenn es welche gibt)

(EVE)  Eve
       eve-x
       [Wieder zulassen]
```

- Der GitHub-Login verlinkt auf das Profil, bei Testkonten nicht.
- Der GitHub-Name steht nur da, wenn er vom angezeigten Namen abweicht.
- Die Seite „Anfragen“ samt Menüeintrag, Zähler und Punkt am Menüknopf entfällt.
- Die Super-Admin-Übersicht zeigt „entfernt“ statt „ausstehend“.
- Beitrittsseite für Entfernte: „Du wurdest aus „HütteHütte“ entfernt. Nur ein Spielleiter kann
  dich wieder zulassen.“

## Einmalig beim Ausrollen

Übrige `PENDING`-Zeilen sind nach dem Update nicht mehr lesbar. Vorher je Umgebung löschen, der
Befehl gehört in die PR-Beschreibung:

```sql
DELETE FROM community.community_members WHERE status = 'PENDING';
```
