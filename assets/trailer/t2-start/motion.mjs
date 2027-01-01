// Records the moving clips. SCALE=2 for a quick look, default 6 for the cut.
//   node motion.mjs            -> all clips
//   node motion.mjs echo hue   -> only these
import { session as openSession, lab as openLab, clipOf } from '../lib.mjs'
import { record } from '../record.mjs'

// Every info box folded: text over the app stays out of trailer 2 (CONCEPT.md).
const session = (path, opts) => openSession(path, { fold: true, ...opts })
const lab = (game, opts) => openLab(game, { fold: true, ...opts })

const only = process.argv.slice(2)
const want = (name) => only.length === 0 || only.includes(name)

// The hue wheel: its box, its centre, and a point on the ring at an angle.
async function wheel(page) {
  const box = await page.locator('[aria-label="Farbton"]').first().boundingBox()
  const centre = [box.x + box.width / 2, box.y + box.height / 2]
  const r = box.width * 0.445
  const at = (deg) => [centre[0] + r * Math.cos((deg * Math.PI) / 180), centre[1] + r * Math.sin((deg * Math.PI) / 180)]
  return { box, centre, at }
}

if (want('boot')) {
  // Flip-dot board waking up, avatars flying in. Slowed down 2.5x.
  const { browser, page } = await session('/c/huettehuette/', { height: 640, settle: 0 })
  await record(page, 'boot', { clip: [0, 0, 360, 640], frames: 200, slow: 2.5 })
  await browser.close()
}

if (want('tick')) {
  // The countdown card sits under the round card now: a tall viewport keeps it on screen.
  const { browser, page } = await session('/c/huettehuette/', { height: 1400, settle: 6000 })
  await record(page, 'tick', { clip: await clipOf(page, '[data-test="countdown-card"]', 0, { dy: -8, h: 340 }), frames: 150 })
  await browser.close()
}

if (want('echo')) {
  const { browser, page } = await lab('echo-locate')
  const clip = await clipOf(page, 'canvas[aria-label="Sonarfeld"]')
  await record(page, 'echo', {
    clip, frames: 150, slow: 1.5,
    step: async (i) => {
      if (i === 5) await page.mouse.click(clip[0] + 104, clip[1] + 131)
      if (i === 75) await page.mouse.click(clip[0] + 234, clip[1] + 231)
    },
  })
  await browser.close()
}

if (want('pipes')) {
  const { browser, page } = await lab('turn-pipes')
  const taps = [28, 29, 37, 36, 28, 21, 30, 29, 38, 37]
  const tiles = await page.locator('button[aria-label^="Kachel "]').count()
  await record(page, 'pipes', {
    clip: await clipOf(page, 'button[aria-label="Kachel 1"]', 0, { h: 360 }).then(([, y, , hh]) => [0, y, 360, hh]), frames: 110,
    step: async (i) => {
      if (i % 10 === 4 && taps[(i - 4) / 10] !== undefined)
        // A seed may draw a smaller board: wrap the tile number into it.
        await page.locator(`button[aria-label="Kachel ${((taps[(i - 4) / 10] - 1) % tiles) + 1}"]`).click()
    },
  })
  await browser.close()
}

if (want('water')) {
  // The solution's water through every pipe (reviewed exception: a random lab board spoils
  // nothing). Handed in off camera; in the results, the own name again lets go of the tip and the
  // solution fills the board. Only the board is in the picture, not the table under it.
  const { browser, page } = await lab('turn-pipes')
  const hold = page.getByRole('button', { name: /Wasser marsch/ })
  const box = await hold.boundingBox()
  const clip = await clipOf(page, 'button[aria-label="Kachel 1"]', 0, { h: 360 }).then(([, y, , hh]) => [0, y, 360, hh])
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.clock.runFor(3000)
  await page.mouse.up()
  for (let k = 0; k < 20; k++) { await page.clock.runFor(500); await page.waitForTimeout(100) }
  const me = page.getByRole('button', { name: 'Bender' }).first()
  await record(page, 'water', {
    clip, frames: 150,
    step: async (i) => { if (i === 4) await me.click() },
  })
  await browser.close()
}

if (want('hue')) {
  const { browser, page } = await lab('guess-hue')
  const { at, box } = await wheel(page)
  await record(page, 'hue', {
    clip: [box.x - 8, box.y - 8, box.width + 16, box.height + 16], frames: 130,
    step: async (i) => {
      const deg = -120 + i * 2.2
      if (i === 2) { await page.mouse.move(...at(deg)); await page.mouse.down() }
      if (i > 2) await page.mouse.move(...at(deg))
    },
  })
  await page.mouse.up()
  await browser.close()
}

if (want('paint')) {
  const { browser, page } = await lab('paint-ratio')
  // A widening spiral from the canvas centre.
  // Constant pen speed, turns 22px apart, so the stroke stays a line instead of a blob.
  const at = (i) => {
    const a = 2.6 * Math.sqrt(i), r = 3.6 * a
    return [180 + r * 1.2 * Math.cos(a), 412 + r * Math.sin(a)]
  }
  await page.getByRole('button', { name: 'Pinsel mittel' }).click()
  await record(page, 'paint', {
    clip: await clipOf(page, 'main canvas'), frames: 120,
    step: async (i) => {
      if (i === 8) { await page.mouse.move(...at(0)); await page.mouse.down() }
      if (i > 8) await page.mouse.move(...at(i - 8))
    },
  })
  await page.mouse.up()
  await browser.close()
}

if (want('blocks')) {
  const { browser, page } = await lab('copy-blocks', { settle: 4000 })
  const tpl = await page.locator('main canvas').nth(1).boundingBox()
  await record(page, 'blocks', {
    clip: [tpl.x, tpl.y, tpl.width, tpl.height], frames: 120,
    step: async (i) => {
      if (i === 2) { await page.mouse.move(tpl.x + 65, tpl.y + 207); await page.mouse.down() }
      if (i > 2) await page.mouse.move(tpl.x + 65 + (i - 2) * 1.6, tpl.y + 207 - Math.sin(i / 20) * 14)
    },
  })
  await page.mouse.up()
  await browser.close()
}

if (want('build')) {
  const { browser, page } = await lab('copy-blocks', { settle: 4000 })
  const spots = [[150, 600], [180, 615], [210, 600], [180, 585], [180, 570], [150, 575], [215, 570], [180, 545]]
  const tools = ['Ziegel', 'Laub', 'Erde']
  await record(page, 'build', {
    clip: await clipOf(page, 'main canvas', 0, { h: 440 }), frames: 110,
    step: async (i) => {
      const k = (i - 6) / 12
      if (i >= 6 && Number.isInteger(k) && spots[k]) {
        await page.getByRole('button', { name: tools[k % tools.length], exact: true }).click()
        await page.mouse.click(...spots[k])
      }
    },
  })
  await browser.close()
}

if (want('dust')) {
  const { browser, page } = await lab('deduster')
  // START is a held count-in now; then a tile falls on every beat and must be hit before the next,
  // or the run ends into the photo. Each fallen tile is tapped a few frames after it falls.
  const b = await page.getByRole('button', { name: 'START' }).boundingBox()
  const field = await page.locator('[data-test="deduster-field"]').boundingBox()
  const tapped = new Set()
  await record(page, 'dust', {
    clip: [field.x, field.y, field.width, field.height], frames: 420,
    step: async (i) => {
      if (i === 4) { await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down() }
      if (i === 130) await page.mouse.up()
      if (i <= 130) return
      const fallen = await page.locator('[data-test="deduster-cell"]').evaluateAll((cells) =>
        cells.flatMap((c, k) => (c.classList.contains('opacity-0') ? [[k, ...(({ x, y, width, height }) => [x + width / 2, y + height / 2])(c.getBoundingClientRect())]] : [])))
      for (const [k, x, y] of fallen) if (!tapped.has(k)) { tapped.add(k); await page.mouse.click(x, y) }
    },
  })
  await browser.close()
}

if (want('song')) {
  const { browser, page } = await lab('song-snippet')
  await record(page, 'song', {
    clip: [0, 440, 360, 260], frames: 90,
    step: async (i) => { if (i === 10) await page.getByRole('button', { name: 'Abspielen' }).click() },
  })
  await browser.close()
}

if (want('mix')) {
  const { browser, page } = await lab('mix-color')
  const drops = ['Cyan', 'Cyan', 'Magenta', 'Cyan', 'Gelb', 'Weiß', 'Magenta', 'Cyan', 'Weiß', 'Gelb', 'Cyan', 'Schwarz']
  await record(page, 'mix', {
    clip: await clipOf(page, 'button[aria-label="Cyan"]', 0, { dy: -395, h: 470 }).then(([, y, , h]) => [0, y, 360, h]),
    frames: 150,
    step: async (i) => {
      const k = (i - 6) / 11
      if (i >= 6 && Number.isInteger(k) && drops[k]) await page.getByRole('button', { name: drops[k], exact: true }).click()
    },
  })
  await browser.close()
}

if (want('luck')) {
  const { browser, page } = await lab('push-luck')
  const button = page.locator('button[aria-label^="Drücken"]')
  const b = await button.boundingBox()
  await record(page, 'luck', {
    clip: [0, b.y - 70, 360, b.height + 140], frames: 240,
    step: async (i) => {
      if (i >= 8 && (i - 8) % 7 === 0 && (await button.count()) > 0 && (await button.isEnabled())) await button.click({ timeout: 500 }).catch(() => {})
    },
  })
  await browser.close()
}

if (want('stack')) {
  const { browser, page } = await lab('stack-floor')
  const start = page.getByRole('button', { name: 'START' })
  const b = await start.boundingBox()
  const at = [b.x + b.width / 2, b.y + b.height / 2]
  await record(page, 'stack', {
    // Ends before the run fails into the results.
    clip: [0, b.y - 200, 360, 520], frames: 340,
    step: async (i) => {
      if (i === 4) { await page.mouse.move(...at); await page.mouse.down() }
      // Three counted beats, then the run starts; release only after it has.
      if (i === 130) await page.mouse.up()
      if (i > 160 && (i - 160) % 24 === 0) await page.mouse.click(at[0], at[1])
    },
  })
  await browser.close()
}

if (want('pattern')) {
  // The marker hops across the field, cell by cell, as if searching.
  // A fixed seed: some draw a board so dark it reads as black on the dark card.
  const { browser, page } = await lab('find-pattern', { seed: 70290 })
  const cells = [20, 29, 38, 47, 46, 55, 64, 63, 72, 81]
  await record(page, 'pattern', {
    clip: await clipOf(page, 'button[aria-label="Zelle 1"]', 0, { h: 360 }).then(([, y, , h]) => [0, y - 6, 360, h]), frames: 110,
    step: async (i) => {
      const k = (i - 6) / 10
      if (i >= 6 && Number.isInteger(k) && cells[k]) await page.locator(`button[aria-label="Zelle ${cells[k]}"]`).click()
    },
  })
  await browser.close()
}

if (want('patch')) {
  // The stamp is dragged across the photo and settles, as if trying spots.
  const { browser, page } = await lab('place-patch')
  const f = await page.locator('[data-test="place-patch-field"]').boundingBox()
  const patch = await page.locator('[data-test="place-patch-slot"]').boundingBox()
  const at = (q) => [f.x + f.width * (0.3 + 0.4 * q + 0.08 * Math.sin(q * 7)), f.y + f.height * (0.35 + 0.3 * Math.sin(q * 3.2))]
  await record(page, 'patch', {
    clip: [0, f.y - 6, 360, patch.y + patch.height - f.y + 18], frames: 110,
    step: async (i) => {
      if (i === 6) { await page.mouse.move(...at(0)); await page.mouse.down() }
      if (i > 6 && i <= 80) await page.mouse.move(...at((i - 6) / 74))
      if (i === 82) await page.mouse.up()
    },
  })
  await browser.close()
}

if (want('scale')) {
  // The own silhouette pulled bigger at its handle, too far, and back.
  const { browser, page } = await lab('match-scale')
  const f = await page.locator('[data-test="match-scale-field"]').boundingBox()
  const h = await page.getByLabel('Größe ändern').boundingBox()
  const from = [h.x + h.width / 2, h.y + h.height / 2]
  await record(page, 'scale', {
    clip: [0, f.y - 8, 360, f.height + 16], frames: 110,
    step: async (i) => {
      const s = Math.sin(((i - 6) / 84) * Math.PI * 1.4)
      if (i === 6) { await page.mouse.move(...from); await page.mouse.down() }
      if (i > 6 && i <= 90) await page.mouse.move(from[0] + s * 10, from[1] - s * 70)
      if (i === 92) await page.mouse.up()
    },
  })
  await browser.close()
}

if (want('spot')) {
  // Pegman dropped on Europe before the take, so it opens in Street View; then a slow pan. The
  // context is a touch phone, so Google's controls only answer touch events (CDP), and its tiles
  // load in real time: the clock runs free until the panorama stands, then pauses again.
  const { browser, page } = await lab('spot-object', { settle: 2000 })
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await page.clock.resume()
  await page.waitForTimeout(6000)
  const peg = await page.getByRole('button', { name: /Pegman/ }).boundingBox()
  const c = [peg.x + peg.width / 2, peg.y + peg.height / 2]
  await touch('touchStart', ...c)
  await page.waitForTimeout(400)
  for (let k = 1; k <= 30; k++) { await touch('touchMove', c[0] + (215 - c[0]) * (k / 30), c[1] + (672 - c[1]) * (k / 30)); await page.waitForTimeout(40) }
  await page.waitForTimeout(500)
  await touch('touchEnd')
  await page.waitForTimeout(8000)
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 500)
  // The search term (top centre) blurred: reviewed as a spoiler.
  await page.addStyleTag({ content: '[data-test="spot-actions"] > .grow { filter: blur(7px) }' })
  const map = await page.locator('[data-test="spot-map"]').boundingBox()
  const y = map.y + 330
  await record(page, 'spot', {
    clip: [0, map.y, 360, 560], frames: 110,
    step: async (i) => {
      if (i === 4) await touch('touchStart', 300, y)
      if (i > 4 && i <= 100) await touch('touchMove', 300 - (i - 4) * 2.4, y)
      if (i === 102) await touch('touchEnd')
      await page.waitForTimeout(60)
    },
  })
  await browser.close()
}
