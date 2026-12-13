# Trailer

Tooling at the root, one folder per trailer. Media, renders and the login stay local (see .gitignore).

```
lib.mjs record.mjs   Playwright helpers (login, frame-exact recorder); state.json = login
render.mjs           node render.mjs <trailer> preview | frames N… | out/x.mp4
analyze.py           python3 analyze.py <audio>  (loudness, tempo)
t1-silvester/        Trailer 1, Silvester: light, farewell to the original
  timeline/          source of the cut-plan artifact (python3 build.py)
  music/             Nature Report (Pixabay 146972), echo-locate gag
t2-start/            Trailer 2, edition start: dark, = v5
  comp.html          edit list (window.MUSIC names the track)
  motion.mjs         records clips/ — run from this folder: SCALE=6 node motion.mjs <names>
  clips/ shots/ out/
  archive/           v1–v4: comps, renders, old clips, Suno track
```
