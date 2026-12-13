# Spielnamen: neue Anzeigenamen, Bezug nur per ID

Issue #183. Das Muster „alle Namen auf -ung“ ist verworfen.

## Ziel

- Neue Anzeigenamen laut Issue; Hochstapler, Augenmaß, Entstauber, Peilung bleiben.
- Info-Boxen und Rechtstexte spielen nicht mehr auf alte Namen an.
- Code, Kommentare, Logs, Docs, Guidelines und Skripte nennen ein Spiel nur per Game-ID
  (`push-luck`), nie per Anzeigename. Ein Anzeigename ändert sich so nur an einer Stelle.

## Nicht-Ziele

- Commits umschreiben: `develop` und `main` sind gepusht.
- Anzeigenamen in die DB oder ins Frontend verlegen: sie bleiben `displayName` der Kotlin-`GameType`s.

## Ansätze

1. **Zentrale Tabelle** `docs/superpowers/game-names.md`: ID → Anzeigename → frühere Namen.
   Einzige Stelle mit Namen außerhalb der Nutzertexte; `git log`-Namen bleiben per grep zuordenbar.
   **Gewählt.**
2. Vermerk „früher: …“ in jedem Design-Doc. Verteilt alte Namen über viele Dateien und deckt
   Spiele ohne Doc nicht ab.

## Umsetzung

- `displayName` + Tests ändern; Test-Fixtures nutzen die neuen Namen.
- `mix-color`-Abstract: „Misch im Kreis (innen) die Farbe des Feldes (außen).“
- `legal.vue`: Überschriften nennen die neuen Anzeigenamen (Nutzertext).
- Namensbezüge in Code und Docs → `` `game-id` ``. Wörter, die nur zufällig gleich lauten
  („Platzierung“ als Ranglistenplatz, „Anspielung“), bleiben.
- Doc-Dateien mit Spielnamen im Dateinamen bekommen die ID; Links darauf werden nachgezogen.
- Guideline `game-rounds.md`: Regel „nur per ID“ mit Verweis auf die Tabelle.
- Gemergte PRs auf GitHub: nur nach ausdrücklichem Ja.
