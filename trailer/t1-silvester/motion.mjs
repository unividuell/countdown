// Records trailer 1's clips from the local app, light. recordGuarded checks every clip for the name.
//   cd t1-silvester && SCALE=6 node motion.mjs            -> all
//   cd t1-silvester && SCALE=2 node motion.mjs deduster   -> only these, quick look
import { mkdir } from 'node:fs/promises'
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
  // The community page coming up: flip-dot board, avatars flying in. Slowed down 2.5x, as v5's boot.
  const { browser, page } = await session('/c/huettehuette/', { height: 640, settle: 0, ...LIGHT })
  await recordGuarded(page, 'frame', { clip: [0, 0, 360, 640], frames: 400, slow: 2.5 })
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
  // A real overtake: Bender tips first on a phase-two guess-hue round and leads provisionally;
  // then Fry, recorded, hits the target the lab returned to Bender and takes the closest award.
  // The member row moves Fry past Bender. Same as "Spieler wechseln" in the lab, one context each.
  const seed = 8000 + Math.floor(Math.random() * 1000)
  const path = `/c/huettehuette/lab/guess-hue?seed=${seed}&phase=TWO`
  const tip = async (page) => {
    const hold = page.getByRole('button', { name: /Tipp bestätigen/ })
    const b = await hold.boundingBox()
    return [b.x + b.width / 2, b.y + b.height / 2]
  }

  const first = await open({ scale: 1 })
  await first.page.setViewportSize({ width: 360, height: 1100 })
  await login(first.page, 'Bender')
  const answer = first.page.waitForResponse((r) => r.url().includes('/guess-hue/guess') && r.request().method() === 'POST')
  await first.page.goto(BASE + path)
  await first.page.waitForTimeout(2500)
  await first.page.locator('[aria-label="Farbton"]').first().focus()
  for (let k = 0; k < 40; k++) await first.page.keyboard.press('ArrowRight')
  await first.page.mouse.move(...(await tip(first.page)))
  await first.page.mouse.down()
  await first.page.waitForTimeout(3000)
  await first.page.mouse.up()
  const { payload, solution } = await (await answer).json()
  await first.browser.close()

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
  // One key = 1°, from the round's start hue.
  const turn = Math.round((((solution.targetHue - payload.initHue) % 360) + 360) % 360)
  await page.locator('[aria-label="Farbton"]').first().focus()
  for (let k = 0; k < Math.floor(turn / 10); k++) await page.keyboard.press('PageUp')
  for (let k = 0; k < turn % 10; k++) await page.keyboard.press('ArrowRight')
  await page.clock.runFor(500)
  const disc = await tip(page)
  // Header, member row and the game's name bar; the puzzle text below it is game content.
  await recordGuarded(page, 'rangeln', {
    clip: [0, 0, 360, 275], frames: 420,
    step: async (i) => {
      if (i === 20) { await page.mouse.move(...disc); await page.mouse.down() }
      if (i === 100) await page.mouse.up()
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

  const [, top] = await clipOf(page, '[data-test="game-header"]')
  await recordGuarded(page, 'deduster', { clip: [0, top, 360, 640], frames: 150, step: () => answer(1000 / 30) })
  await browser.close()
}

if (want('posters')) {
  // One still per game: the round poster the lab stands in front of a fresh round (?ramp=1).
  await mkdir('shots', { recursive: true })
  for (const id of GAMES) {
    const { browser, page } = await session(`/c/huettehuette/lab/${id}?seed=${3000 + GAMES.indexOf(id)}&ramp=1`, { height: 1100, ...LIGHT })
    // The whole poster, uncropped.
    const clip = await clipOf(page, '[data-test="ramp-poster"]')
    await assertNoName(page, clip)
    await page.screenshot({ path: `shots/poster-${id}.png`, clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } })
    console.log('poster', id)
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
