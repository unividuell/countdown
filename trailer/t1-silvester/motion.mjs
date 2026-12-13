// Records trailer 1's clips from the local app, light. recordGuarded checks every clip for the name.
//   cd t1-silvester && SCALE=6 node motion.mjs            -> all
//   cd t1-silvester && SCALE=2 node motion.mjs deduster   -> only these, quick look
import { mkdir, writeFile } from 'node:fs/promises'
import { open, login, BASE, session, lab, clipOf, assertNoName, recordGuarded } from '../lib.mjs'
import { prepare } from '../record.mjs'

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

if (want('frame')) {
  // The new frame at rest (the fly-in is saved for the reprise), sound off as before the switch.
  // The cut starts zoomed into one lit dot in the middle of the countdown card; its place goes to
  // shots/frame-dot.js. Once the camera is out, a tap on the header countdown switches its base unit
  // and the flip-dot board resets in full.
  const { browser, page } = await session('/c/huettehuette/', { height: 640, ...LIGHT })
  const toggle = page.getByRole('button', { name: 'Ton' })
  if ((await toggle.getAttribute('aria-pressed')) === 'true') { await toggle.click(); await page.clock.runFor(500) }
  const dot = await page.evaluate(() => {
    const card = document.querySelector('[data-test="countdown-card"]').getBoundingClientRect()
    const [cx, cy] = [card.x + card.width / 2, card.y + card.height / 2]
    const lit = [...document.querySelectorAll('[data-test="countdown-card"] circle')]
      .map((c) => ({ r: c.getBoundingClientRect(), fill: c.getAttribute('fill') }))
      .filter(({ fill }) => /^#f/i.test(fill ?? ''))
      .sort((a, b) => Math.hypot(a.r.x - cx, a.r.y - cy) - Math.hypot(b.r.x - cx, b.r.y - cy))[0].r
    return { cx: (lit.x + lit.width / 2) / 360, cy: (lit.y + lit.height / 2) / 640, w: lit.width / 360 }
  })
  await writeFile('shots/frame-dot.js', `window.FRAME_DOT = ${JSON.stringify(dot)}\n`)
  const board = await clipOf(page, '[data-test="countdown"]')
  await recordGuarded(page, 'frame', {
    clip: [0, 0, 360, 640], frames: 340,
    step: async (i) => { if (i === 60) await page.mouse.click(board[0] + board[2] / 2, board[1] + board[3] / 2) },
  })
  await browser.close()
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
