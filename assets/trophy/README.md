# Trophy

Challenge cup for HütteHütte: a bronze worm wheel from the scrapyard. The community's name is engraved
on the inner wall, in the webapp's title font (SF Pro, weight 300), 130 × 20 mm.

| | mm |
|---|---|
| Outer diameter | 106.0 |
| Bore | 62.9 (an earlier reading said 63.9, the clip fits both) |
| Thickness | 36.1 |
| Milling ball | 2.1 |

| File | |
|---|---|
| `clip.stl` | milling guide, springs into the bore; print it flange down, PETG |
| `test-piece.stl` | slots of 2.3 / 2.5 / 2.7 mm, told apart by 1 / 2 / 3 notches; print it first |
| `template.pdf` | paper template and instructions; print at 100 % |
| `trophy-3d.html` | 3D viewer, open it in a browser |

## Rebuild

Run in this directory. The dimensions live in `clip.py` and `viewer/main.js`.

```bash
python3 template.py lettering-path.txt template.svg && rsvg-convert --unlimited -f pdf -o template.pdf template.svg && rm template.svg
python3 clip.py 2.5 .        # needs manifold3d, trimesh, numpy
node viewer/build.mjs        # after clip.py; needs `pnpm install` in webapp-vue
```
