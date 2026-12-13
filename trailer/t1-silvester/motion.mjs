// Records trailer 1's clips from the local app, light. Every clip passes assertNoName first.
//   cd t1-silvester && SCALE=6 node motion.mjs            -> all
//   cd t1-silvester && SCALE=2 node motion.mjs deduster   -> only these, quick look
import { mkdir } from 'node:fs/promises'
import { open, login, BASE, session, lab, clipOf, assertNoName } from '../lib.mjs'
import { record } from '../record.mjs'

const only = process.argv.slice(2)
const want = (name) => only.length === 0 || only.includes(name)
const LIGHT = { theme: 'light' }

// All 14 games by ID, as in docs/superpowers/game-names.md.
const GAMES = ['copy-blocks', 'deduster', 'echo-locate', 'find-pattern', 'guess-hue', 'match-scale', 'mix-color',
  'paint-ratio', 'place-patch', 'push-luck', 'song-snippet', 'spot-object', 'stack-floor', 'turn-pipes']

async function guarded(page, name, opts) {
  await assertNoName(page, opts.clip)
  await record(page, name, opts)
}

// The game header bar on a lab page: round number, name, clock. Full width.
async function headerBar(page) {
  const [, y, , h] = await clipOf(page, '[data-test="game-header"]')
  return [0, y, 360, h]
}

if (want('frame')) {
  // The community page coming up: flip-dot board, avatars flying in. Slowed down 2.5x, as v5's boot.
  const { browser, page } = await session('/c/huettehuette/', { height: 640, settle: 0, ...LIGHT })
  await guarded(page, 'frame', { clip: [0, 0, 360, 640], frames: 400, slow: 2.5 })
  await browser.close()
}

if (want('speaker')) {
  // The sound switch going from off to on: only seen, it makes no sound itself.
  const { browser, page } = await session('/c/huettehuette/', { height: 640, settle: 6000, ...LIGHT })
  const toggle = page.getByRole('button', { name: 'Ton' })
  if ((await toggle.getAttribute('aria-pressed')) === 'true') { await toggle.click(); await page.clock.runFor(500) }
  const box = await toggle.boundingBox()
  await guarded(page, 'speaker', {
    clip: [0, 0, 360, 120], frames: 90,
    step: async (i) => { if (i === 30) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2) },
  })
  await browser.close()
}

if (want('rangeln')) {
  // The others tip first on one guess-hue seed; Bender's tip comes last, on camera, and the reveal
  // that follows moves the standings: the member row rearranges.
  const seed = 5200 + Math.floor(Math.random() * 1000)
  const path = `/c/huettehuette/lab/guess-hue?seed=${seed}`
  const others = { Fry: 14, 'Turanga Leela': 3, 'Prof Farnsworth': 30, amy: 52, Scruffy: 8 }
  for (const [name, presses] of Object.entries(others)) {
    const { browser, page } = await open({ scale: 1 })
    await page.setViewportSize({ width: 360, height: 1100 })
    await login(page, name)
    await page.goto(BASE + path)
    await page.waitForTimeout(2500)
    await page.locator('[aria-label="Farbton"]').first().focus()
    for (let k = 0; k < presses; k++) await page.keyboard.press('ArrowRight')
    const hold = page.getByRole('button', { name: /Tipp bestätigen/ })
    const b = await hold.boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(3000)
    await page.mouse.up()
    await page.waitForTimeout(800)
    await browser.close()
  }

  const { browser, page } = await session(path, LIGHT)
  const wheel = await page.locator('[aria-label="Farbton"]').first().boundingBox()
  const centre = [wheel.x + wheel.width / 2, wheel.y + wheel.height / 2]
  const ring = (deg) => [centre[0] + wheel.width * 0.445 * Math.cos((deg * Math.PI) / 180), centre[1] + wheel.width * 0.445 * Math.sin((deg * Math.PI) / 180)]
  // Only the header with the member row: the wheel and the description stay out of the picture.
  await guarded(page, 'rangeln', {
    clip: [0, 0, 360, 230], frames: 420,
    step: async (i) => {
      if (i === 3) { await page.mouse.move(...ring(-120)); await page.mouse.down() }
      if (i > 3 && i <= 40) await page.mouse.move(...ring(-120 + (i - 3) * 1.4))
      if (i === 42) await page.mouse.up()
      if (i === 50) { await page.mouse.move(...centre); await page.mouse.down() }
      if (i === 125) await page.mouse.up()
    },
  })
  await browser.close()
}

if (want('deduster')) {
  // Seed 8 draws the group photo (pool image 52 of 73, local pool). The run is played perfectly in
  // virtual time without screenshots until three tiles are left; those three are recorded.
  const { browser, page } = await lab('deduster', { seed: 8, height: 900, ...LIGHT })
  const field = await page.locator('[data-test="deduster-field"]').boundingBox()
  const cells = await page.locator('[data-test="deduster-cell"]').count()
  const cols = await page.evaluate(() => getComputedStyle(document.querySelector('[data-test="deduster-field"] .grid')).gridTemplateColumns.split(' ').length)
  const rows = cells / cols
  const revealed = () => page.evaluate(() => [...document.querySelectorAll('[data-test="deduster-cell"]')].flatMap((c, i) => (c.classList.contains('opacity-0') ? [i] : [])))
  const tap = (i) => page.mouse.click(field.x + ((i % cols) + 0.5) * (field.width / cols), field.y + (Math.floor(i / cols) + 0.5) * (field.height / rows))

  // Hold START until the cover is gone.
  const start = page.locator('[data-test="hold-button"]')
  const sb = await start.boundingBox()
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2)
  await page.mouse.down()
  for (let t = 0; t < 8000 && (await start.count()); t += 100) await page.clock.runFor(100)
  await page.mouse.up()

  // A newly fallen tile is answered 250 ms later: a human reaction, inside any beat.
  const seen = new Set()
  let due = null
  const tick = async (ms) => {
    await page.clock.runFor(ms)
    // Walk CSS/WAAPI animations along too, or every tap's ripple stays frozen on the photo.
    await page.evaluate((d) => window.__seek(d), ms)
    const now = await revealed()
    const fresh = now.find((i) => !seen.has(i))
    if (fresh !== undefined) { now.forEach((i) => seen.add(i)); due = { tile: fresh, left: 250 } }
    if (due && (due.left -= ms) <= 0) { await tap(due.tile); due = null }
  }
  while (seen.size < cells - 3) await tick(50)
  console.log('deduster: fast-forwarded to', seen.size, 'of', cells)

  await guarded(page, 'deduster', {
    clip: [0, field.y, 360, field.height], frames: 150,
    step: async () => { const now = await revealed(); const fresh = now.find((i) => !seen.has(i)); if (fresh !== undefined) { now.forEach((i) => seen.add(i)); due = { tile: fresh, left: 250 } } if (due && (due.left -= 1000 / 30) <= 0) { await tap(due.tile); due = null } },
  })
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
  await guarded(page, 'echo-wave', {
    clip, frames: 120,
    step: async (i) => { if (i === 6) await page.mouse.click(clip[0] + clip[2] * 0.42, clip[1] + clip[3] * 0.45) },
  })
  await browser.close()
}
