# Trophy Tag Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Members of HütteHütte paint their tag on the 3D trophy in their profile; a script outside
the app turns a stored tag into a printable milling stencil.

**Architecture:** Backend: table `community.trophy_tags` and `/api/communities/{slug}/me/trophy-tag`
inside the `community` module, open for one configured slug. Frontend: a new `src/trophy/` with pure
geometry (field, strokes, webs, narrow spots, gestures), a three.js scene that only displays, and a
full-screen editor loaded on demand. Offline: `assets/trophy/tag.py` builds the STL.

**Tech Stack:** Kotlin · Spring Boot · Spring Data JDBC · Vue 3 · TypeScript · three.js · Vitest ·
Python (manifold3d, trimesh, numpy).

**Spec:** `docs/superpowers/specs/2026-12-27-trophy-tag-design.md`
**Spike:** `.local/pokal/tags/` (gitignored, this worktree only): `tags.py` (webs, narrow spots),
`stencil.py` (seated stencil and its ray check), `index.html` (trophy with engraved tags).

## Global Constraints

- Coordinates: integers in 1/100 mm, top view, origin = field centre, x right, y outward. The field
  centre lies 41.9 mm from the ring axis, in the model at (0, 18.05, -41.9).
- Field: |x| ≤ 17.5 mm, 32.3 ≤ r ≤ 51.5 mm, r = √(x² + (y + 41.9)²). Stroke centre lines (the pen's
  radius of 1.25 mm inside): |x| ≤ 1625 and 3355² ≤ x² + (y + 4190)² ≤ 5025², in integers.
- Pen 2.5 mm, web 1.8 mm, two webs per island, none for islands under 2 mm². Narrow: a wall under 1 mm.
- Stored drawing: `{ "version": 1, "strokes": [[x, y, …]], "webs": [[x1, y1, x2, y2]] }`, 1–200
  strokes, ≤ 4000 points in all, ≤ 100 webs.
- One finger / left button paints; two fingers / right button turn and tilt; pinch / wheel zooms. A
  second finger within 250 ms discards the stroke begun, later it ends and keeps it.
- Narrow spots only warn; saving always works. Sharp corners do not warn.
- Only the community with slug `huettehuette`; every other one answers 404. Only the caller's own tag.
- No canvas is ever measured; geometry comes from the strokes (`frontend.md`).
- three.js stays out of the main bundle. German UI text uses `„…“`; code, comments, commits English.
  Kotlin: named arguments from two arguments on.

## Review Focus

- Back gesture or menu navigation with unsaved strokes → asks first, like „Abbrechen“ (Task 6).
- The stored tag fails to load → an error with a retry, never an empty editor whose save would
  overwrite it (Task 7).
- A stroke leaves the field and comes back, or a fast swipe jumps across the bore's arc → two strokes,
  no line across the gap (Task 2).
- A palm as third pointer, `pointercancel`, or the tab hidden mid-stroke → painting works again
  afterwards (Task 4, Task 6).
- The point or stroke budget is used up → painting stops with a sentence, never a 400 on save (Task 2,
  Task 6).

## File Structure

| File | Responsibility |
|---|---|
| `core/…/community/internal/TrophyProperties.kt` | which community has the trophy |
| `core/…/community/internal/TrophyTag.kt`, `TrophyTagRepository.kt` | row, upsert |
| `core/…/community/internal/TagDrawing.kt` | wire shape and its limits |
| `core/…/community/internal/TrophyTagService.kt`, `TrophyTagController.kt` | own tag: read, store, delete |
| `shared/trophy-tag/field-vectors.json` | points in and out of the field, for Kotlin and TS |
| `webapp-vue/src/trophy/field.ts` | constants, `inField` |
| `webapp-vue/src/trophy/strokes.ts` | growing strokes, budget |
| `webapp-vue/src/trophy/analysis.ts` | webs and narrow spots |
| `webapp-vue/src/trophy/gestures.ts` | pointers → paint or move |
| `webapp-vue/src/trophy/model/{geometry,textures,lettering,trophy}.ts` | the ported 3D model |
| `webapp-vue/src/trophy/TrophyScene.vue` | WebGL view: draws, reports gestures |
| `webapp-vue/src/trophy/TagEditor.vue` | full-screen editor |
| `webapp-vue/src/trophy/TagPreview.vue` | flat SVG of a stored tag |
| `webapp-vue/src/trophy/TrophyTagBlock.vue` | the profile box |
| `webapp-vue/src/api/trophyTag.ts` | the three calls |
| `assets/trophy/tag.py`, `tag-sample.json` | drawing → STL |

---

### Task 1: Backend — store a member's own tag

**Files:**
- Create: `core/src/main/resources/db/migration/community/V8__create_trophy_tags.sql`, the Kotlin files
  above, `shared/trophy-tag/field-vectors.json`
- Modify: `community/internal/CommunityDtos.kt`, `community/internal/CommunityController.kt`,
  `shared/README.md`
- Test: `core/src/test/kotlin/…/community/{TagDrawingTest,TrophyTagControllerTest,TrophyTagIntegrationTest}.kt`,
  extend `CommunityControllerTest.kt`

**Interfaces — Produces:**
- `GET /api/communities/{slug}/me/trophy-tag` → 200 `TagDrawing` | 204 without a tag; `PUT` with a
  `TagDrawing` → 204; `DELETE` → 204, also without a tag
- `CommunityResponse.hasTrophy: Boolean`
- `data class TagDrawing(val version: Int, val strokes: List<List<Int>>, val webs: List<List<Int>>)`
  with `fun validate()`, throwing `IllegalArgumentException` (the advice answers 400)
- `field-vectors.json`: `{ "inside": [[x, y], …], "outside": [[x, y], …] }`

- [ ] **Step 1: Write the shared vectors.** Inside: `[0,0]`, `[1625,0]`, `[-1625,0]`, `[0,835]`,
  `[0,-835]`, `[1625,564]`, `[1625,-1254]`. Outside: `[1626,0]`, `[0,836]`, `[0,-836]`, `[1625,565]`,
  `[1625,-1255]`, `[-1625,565]`. Add the file to `shared/README.md`.

- [ ] **Step 2: Write the failing `TagDrawingTest`** (kotest). Every „inside“ vector validates as a
  one-point stroke, every „outside“ one throws. Also throws for: `version = 2`; no strokes; 201 strokes;
  an empty stroke; an odd number of coordinates; 4001 points; 101 webs; a web of 3 numbers; a web
  outside |x| ≤ 1800 or 3200 ≤ r ≤ 5200 (webs reach a little past the stroke). 200 strokes, 4000 points
  and 100 webs pass.

- [ ] **Step 3: Run it.** `cd core && ./mvnw test -Dtest=TagDrawingTest` → fails to compile.

- [ ] **Step 4: Implement `TagDrawing`.** Integer arithmetic in `Long`. Rerun → PASS.

- [ ] **Step 5: Write the failing `TrophyTagControllerTest`**, set up like `MemberProfileControllerTest`
  (`@MockkBean` for `CommunityAccess` and `TrophyTagService`):
  - `GET` with a tag → 200 and the stored JSON; without → 204
  - `PUT` valid → 204 and `verify { service.put(communityId = …, userId = …, drawing = …) }`
  - `PUT` outside the field → 400, service never called
  - `GET`, `PUT`, `DELETE` on slug `team` → 404, service never called
  - `CommunityAccessDeniedException` from access → 404

- [ ] **Step 6: Write the failing `TrophyTagIntegrationTest`** (`@SpringBootTest`, `@Transactional`,
  Testcontainers, helpers as in `EditionArchiveIntegrationTest`):
  - put, get → the same drawing; a second put replaces it, one row, `updatedAt` moved on or equal
  - delete, get → `null`
  - Fry's tag is not returned for Leela
  - no membership row (super-admin) → `CommunityAccessDeniedException` on all three
  - deleting the `CommunityMember` removes the row

- [ ] **Step 7: Implement.**
  - Migration:

    ```sql
    -- A member's tag for the trophy, as strokes in 1/100 mm. Its own table: the roster reads members
    -- on every page and never needs the strokes.
    CREATE TABLE community.trophy_tags (
        id         UUID PRIMARY KEY DEFAULT uuidv7(),
        member_id  UUID NOT NULL UNIQUE REFERENCES community.community_members(id) ON DELETE CASCADE,
        drawing    JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    ```

  - `@ConfigurationProperties("countdown.trophy") data class TrophyProperties(val communitySlug: String = "huettehuette") { fun isFor(slug: String): Boolean }`,
    enabled in a `TrophyConfiguration` beside it. The default stays out of the yaml (`configuration.md`).
  - `TrophyTag(id, memberId, drawing: JsonNode, createdAt, updatedAt)`; repository
    `findByMemberId(memberId: UUID): TrophyTag?`, `deleteByMemberId(memberId: UUID)` and one
    `@Modifying @Query` upsert, `INSERT … ON CONFLICT (member_id) DO UPDATE SET drawing, updated_at = now()`,
    the drawing passed as string with `CAST(:drawing AS jsonb)`.
  - `TrophyTagService`: `get(communityId, userId): TagDrawing?`, `put(communityId, userId, drawing)`,
    `delete(communityId, userId)`; a missing member row throws `CommunityAccessDeniedException`, as in
    `MemberProfileService.requireRow`.
  - `TrophyTagController`: `requireActiveMember` first, then `trophy.isFor(c.slug)` or
    `CommunityAccessDeniedException`, then `validate()`.

- [ ] **Step 8: `hasTrophy`.** Extend `CommunityControllerTest`: `$.hasTrophy` is `false` for `team`,
  `true` for a community with slug `huettehuette`. Then add the field to `CommunityResponse` and a
  parameter to `Community.toResponse`; `CommunityController` fills it at both call sites.

- [ ] **Step 9: Run everything.** `cd core && ./mvnw clean test` → green, `ModularityTests` included.
  Then `./mvnw spring-boot:run` → `Started CoreApplicationKt`, stop it.

- [ ] **Step 10: Commit** „Store a member's trophy tag“.

### Task 2: Field and strokes

**Files:**
- Create: `webapp-vue/src/trophy/field.ts`, `webapp-vue/src/trophy/strokes.ts`
- Modify: `webapp-vue/src/api/types.ts`
- Test: `webapp-vue/src/trophy/__tests__/{field,strokes}.spec.ts`

**Interfaces — Produces:**

```ts
// api/types.ts — also hasTrophy: boolean on CommunityResponse
export interface TagDrawing { version: 1; strokes: number[][]; webs: number[][] }

// field.ts, all in 1/100 mm
export const PEN = 250, WEB = 180, NARROW = 100, RING_CENTRE = 4190
export const FIELD = { halfWidth: 1750, inner: 3230, outer: 5150 }
export type Point = readonly [x: number, y: number]
export function inField(x: number, y: number): boolean        // stroke centre lines

// strokes.ts
export const MAX_STROKES = 200, MAX_POINTS = 4000
export interface Usage { points: number; strokes: number }   // what earlier movements took
/** Adds a point to the strokes of one finger movement. */
export function extend(live: number[][], point: Point, used: Usage): 'kept' | 'skipped' | 'full'
export function usageOf(strokes: readonly number[][]): Usage
```

`extend` rounds to integers. `live` holds the strokes this movement has made so far. A point outside the
field ends the current stroke: the next one inside starts a new one. So does a point whose straight way
from the last one leaves the field, tested every 50 units. Points closer than 20 units are skipped.

- [ ] **Step 1: Write the failing tests.** `field.spec.ts` runs `shared/trophy-tag/field-vectors.json`.
  `strokes.spec.ts`:
  - first point inside → one stroke with that point (a tap is a dot); outside → nothing
  - `[0,0]`, `[0,2000]`, `[300,0]` → two strokes, no point outside
  - `[-1500,-1150]` then `[1500,-1150]` → two strokes: the way between leaves the field at the bore
  - a point 10 units on → `'skipped'`; `[0.4, 0.6]` is stored as `[0, 1]`
  - 4000 points used → `'full'`, nothing added; 200 strokes used → a new stroke is `'full'`
- [ ] **Step 2: Run** `cd webapp-vue && pnpm test src/trophy` → fails, modules missing.
- [ ] **Step 3: Implement.** Adding `hasTrophy` breaks typed fixtures: give them `hasTrophy: false`.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` → green, no `warning` in the lint output.
- [ ] **Step 5: Commit** „Model the trophy field and tag strokes“.

### Task 3: Webs and narrow spots

**Files:**
- Create: `webapp-vue/src/trophy/analysis.ts`
- Test: `webapp-vue/src/trophy/__tests__/analysis.spec.ts`

**Interfaces — Consumes** `field.ts`. **Produces:**

```ts
export interface Analysis {
  /** Centre lines x1, y1, x2, y2 of the webs. */
  webs: number[][]
  /** Cells of walls that are too thin, as centres; CELL units wide. Empty: nothing to warn about. */
  narrow: Point[]
}
export const CELL = 10
export function analyse(strokes: readonly number[][]): Analysis
```

Approach, on an own grid of 0.1 mm cells over the field plus 2 mm all round (never a canvas):

1. Slot = cells within PEN / 2 of a stroke segment (stamp per segment, not per cell and stroke).
2. Flood the wall from the grid's edge. What it does not reach are islands (4-connected).
3. Per island of at least 2 mm²: from its cell nearest the centroid, 48 rays; each crosses the slot from
   the island's edge until it meets flooded wall. A ray that ends in another island does not count. The
   shortest crossing is the first web, the shortest one more than 120° away the second. Lengthen each by
   30 units at both ends. `tags.py`'s `webs()` is the same idea on polygons.
4. Wall = all cells outside the slot, plus the webs (WEB wide), minus islands under 2 mm² (they fall
   out). Narrow = wall minus its opening with a disc of NARROW / 2.
5. Keep a narrow component (8-connected) only if it touches the opened wall in two separate places
   (a neck between two strokes) or reaches more than 1.5 mm away from it (a thin tongue). The rest are
   the tips of sharp corners.

- [ ] **Step 1: Write the failing tests** (mm for reading, × 100 in code):
  - vertical strokes 6 mm long, 3.2 mm apart (wall 0.7) → `narrow` not empty, all cells with |x| < 0.5
    between them; 4.0 mm apart (wall 1.5) → empty
  - a „v“ (-2, 3) → (0, -3) → (2, 3) → empty
  - a circle of radius 3 (36 points, closed) → 2 webs, their directions more than 120° apart, each at
    least 2.5 mm long; radius 1.6 (island 0.4 mm²) → 0 webs, `narrow` empty
  - two circles of radius 3 overlapping into an „8“ → 4 webs; no web ends inside the other island
  - no strokes → both empty
  - budget: 200 strokes with 4000 points finish in under 1 s, asserted once
- [ ] **Step 2: Run** → fails. **Step 3: Implement.** **Step 4: Run** the suite, typecheck, lint → green.
- [ ] **Step 5: Commit** „Find webs and narrow spots of a tag“.

### Task 4: Gestures

**Files:**
- Create: `webapp-vue/src/trophy/gestures.ts`
- Test: `webapp-vue/src/trophy/__tests__/gestures.spec.ts`

**Interfaces — Produces:**

```ts
export const SECOND_FINGER_MS = 250
export interface Pointer { id: number; x: number; y: number; button: number; at: number } // at: ms
export interface GestureTarget {
  paint(x: number, y: number): void              // first and every further point, client px
  finish(): void                                 // keep the stroke
  discard(): void                                // drop it
  move(dx: number, dy: number): void             // turn and tilt
  zoom(factor: number): void                     // below 1: closer
}
export function createGestures(target: GestureTarget): {
  down(p: Pointer): void
  move(p: Pointer): void
  up(id: number): void
  /** pointercancel, lost capture or a hidden tab: keeps the stroke, forgets the pointers. */
  reset(): void
}
```

- [ ] **Step 1: Write the failing tests** with a recording target:
  - down, move, up of one pointer → `paint`, `paint`, `finish`
  - second down after 200 ms → `discard`; after 300 ms → `finish`; from then on no `paint`
  - two fingers sliding 10 px right → `move(10, 0)` in sum, no `zoom`; spreading from 100 to 200 px →
    factors multiplying to 0.5
  - one of two lifted, the other moves → nothing; all lifted, new down → `paint`
  - a third pointer down and up → the two-finger gesture goes on, no `paint`, no jump
  - `button: 2` drag → `move`, no `paint`; `button: 1` → nothing
  - `reset()` mid-stroke → `finish`; the next down paints
- [ ] **Step 2: Run** → fails. **Step 3: Implement.** **Step 4: Run** suite, typecheck, lint → green.
- [ ] **Step 5: Commit** „Tell painting from moving by finger count“.

### Task 5: The trophy scene

**Files:**
- Create: `webapp-vue/src/trophy/model/{geometry,textures,lettering,trophy}.ts`,
  `webapp-vue/src/trophy/TrophyScene.vue`, `webapp-vue/src/trophy/view.ts`
- Test: `webapp-vue/src/trophy/__tests__/{view,TrophyScene}.spec.ts`

**Interfaces — Consumes** `createGestures`, `Point`, `FIELD`, `PEN`, `WEB`, `CELL`. **Produces:**

```ts
// view.ts — camera as orbit, and the way from screen to field; no DOM
export interface View { yaw: number; tilt: number; distance: number }
export function startView(aspect: number): View       // straight down, the field fills the width
export function moved(view: View, dx: number, dy: number): View
export function zoomed(view: View, factor: number): View
/** Where a ray (mm, model space) meets the upper face, in field units; null if it misses the plane. */
export function onFace(origin: Vec3, direction: Vec3): Point | null

// model/trophy.ts
export function buildTrophy(): { group: Group; dispose(): void }

// TrophyScene.vue
props: { strokes: readonly number[][]; webs: readonly number[][]; narrow: readonly Point[] }
emits: { paint: [Point]; finish: []; discard: [] }
expose: { resetView(): void }
```

- [ ] **Step 1: Write the failing tests.** `view.spec.ts`: a ray straight down at (0, 100, -41.9) →
  `[0, 0]`, at (10, 100, -50) → `[1000, 810]`, parallel to the face → `null`; `startView` has the 35 mm
  field between 85 % and 100 % of the width at aspect 0.5 and still shows its whole height at aspect 2;
  `moved` never tilts below the face's plane or past straight down; `zoomed` stops at 0.35× and 5× the
  start distance. `TrophyScene.spec.ts`: without WebGL it says „Dein Gerät kann die 3D-Ansicht nicht
  zeigen.“ (setup as in `BlockScene.spec.ts`).
- [ ] **Step 2: Run** → fails.
- [ ] **Step 3: Port the model** from `assets/trophy/viewer/main.js`: cross-sections, teeth, bore marks,
  face scratches, materials, environment and its rotation with the camera, exactly as there. Only
  variant B, finish „Blank“, no clip, no controls, no `OrbitControls`. `lettering.ts` exports the path
  of `lettering-path.txt`. Texture widths become one constant of 2048 instead of 4096; line widths and
  blur radii scale with it.
- [ ] **Step 4: Build the scene.** Lifecycle as in `BlockScene.vue`: render on demand, `ResizeObserver`,
  context loss and restore, full disposal. The orbit's centre is the field centre until the view zooms
  out past the start distance, then it glides to the ring's axis, so the whole trophy fits. Straight
  down, up on the screen is outward.
  Tag layer: one mesh shaped like the field, 0.05 mm above the face, with a `CanvasTexture` of 40 px/mm:
  field tint, strokes in `#f0b685` with a darker rim, webs as gaps, narrow cells in `#ef4444`. It redraws
  on prop changes only. Pointer events go through `createGestures`; `paint` emits the point even outside
  the field (`extend` decides). Pointer capture in `try/catch`, `contextmenu` prevented, wheel zooms,
  a hidden tab calls `reset()`.
- [ ] **Step 5: Run** suite, typecheck, lint → green. The look is checked in Task 6, where it is reachable.
- [ ] **Step 6: Commit** „Bring the trophy's 3D model into the app“.

### Task 6: The editor

**Files:**
- Create: `webapp-vue/src/trophy/TagEditor.vue`
- Test: `webapp-vue/src/trophy/__tests__/TagEditor.spec.ts`

**Interfaces — Consumes** `TrophyScene`, `extend`, `usageOf`, `analyse`. **Produces:**
`props: { drawing: TagDrawing | null; busy: boolean; error: string | null }`,
`emits: { save: [TagDrawing | null]; close: [] }` (`null`: nothing drawn, delete the tag).

- [ ] **Step 1: Write the failing tests**, `TrophyScene` stubbed, driving its events:
  - paint, finish → the scene gets the stroke; discard → it is gone; one movement that made two strokes
    counts as one undo step
  - „Rückgängig“ takes back the last movement, also a „Leeren“; both disabled with nothing to act on
  - „Speichern“ emits strokes and the webs of `analyse`; emptied → `null`
  - narrow spots → „Rote Stellen sind sehr schmal und könnten in der Schablone brechen.“; saving stays
    enabled
  - budget used up → „Mehr passt nicht auf den Tag.“, later points are ignored
  - „Abbrechen“ and Escape: unchanged → `close`; changed → `confirm('Deinen Tag verwerfen?')` decides
  - leaving the route with changes asks the same; unchanged or saved does not
  - `error` is shown and the strokes stay; `busy` disables „Speichern“
- [ ] **Step 2: Run** → fails.
- [ ] **Step 3: Implement.** Teleported to `body`, `role="dialog"`, `aria-modal`, labelled „Dein Tag auf dem
  Pokal“, `fixed inset-0 h-dvh`, safe-area padding, `useScrollLock`, focus in and back. Layout as in the
  spec's sketch; hint „Ein Finger malt, zwei bewegen den Pokal.“, with a mouse („(pointer: fine)“)
  „Links malen, rechts drehen, Mausrad zoomt.“ `analyse` runs on finish, undo and clear, not per point.
  Route guard: `onBeforeRouteLeave`.
- [ ] **Step 4: Run** suite, typecheck, lint → green. **Step 5: Commit** „Paint a tag on the trophy“.

### Task 7: The profile box

**Files:**
- Create: `webapp-vue/src/trophy/{TagPreview,TrophyTagBlock}.vue`, `webapp-vue/src/api/trophyTag.ts`
- Modify: `webapp-vue/src/pages/c/[slug]/profile.vue`; move `asyncGame` from
  `webapp-vue/src/games/registry.ts` to `webapp-vue/src/ui/asyncPart.ts` as `asyncPart` (same behaviour,
  callers renamed)
- Test: `webapp-vue/src/trophy/__tests__/{TagPreview,TrophyTagBlock}.spec.ts`,
  `webapp-vue/src/pages/c/[slug]/__tests__/profile.spec.ts`

**Interfaces — Consumes** `TagEditor`, `TagDrawing`. **Produces:**
`getTrophyTag(slug): Promise<TagDrawing | undefined>`, `putTrophyTag(slug, drawing): Promise<void>`,
`deleteTrophyTag(slug): Promise<void>`; `TrophyTagBlock` with prop `slug`.

- [ ] **Step 1: Write the failing tests.**
  - page: the block shows only with `hasTrophy` and a `viewerIdentity`, between the community and the
    global block
  - no tag → „Tag malen“, no preview; with one → preview and „Tag ändern“
  - loading fails → „Dein Tag konnte nicht geladen werden.“ with „Nochmal versuchen“ and no editor button
  - save → `PUT`, editor closes, preview follows; `null` → `DELETE`; failure → editor stays open with
    `saveErrorMessage`
  - `TagPreview`: one round-capped path per stroke, width 2.5; one line per web, width 1.8
- [ ] **Step 2: Run** → fails.
- [ ] **Step 3: Implement.** Copy, exactly: heading „Schablone für den Pokal“, text „Wer gewinnt, graviert
  seinen Tag in den Pokal. Freihand geht immer. Keine Lust darauf? Mal deinen Tag hier auf, dann gibt es
  eine Schablone zum Nachfräsen.“ The editor loads through `asyncPart(() => import('./TagEditor.vue'))`.
- [ ] **Step 4: Run** suite, typecheck, lint → green; `pnpm build` → three.js is in no chunk that
  `index.html` loads.
- [ ] **Step 5: Look at it** with backend and frontend running and a community named „HütteHütte“: paint
  with the mouse, turn, zoom, an „O“ shows gaps, two close strokes turn red, save, reload, change, empty.
  Light and dark, phone width and desktop, no console errors. A second community shows no box.
- [ ] **Step 6: Commit** „Offer a trophy stencil in the profile“.

### Task 8: From tag to STL

**Files:**
- Create: `assets/trophy/tag.py`, `assets/trophy/tag-sample.json`
- Modify: `assets/trophy/README.md`

**Interfaces — Consumes** the stored drawing's JSON. **Produces:**
`python3 tag.py <tag.json> <shift in mm> <out.stl>`; shift > 0 moves the tag outward.

- [ ] **Step 1: Make the sample** by painting it in the app: an „O“, two close strokes, a dot. Export it
  with the README's query, which is

  ```sql
  SELECT t.drawing
  FROM community.trophy_tags t
           JOIN community.community_members m ON m.id = t.member_id
           JOIN community.communities c ON c.id = m.community_id
           JOIN iam.users u ON u.id = m.user_id
  WHERE c.slug = 'huettehuette' AND u.github_login = '<login>';
  ```

- [ ] **Step 2: Write `tag.py`**, starting from the spike's `stencil.py`: slots = strokes 2.5 mm wide minus
  webs 1.8 mm wide; plate 1.5 mm thick, 4 mm beyond the field; open spring ring of ±112°, band 2.2 mm,
  15 mm into the bore, no catches, relaxed radius 32.1 mm as in `clip.py`. The relaxed ring is moved so
  that it touches the bore at the field's middle; there the slots must sit right. Printed plate down.
  Crumbs (islands without webs) are dropped.
- [ ] **Step 3: Checks in the script**, exit code 1 if one fails: watertight; one part; 600 seeded rays
  meet material exactly where no slot is. Walls under 1 mm print a warning with their position and do not
  fail. A shift that moves a slot past r 31.45 or 53 mm fails with a sentence.
- [ ] **Step 4: Run** `python3 tag.py tag-sample.json 0 /tmp/tag.stl` → all checks pass, one narrow-wall
  warning; with shift 12 → exit code 1.
- [ ] **Step 5: README:** file table, the query, the command, „print plate down, PETG“.
- [ ] **Step 6: Commit** „Turn a stored tag into a printable stencil“.

### Task 9: Wrap up

- [ ] **Step 1:** `cd core && ./mvnw clean test`; `cd webapp-vue && pnpm test && pnpm typecheck && pnpm lint && pnpm build` → green.
- [ ] **Step 2:** Capture what transfers (`feeding-knowledge-back.md`): one-finger-paints/two-fingers-move
  in `frontend-ui.md`; a feature for one community in `multi-tenancy.md`; `asyncGame` → `asyncPart` in
  `frontend.md`. Commit.
- [ ] **Step 3:** Hand over for the phone test: painting, both two-finger gestures, load time, back
  gesture. Open after that: a real print.
