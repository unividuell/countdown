// Captures the stills the trailer is cut from: tight clips at 8x, so a close-up stays sharp.
import { open, BASE } from '../lib.mjs'

const only = process.argv.slice(2)
const want = (name) => only.length === 0 || only.includes(name)

const { browser, page } = await open({ scale: 8, state: 'state.json' })
await page.setViewportSize({ width: 360, height: 1100 })

const shot = (name, clip) => page.screenshot({ path: `shots/${name}.png`, clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } })
const lab = async (game) => { await page.goto(`${BASE}/c/huettehuette/lab/${game}`); await page.waitForTimeout(3500) }

if (want('home')) {
  // Paused fake clock: exactly one second between stills, however long a screenshot takes.
  await page.setViewportSize({ width: 360, height: 640 })
  await page.clock.install()
  await page.goto(BASE + '/c/huettehuette/')
  await page.waitForTimeout(1500)
  await page.clock.runFor(6000)
  // Half past a second: every still sits between two ticks, clear of the digit transition.
  await page.clock.pauseAt(new Date(Math.floor(Date.now() / 1000) * 1000 + 60_500))
  await page.clock.runFor(2000)
  await page.waitForTimeout(1000)
  await shot('home-full', [0, 0, 360, 640])
  for (let i = 0; i < 12; i++) {
    await shot(`tick-${i}`, [0, 240, 360, 350])
    await page.clock.runFor(1000)
    await page.waitForTimeout(700)
  }
  await page.clock.resume()
  await page.setViewportSize({ width: 360, height: 1100 })
}

if (want('hue')) {
  await lab('guess-hue')
  const slider = page.locator('[aria-label="Farbton"]').first()
  await slider.focus()
  for (let i = 0; i < 6; i++) {
    await shot(`hue-${i}`, [8, 541, 344, 344])
    for (let k = 0; k < 9; k++) await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(250)
  }
}

if (want('song')) { await lab('song-snippet'); await shot('song', [0, 440, 360, 260]) }
if (want('map')) { await lab('spot-object'); await page.waitForTimeout(2500); await shot('map', [0, 345, 360, 540]) }
if (want('start')) { await lab('deduster'); await shot('start', [40, 300, 280, 250]) }
if (want('paint')) { await lab('paint-ratio'); await shot('paint', [16, 289, 328, 246]) }

if (want('blocks')) {
  await lab('copy-blocks')
  await shot('blocks-template', [45, 791, 270, 374])
  await shot('blocks-palette', [20, 715, 320, 64])
  await shot('blocks-build', [0, 273, 360, 440])
}

if (want('echo')) {
  await lab('echo-locate')
  await shot('echo-0', [16, 289, 328, 328])
  await page.mouse.click(120, 420)
  for (let i = 1; i <= 4; i++) { await shot(`echo-${i}`, [16, 289, 328, 328]) }
}

if (want('pipes')) {
  await lab('turn-pipes')
  await shot('pipes-0', [0, 281, 360, 360])
  let n = 1
  for (const tile of [28, 29, 28, 37, 29]) {
    await page.locator(`button[aria-label="Kachel ${tile}"]`).click()
    await page.waitForTimeout(450)
    await shot(`pipes-${n++}`, [0, 281, 360, 360])
  }
}

await browser.close()
