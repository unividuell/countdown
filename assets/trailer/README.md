# Trailer

Tooling at the root, one folder per trailer. Media, renders and the login stay out of git (see .gitignore)
and out of worktrees: `./media.sh` links them in from the main checkout's gitignored `.local/trailer/`.
Run it once per fresh worktree. The original's recordings (`orig-*`, `old-game-*`) can't be made again.

```
engine/              shared renderer: stage, camera, cards, terminal, themes (Trailer.start)
lib.mjs record.mjs   Playwright helpers (session, lab, clipOf, assertNoName, frame-exact recorder);
                     state.json = login; CLIPS_DIR=… for trial recordings
render.mjs audio.mjs node render.mjs <trailer> preview | frames N… | out/x.mp4  (audio edit list)
check-frames.mjs     node check-frames.mjs <trailer> save|compare <dir>  (guards engine changes)
analyze.py           python3 analyze.py <audio>  (loudness, tempo)
tests                node --test engine/ audio.test.mjs lib.test.mjs t1-silvester/
t1-silvester/        Trailer 1, Silvester: light, farewell to the original
  CONCEPT.md PLAN.md the approved sequence and how it was built
  comp.html          edit list; terminal-lines.js feeds the terminal shot, posters.js and frame-dot.js
                     the poster crops and frame holes (written by poster-focus.py and motion.mjs)
  capture-original.mjs  production original, once (--force to redo)
  motion.mjs         light app clips — run from this folder: SCALE=6 node motion.mjs <names>
  timeline/          source of the cut-plan artifact (python3 build.py)
  music/             Nature Report (Pixabay 146972), gag-source.flac
t2-start/            Trailer 2, edition start: dark, = v5
  comp.html          edit list (window.MUSIC names the track)
  motion.mjs         records clips/ — run from this folder: SCALE=6 node motion.mjs <names>
  clips/ shots/ out/
  archive/           v1–v4: comps, renders, old clips, Suno track
```
