// Records the moving clips. SCALE=2 for a quick look, default 6 for the cut.
//   node motion.mjs            -> all clips
//   node motion.mjs echo hue   -> only these
import { open, login, BASE } from '../lib.mjs'
import { prepare, record } from '../record.mjs'

const SCALE = Number(process.env.SCALE ?? 6)
const only = process.argv.slice(2)
const want = (name) => only.length === 0 || only.includes(name)

// A fresh page per clip, its clock paused before the app boots.
async function session(path, { height = 1100, settle = 3000 } = {}) {
  const { browser, context, page } = await open({ scale: SCALE, state: 'state.json' })
  await prepare(context)
  await page.setViewportSize({ width: 360, height })
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 5000))
  await page.goto(BASE + path)
  await page.waitForTimeout(1500)
  // Let the page reach its resting state in virtual time.
  if (settle) { await page.clock.runFor(settle); await page.waitForTimeout(800) }
  return { browser, page }
}
// A fresh seed is a fresh round: an earlier clip's hand-in would leave the board sealed.
const lab = (game, opts) => session(`/c/huettehuette/lab/${game}?seed=${1000 + Math.floor(Math.random() * 1e6)}`, opts)

// A clip rectangle from an element's box, padded.
async function clipOf(page, selector, pad = 0, extra = {}) {
  const b = await page.locator(selector).first().boundingBox()
  return [b.x - pad, b.y - pad + (extra.dy ?? 0), b.width + 2 * pad, (extra.h ?? b.height + 2 * pad)]
}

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
  const { browser, page } = await session('/c/huettehuette/', { height: 640, settle: 6000 })
  await record(page, 'tick', { clip: [0, 240, 360, 350], frames: 150 })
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
  // Holding the button hands the board in: does the water run?
  const { browser, page } = await lab('turn-pipes')
  const hold = page.getByRole('button', { name: /Wasser marsch/ })
  const box = await hold.boundingBox()
  await record(page, 'water', {
    clip: await clipOf(page, 'button[aria-label="Kachel 1"]', 0, { h: 480 }).then(([, y, , hh]) => [0, y, 360, hh]), frames: 75,
    step: async (i) => {
      if (i === 3) { await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down() }
      if (i === 70) await page.mouse.up()
    },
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
  await record(page, 'dust', {
    clip: [0, 273, 360, 300], frames: 150,
    step: async (i) => { if (i === 20) await page.getByRole('button', { name: 'START' }).click() },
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

if (want('reveal')) {
  // The others tip first, each in a context of their own, on one shared seed. Bender's tip is the
  // last one and happens on camera; the reveal follows it.
  const seed = 4200 + Math.floor(Math.random() * 1000)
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
    const box = await hold.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(3000)
    await page.mouse.up()
    await page.waitForTimeout(800)
    console.log('tipped', name)
    await browser.close()
  }

  const { browser, page } = await session(path)
  const { at, box, centre } = await wheel(page)
  await record(page, 'reveal', {
    // From the wheel down: the description above it stays out of the picture.
    clip: [0, box.y - 12, 360, Number(process.env.REVEAL_H ?? 640)], frames: 360,
    step: async (i) => {
      // Turn the ring first: the confirm disc only arms once a hue is chosen.
      if (i === 3) { await page.mouse.move(...at(-120)); await page.mouse.down() }
      if (i > 3 && i <= 40) await page.mouse.move(...at(-120 + (i - 3) * 1.4))
      if (i === 42) await page.mouse.up()
      if (i === 50) { await page.mouse.move(...centre); await page.mouse.down() }
      if (i === 125) await page.mouse.up()
    },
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
    clip: [0, b.y - 200, 360, 520], frames: 420,
    step: async (i) => {
      if (i === 4) { await page.mouse.move(...at); await page.mouse.down() }
      // Three counted beats, then the run starts; release only after it has.
      if (i === 130) await page.mouse.up()
      if (i > 160 && (i - 160) % 24 === 0) await page.mouse.click(at[0], at[1])
    },
  })
  await browser.close()
}
