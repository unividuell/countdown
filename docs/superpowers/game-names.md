# Spielnamen

Code, Kommentare, Docs und PRs nennen ein Spiel nur per ID. Der Anzeigename steht allein in
`displayName` des jeweiligen `GameType`. Diese Tabelle ist die einzige Stelle, die beides
verbindet: Wer in `git log` oder alten PRs einen Namen liest, findet hier die ID.

| ID | Anzeigename | früher |
|---|---|---|
| `copy-blocks` | Blockbau | Blockierung |
| `deduster` | Entstauber | |
| `echo-locate` | Peilung | |
| `find-pattern` | Muster | Musterung |
| `guess-hue` | Farbgespür | Farbausmalung |
| `match-scale` | Augenmaß | Augenmessung |
| `mix-color` | Mische | Anrührung |
| `paint-ratio` | Farbgewicht | Kreativverhältnis, Anmaßung |
| `place-patch` | Ausschnitt | Platzierung |
| `push-luck` | Klick! | Drückeberger |
| `song-snippet` | Songblitz | Anspielung |
| `spot-object` | Spürsinn | Weltanschauung |
| `stack-floor` | Hochstapler | |
| `turn-pipes` | Rohrbruch | Verrohrung |

Umbenennen: `displayName` ändern, alten Namen hier unter „früher“ eintragen. Nutzertexte, die den
Namen nennen (`pages/legal.vue`) oder auf ihn anspielen (Info-Boxen), mitprüfen.
