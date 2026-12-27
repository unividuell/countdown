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
| `tag.py` | turns a tag painted in the app into a milling stencil for the upper face |
| `tag-sample.json` | test shapes to try `tag.py` on, nobody's tag: “O”, “W”, two strokes too close, a dot |
| `template.pdf` | paper template and instructions; print at 100 % |
| `trophy-3d.html` | 3D viewer, open it in a browser |

## Rebuild

Run in this directory. The dimensions live in `clip.py` and `viewer/main.js`.

```bash
python3 template.py lettering-path.txt template.svg && rsvg-convert --unlimited -f pdf -o template.pdf template.svg && rm template.svg
python3 clip.py 2.5 .        # needs manifold3d, trimesh, numpy
node viewer/build.mjs        # after clip.py; needs `pnpm install` in webapp-vue
```

## A winner's tag

Members paint their tag in the app, under `/c/huettehuette/profile`. Read it from the database:

```sql
SELECT t.drawing
FROM community.trophy_tags t
         JOIN community.community_members m ON m.id = t.member_id
         JOIN community.communities c ON c.id = m.community_id
         JOIN iam.users u ON u.id = m.user_id
WHERE c.slug = 'huettehuette' AND u.github_login = '<login>';
```

Save the JSON as `tag.json`, then:

```bash
python3 tag.py tag.json 0 tag.stl   # needs manifold3d, trimesh, numpy
```

The second argument moves the tag outward in mm, or towards the bore if negative, past what is
engraved already. The script checks the result and lists walls under 1 mm, which may break.

Print plate down, PETG. Not printed yet: how firmly the spring ring holds is open.
