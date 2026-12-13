// Records trailer 1's clips from the local app, light. recordGuarded checks every clip for the name.
//   cd t1-silvester && SCALE=6 node motion.mjs            -> all
//   cd t1-silvester && SCALE=2 node motion.mjs deduster   -> only these, quick look
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { open, login, BASE, session, lab, clipOf, assertNoName, recordGuarded } from '../lib.mjs'
import { prepare } from '../record.mjs'
import { between, easeInOut, inside, H } from '../camera.mjs'

const only = process.argv.slice(2)
const want = (name) => only.length === 0 || only.includes(name)
const LIGHT = { theme: 'light' }

// All 14 games by ID, as in docs/superpowers/game-names.md.
const GAMES = ['copy-blocks', 'deduster', 'echo-locate', 'find-pattern', 'guess-hue', 'match-scale', 'mix-color',
  'paint-ratio', 'place-patch', 'push-luck', 'song-snippet', 'spot-object', 'stack-floor', 'turn-pipes']

// The game header bar on a lab page: round number, name, clock. Full width.
async function headerBar(page) {
  const [, y, , h] = await clipOf(page, '[data-test="game-header"]')
  return [0, y, 360, h]
}

// Each guessed dot [x, y, r] (fractions of the frame, r of its width) fitted to the picture: the dot
// is whatever is lighter than the board's ground within reach of the guess. A dot cut off by an
// edge is placed from the edge it keeps. r gets a pixel of rim.
function holesIn(file, guesses) {
  const [W, Hp] = [270, 480]
  const px = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${W}:${Hp},format=gray`, '-f', 'rawvideo', '-'])
  return guesses.map(([gx, gy, gr]) => {
    const [cx, cy, reach] = [gx * W, gy * Hp, gr * W * 1.3]
    const xs = [], ys = []
    for (let y = Math.max(0, Math.floor(cy - reach)); y < Math.min(Hp, cy + reach); y++)
      for (let x = Math.max(0, Math.floor(cx - reach)); x < Math.min(W, cx + reach); x++)
        if (px[y * W + x] > 25 && Math.hypot(x - cx, y - cy) < reach) { xs.push(x); ys.push(y) }
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1]
    const r = (x1 - x0) / 2
    const y = y0 === 0 ? y1 - r : y1 === Hp ? y0 + r : (y0 + y1) / 2
    return [(x0 + r) / W, y / Hp, (r + 1) / W]
  })
}

// Each predicted hole [x, y, r] fitted to the rim of its dot in the picture: the board's ground is
// darker than any dot, so rim pixels are dot pixels with ground beside them. Only those near the
// predicted rim count (a neighbour dot is no rim of this one); a circle is fitted through them
// (least squares, Kåsa). With the rim off the picture the prediction stands. r gets a pixel.
function fitHoles(file, predicted) {
  const [W, Hp] = [540, 960]
  const px = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${W}:${Hp},format=gray`, '-f', 'rawvideo', '-'])
  const dot = (x, y) => px[y * W + x] > 22
  return predicted.map(([hx, hy, hr]) => {
    const [cx, cy, r] = [hx * W, hy * Hp, hr * W]
    let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sz = 0, sxz = 0, syz = 0
    for (let y = 1; y < Hp - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (!dot(x, y) || Math.abs(Math.hypot(x - cx, y - cy) - r) > 0.15 * r + 4) continue
      if (dot(x - 1, y) && dot(x + 1, y) && dot(x, y - 1) && dot(x, y + 1)) continue
      const z = x * x + y * y
      n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sz += z; sxz += x * z; syz += y * z
    }
    if (n < 40) return [hx, hy, hr]
    // Solve [sxx sxy sx; sxy syy sy; sx sy n] [D E F] = -[sxz syz sz] (Cramer).
    const det3 = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6])
    const A = [sxx, sxy, sx, sxy, syy, sy, sx, sy, n]
    const b = [-sxz, -syz, -sz]
    const col = (k) => A.map((v, j) => (j % 3 === k ? b[Math.floor(j / 3)] : v))
    const d = det3(A)
    const [D, E, F] = [0, 1, 2].map((k) => det3(col(k)) / d)
    const [fx, fy] = [-D / 2, -E / 2]
    return [fx / W, fy / Hp, (Math.sqrt(fx * fx + fy * fy - F) + 1) / W].map((v) => Math.round(v * 1e4) / 1e4)
  })
}

if (want('frame-holes')) {
  // Refits the holes of the recorded frame clip (the frame take ends with this).
  const holes = JSON.parse((await readFile('shots/frame-dot.js', 'utf8')).replace(/^window\.FRAME_HOLES = /, ''))
  const fitted = holes.map((p, i) => fitHoles(`clips/frame/${String(i).padStart(4, '0')}.jpg`, p))
  await writeFile('shots/frame-dot.js', `window.FRAME_HOLES = ${JSON.stringify(fitted)}\n`)
  console.log('frame holes', fitted[0], fitted[32], fitted.at(-1))
}

if (want('frame')) {
  // The new frame as one camera move, each frame rendered sharp at its region (camera.mjs), sound off:
  //
  //   0     deep inside the upper dot of a column of the countdown card, its rim far off screen; out
  //         until the rim cuts the picture, on until the column's two dots fill it (50)
  //   72    the upper one flips (the seconds tick)
  //   83    out to the whole page, which rests with a little zoom left; at 150 a tap on the header
  //         countdown resets its board
  //   316   in to the sound switch, which goes on at 392: the frame the earlier speaker shot had on
  //         the beat (comp.html, chapter 4)
  //
  // Which pair flips when is learnt first: 20 s of the card's dots, no pictures. The seconds' units
  // repeat every 10 s, so a pair that flipped at f and f + 10 s flips again 10 s later; the
  // recording starts so that this flip lands on FLIP. Where the dots sit in each opening frame goes
  // to shots/frame-dot.js, for the holes the terminal shows through.
  const [IN, FLIP, OUT, SPEAKER, TAP, SOUND_ON, FRAMES, PERIOD] = [[0, 50], 72, [83, 128], [316, 344], 150, 392, 470, 300]
  const VIEW = [360, 640]
  const { browser, page } = await session('/c/huettehuette/', { height: 640, ...LIGHT })
  const toggle = page.getByRole('button', { name: 'Ton' })
  if ((await toggle.getAttribute('aria-pressed')) === 'true') { await toggle.click(); await page.clock.runFor(500) }
  const sound = await toggle.boundingBox()
  const board = await clipOf(page, '[data-test="countdown"]')

  // One video frame on, as record() steps; then every dot of the card: centre, size and fill.
  let owed = 0
  const tick = async () => {
    owed += 1000 / 30
    const ms = Math.floor(owed)
    owed -= ms
    await page.clock.runFor(ms)
    await page.evaluate((d) => window.__seek(d), 1000 / 30)
  }
  const dots = () => page.evaluate(() => [...document.querySelectorAll('[data-test="countdown-card"] circle')]
    .map((c) => { const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width, c.getAttribute('fill')] }))
  const seen = []
  for (let n = 0; n < 2 * PERIOD; n++) { await tick(); seen.push(await dots()) }

  // Stacked pairs with a flip at f (and 10 s later), quiet for FLIP frames before both; the pair
  // nearest the card's middle wins.
  const flipsOf = (j) => seen.flatMap((s, n) => (n && s[j][3] !== seen[n - 1][j][3] ? [n] : []))
  const at = seen[0]
  const mid = at.reduce((s, [x, y]) => [s[0] + x / at.length, s[1] + y / at.length], [0, 0])
  const pairs = at.flatMap(([x, y, d], k) => {
    // The next dot straight below in the same board (the card has two boards, two rasters).
    const below = at
      .map(([x2, y2], j) => ({ j, dy: y2 - y, dx: Math.abs(x2 - x) }))
      .filter(({ dy, dx }) => dx < 1 && dy > 0 && dy < 2 * d)
      .sort((a, b) => a.dy - b.dy)[0]
    if (!below) return []
    const flips = [...flipsOf(k), ...flipsOf(below.j)]
    const quiet = (a, b) => !flips.some((n) => n >= a && n < b)
    const f = flips.find((n) => n >= FLIP && n < PERIOD && flips.some((m) => Math.abs(m - n - PERIOD) <= 1)
      && quiet(n - FLIP, n) && quiet(n + PERIOD - FLIP, n + PERIOD - 1))
    return f === undefined ? [] : [{ x, y: y + below.dy / 2, d, f, pitch: below.dy, dist: Math.hypot(x - mid[0], y - mid[1]) }]
  }).sort((a, b) => a.dist - b.dist)
  if (!pairs.length) throw new Error('frame: no dot pair flips on a steady beat')
  const { x, y, d, f, pitch } = pairs[0]
  for (let n = 0; n < f - FLIP; n++) await tick()

  // The camera's regions, and its path through them.
  const DOT = { x, y, w: d / 0.9 }
  const top = [x, y - pitch / 2]
  const DEEP = { x: top[0], y: top[1], w: d / 5 }
  const FULL = { x: 180, y: 320, w: 360 }
  const REST = { x: 180, y: 288, w: 324 }
  const spk = [sound.x + sound.width / 2, sound.y + sound.height / 2]
  const SPK = inside({ x: spk[0], y: spk[1], w: 150 }, VIEW)
  const SPK_END = inside({ x: spk[0], y: spk[1], w: 130 }, VIEW)
  const span = (i, [a, b]) => Math.min(1, Math.max(0, (i - a) / (b - a)))
  const camera = (i) => inside(
    i < IN[1] ? between(DEEP, DOT, top, easeInOut(span(i, IN)))
      : i < OUT[0] ? DOT
        : i < OUT[1] ? between(DOT, FULL, [x, y], easeInOut(span(i, OUT)))
          : i < SPEAKER[0] ? between(FULL, REST, [180, 320], span(i, [OUT[1], SPEAKER[0]]))
            : i < SPEAKER[1] ? between(REST, SPK, spk, easeInOut(span(i, SPEAKER)))
              : between(SPK, SPK_END, spk, span(i, [SPEAKER[1], FRAMES])), VIEW)

  // Every dot in the column picture, as [x, y] of the frame and r of its width.
  const h = H(DOT)
  const guesses = at
    .filter(([dx, dy, dd]) => Math.abs(dx - x) < DOT.w / 2 + dd / 2 && Math.abs(dy - y) < h / 2 + dd / 2)
    .map(([dx, dy, dd]) => [(dx - x) / DOT.w + 0.5, (dy - y) / h + 0.5, dd / 2 / DOT.w])

  await recordGuarded(page, 'frame', {
    clip: [0, 0, 360, 640], frames: FRAMES, camera,
    step: async (i) => {
      if (i === TAP) await page.mouse.click(board[0] + board[2] / 2, board[1] + board[3] / 2)
      if (i === SOUND_ON) await page.mouse.click(sound.x + sound.width / 2, sound.y + sound.height / 2)
    },
  })
  await browser.close()

  // The holes from the picture itself: zoomed this deep, the page snaps its layers a fraction of a
  // CSS px off what the DOM reports, enough for a dot's rim to peek past its hole.
  // Fitted on a column frame, in page px, then seen through the camera of every opening frame.
  const fitted = holesIn(`clips/frame/${String(IN[1] + 5).padStart(4, '0')}.jpg`, guesses)
    .map(([hx, hy, hr]) => [DOT.x + (hx - 0.5) * DOT.w, DOT.y + (hy - 0.5) * h, hr * DOT.w])
  const round = (v) => Math.round(v * 1e4) / 1e4
  const holes = Array.from({ length: FLIP }, (_, i) => {
    const r = camera(i)
    const predicted = fitted.map(([px, py, pr]) => [(px - r.x) / r.w + 0.5, (py - r.y) / H(r) + 0.5, pr / r.w].map(round))
    return fitHoles(`clips/frame/${String(i).padStart(4, '0')}.jpg`, predicted)
  })
  await writeFile('shots/frame-dot.js', `window.FRAME_HOLES = ${JSON.stringify(holes)}\n`)
  console.log('frame: pair', pairs[0], 'of', pairs.length, 'holes', holes[0], holes.at(-1))
}

if (want('speaker')) {
  // The sound switch going from off to on: only seen, it makes no sound itself.
  const { browser, page } = await session('/c/huettehuette/', { height: 640, settle: 6000, ...LIGHT })
  const toggle = page.getByRole('button', { name: 'Ton' })
  if ((await toggle.getAttribute('aria-pressed')) === 'true') { await toggle.click(); await page.clock.runFor(500) }
  const box = await toggle.boundingBox()
  await recordGuarded(page, 'speaker', {
    clip: [0, 0, 360, 120], frames: 150,
    step: async (i) => { if (i === 85) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2) },
  })
  await browser.close()
}

if (want('rangeln')) {
  // A real overtake in a full member row: five players (members of the community) tip a phase-two guess-hue round first, each
  // off by a different amount; then Fry, recorded, hits the target the lab returned and takes the
  // closest award past all of them. Same as "Spieler wechseln" in the lab, one context each.
  const seed = 8000 + Math.floor(Math.random() * 1000)
  const path = `/c/huettehuette/lab/guess-hue?seed=${seed}&phase=TWO`
  const hold = async (page) => {
    const b = await page.getByRole('button', { name: /Tipp bestätigen/ }).boundingBox()
    return [b.x + b.width / 2, b.y + b.height / 2]
  }

  let round
  for (const [name, off] of [['Bender', 40], ['Turanga Leela', 25], ['amy', 70], ['Prof Farnsworth', 110], ['Scruffy', 160]]) {
    const other = await open({ scale: 1 })
    await other.page.setViewportSize({ width: 360, height: 1100 })
    await login(other.page, name)
    const answer = other.page.waitForResponse((r) => r.url().includes('/guess-hue/guess') && r.request().method() === 'POST')
    await other.page.goto(BASE + path)
    await other.page.waitForTimeout(2500)
    await other.page.locator('[aria-label="Farbton"]').first().focus()
    for (let k = 0; k < off; k++) await other.page.keyboard.press('ArrowRight')
    await other.page.mouse.move(...(await hold(other.page)))
    await other.page.mouse.down()
    await other.page.waitForTimeout(3000)
    await other.page.mouse.up()
    round = await (await answer).json()
    await other.browser.close()
  }
  const { payload, solution } = round

  const { browser, context, page } = await open({ scale: Number(process.env.SCALE ?? 6), theme: 'light' })
  await page.setViewportSize({ width: 360, height: 1100 })
  await login(page, 'Fry')
  await prepare(context)
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 5000))
  await page.goto(BASE + path)
  await page.waitForTimeout(1500)
  await page.clock.runFor(3000)
  await page.waitForTimeout(800)
  // One key = 1°, from the round's start hue; turned while recording, so the wheel moves.
  const turn = Math.round((((solution.targetHue - payload.initHue) % 360) + 360) % 360)
  await page.locator('[aria-label="Farbton"]').first().focus()
  const disc = await hold(page)
  // The whole first screen: member row, the game's header, its text and the wheel.
  await recordGuarded(page, 'rangeln', {
    clip: [0, 0, 360, 640], frames: 420,
    step: async (i) => {
      if (i >= 10 && i < 70) for (let k = Math.floor(((i - 10) * turn) / 60); k < Math.floor(((i - 9) * turn) / 60); k++) await page.keyboard.press('ArrowRight')
      if (i === 80) { await page.mouse.move(...disc); await page.mouse.down() }
      if (i === 160) await page.mouse.up()
    },
  })
  await browser.close()
}

if (want('deduster')) {
  // Seed 8 draws the group photo (pool image 52 of 73, local pool). Played perfectly in virtual
  // time without screenshots until a fifth of the tiles are off; then recorded, game card uncropped.
  const { browser, page } = await lab('deduster', { seed: 8, height: 1100, ...LIGHT })
  const cells = await page.locator('[data-test="deduster-cell"]').count()
  const revealed = () => page.evaluate(() => [...document.querySelectorAll('[data-test="deduster-cell"]')].flatMap((c, i) => (c.classList.contains('opacity-0') ? [i] : [])))
  // The tile's own box, measured per tap: the field moves once the cover is gone.
  const tap = async (i) => {
    const b = await page.locator('[data-test="deduster-cell"]').nth(i).boundingBox()
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
  }

  // Rules and the box below them collapsed: the field and the photo carry the shot.
  const open = page.locator('[data-test="info-box-toggle"][aria-expanded="true"]')
  for (let k = 0; k < 5 && (await open.count()); k++) await open.first().click()

  // One ripple per tap: a finished ripple lingers a frame in its base style (opaque, unshifted, so a
  // disc beside the tile) until onfinish removes it. Invisible base style; the animation still shows.
  await page.addStyleTag({ content: '[data-test="deduster-field"] > span.rounded-full { opacity: 0 }' })

  const start = page.locator('[data-test="hold-button"]')
  const sb = await start.boundingBox()
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2)
  await page.mouse.down()
  for (let t = 0; t < 8000 && (await start.count()); t += 100) await page.clock.runFor(100)
  await page.mouse.up()

  // A newly fallen tile is answered 250 ms later: a human reaction, inside any beat.
  const seen = new Set()
  let due = null
  const answer = async (ms) => {
    const now = await revealed()
    const fresh = now.find((i) => !seen.has(i))
    if (fresh !== undefined) { now.forEach((i) => seen.add(i)); due = { tile: fresh, left: 250 } }
    if (due && (due.left -= ms) <= 0) { await tap(due.tile); due = null }
  }
  while (seen.size < Math.round(cells / 5)) {
    await page.clock.runFor(50)
    // Walk animations along too, or every tap's ripple stays frozen on the photo.
    await page.evaluate((d) => window.__seek(d), 50)
    await answer(50)
  }
  console.log('deduster: fast-forwarded to', seen.size, 'of', cells)

  // From the game header down to the collapsed boxes; the lab's own controls below stay out.
  const [, top] = await clipOf(page, '[data-test="game-header"]')
  const [, boxY, , boxH] = await clipOf(page, '[data-test="info-box"] >> nth=-1')
  await recordGuarded(page, 'deduster', { clip: [0, top, 360, Math.ceil(boxY + boxH + 14 - top)], frames: 210, step: () => answer(1000 / 30) })
  await browser.close()
}

const PHASE_TWO = ['deduster', 'guess-hue', 'mix-color', 'song-snippet', 'turn-pipes']

if (want('posters')) {
  // One still per game: the round poster the lab stands in front of a fresh round (?ramp=1); for a
  // few games also the phase-two poster, which comes in another colour (poster2-<id>).
  await mkdir('shots', { recursive: true })
  const takes = [...GAMES.map((id) => [id, 'ONE']), ...PHASE_TWO.map((id) => [id, 'TWO'])]
  for (const [id, phase] of takes) {
    const { browser, page } = await session(`/c/huettehuette/lab/${id}?seed=${3000 + GAMES.indexOf(id)}&phase=${phase}&ramp=1`, { height: 1100, ...LIGHT })
    // The whole poster, uncropped.
    const clip = await clipOf(page, '[data-test="ramp-poster"]')
    await assertNoName(page, clip)
    const file = `shots/poster${phase === 'TWO' ? '2' : ''}-${id}.png`
    await page.screenshot({ path: file, clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } })
    console.log(file)
    await browser.close()
  }
  // Then: python3 poster-focus.py > shots/posters.js (shape and name band of each).
}

if (want('reprise')) {
  // The community page coming up again at its own pace: flip-dots and avatars in motion.
  const { browser, page } = await session('/c/huettehuette/', { height: 640, settle: 0, ...LIGHT })
  await recordGuarded(page, 'reprise', { clip: [0, 0, 360, 640], frames: 300, slow: 1.4 })
  await browser.close()
}

if (want('headers')) {
  // One still per game: the header bar only, round number and name. Nothing below it.
  await mkdir('shots', { recursive: true })
  for (const id of GAMES) {
    const { browser, page } = await lab(id, { height: 640, ...LIGHT })
    // Some games load longer before the header clock shows (song-snippet fetches audio first).
    for (let k = 0; k < 20 && !(await page.locator('[data-test="game-header-clock"]').count()); k++) {
      await page.clock.runFor(500)
      await page.waitForTimeout(250)
    }
    const clip = await headerBar(page)
    await assertNoName(page, clip)
    await page.screenshot({ path: `shots/header-${id}.png`, clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } })
    console.log('header', id)
    await browser.close()
  }
}

if (want('echo-wave')) {
  // Close-up of the sonar field: one ping, the wave runs out. The gag is timed to it in the cut.
  const { browser, page } = await lab('echo-locate', { height: 900, ...LIGHT })
  const clip = await clipOf(page, 'canvas[aria-label="Sonarfeld"]')
  await recordGuarded(page, 'echo-wave', {
    clip, frames: 120,
    step: async (i) => { if (i === 6) await page.mouse.click(clip[0] + clip[2] * 0.42, clip[1] + clip[3] * 0.45) },
  })
  await browser.close()
}
