// Records old games from the original stack running locally (the user prepares each round there)
// for the farewell's beats. Signs in through the auth emulator's account picker; the emulator
// banner and the Nuxt devtools button are hidden.
//   cd t1-silvester && SCALE=6 node capture-old.mjs old-game-1
import { open, clipOf } from '../lib.mjs'
import { prepare, record } from '../record.mjs'

const URL = 'http://localhost:5002/'
const SCALE = Number(process.env.SCALE ?? 6)
const want = (name) => process.argv.includes(name)

// Signed in, clock paused, the active round card from its title down.
async function oldRound(account) {
  const { browser, context, page } = await open({ scale: SCALE, theme: 'light' })
  await page.setViewportSize({ width: 360, height: 1200 })
  await prepare(context)
  await page.goto(URL)
  await page.waitForTimeout(5000)

  // The login arrow left of the member row opens the emulator's account picker. Real time for the
  // sign-in; the clock is paused afterwards, so the countdown ticks frame by frame.
  const picker = context.waitForEvent('page')
  await page.mouse.click(34, 93)
  const pick = await picker
  await pick.getByText(account).click()
  await page.waitForTimeout(5000)
  // Abort rather than record a logged-out round (its overlay hides the game).
  await page.getByText('Sign-in to play').waitFor({ state: 'hidden', timeout: 15000 })
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 2000))
  await page.clock.runFor(2000)
  await page.addStyleTag({ content: '.firebase-emulator-warning, #nuxt-devtools-container { display: none !important }' })
  await page.waitForTimeout(500)

  const [, top] = await clipOf(page, 'text=/^\\d+: /')
  return { browser, page, top }
}

if (want('old-game-1')) {
  // Farbausmalung (guess-hue's ancestor): the wheel turns a third of the way round, by keyboard
  // (1° a key; a drag would only jump to the pointer's angle).
  const { browser, page, top } = await oldRound('bender@github.com')
  const [, y, , h] = await clipOf(page, '.rcp__rotator')
  await page.locator('.rcp').focus()
  await record(page, 'old-game-1', {
    clip: [0, top - 10, 360, Math.ceil(y + h + 10 - (top - 10))], frames: 120,
    step: async (i) => { if (i > 8 && i <= 68) for (let k = 0; k < 2; k++) await page.keyboard.press('ArrowLeft') },
  })
  await browser.close()
}

if (want('old-game-2')) {
  // Puzzle Schussel (deduster's ancestor in spirit): START held, then each piece goes to the puzzle
  // its image comes from (the puzzle's id is in the piece's URL), one every ~0.6 s. Failing is fine.
  const { browser, page, top } = await oldRound('bender@github.com')
  const pieces = () => page.evaluate(() => [...document.querySelectorAll('img')].filter((e) => /puzzle-scramble/.test(e.src))
    .map((e) => { const r = e.getBoundingClientRect(); return { id: e.src.split('/').slice(-3, -2)[0], x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height } }))
  const start = await pieces()
  const [a, b] = [start[0], start[start.length - 1]]
  const s = await clipOf(page, 'text=START')
  await record(page, 'old-game-2', {
    clip: [0, top - 10, 360, Math.ceil(b.y + 2 * b.h + 30 - (top - 10))], frames: 120,
    step: async (i) => {
      if (i === 6) { await page.mouse.move(s[0] + s[2] / 2, s[1] + s[3] / 2); await page.mouse.down() }
      if (i === 30) await page.mouse.up()
      if (i >= 40 && (i - 40) % 18 === 0) {
        // The piece on offer sits between the two puzzles.
        const offer = (await pieces()).find((p) => p.y > a.y + a.h && p.y < b.y - b.h / 2)
        if (offer) await page.mouse.click(offer.id === a.id ? a.x : b.x, offer.id === a.id ? a.y : b.y)
      }
    },
  })
  await browser.close()
}

if (want('old-game-3')) {
  // Musterung (find-pattern's ancestor): the marker hops across the field, four taps, the pattern
  // to find below it.
  const { browser, page, top } = await oldRound('bender@github.com')
  const [fx, fy, fw, fh] = await clipOf(page, 'canvas >> nth=0')
  const [, py, , ph] = await clipOf(page, 'canvas >> nth=1')
  const taps = { 15: [0.3, 0.25], 40: [0.7, 0.45], 65: [0.45, 0.7], 90: [0.6, 0.35] }
  await record(page, 'old-game-3', {
    clip: [0, top - 10, 360, Math.ceil(py + ph + 20 - (top - 10))], frames: 120,
    step: async (i) => { if (taps[i]) await page.mouse.click(fx + taps[i][0] * fw, fy + taps[i][1] * fh) },
  })
  await browser.close()
}
