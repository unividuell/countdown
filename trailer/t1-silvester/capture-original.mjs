// Records the original (huettehuette, production) for the farewell: the whole first screen, plus
// header, member row and round card on their own. Run once and keep: the live page changes from
// day to day. --force records again; names pick clips (the full-page still comes with a full run).
//   cd t1-silvester && SCALE=6 node capture-original.mjs [orig-page …] [--force]
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { open, clipOf } from '../lib.mjs'
import { prepare, record } from '../record.mjs'

const URL = 'https://huettehuette.unividuell.org/'
const SCALE = Number(process.env.SCALE ?? 6)
const ALL = ['orig-page', 'orig-header', 'orig-members', 'orig-card']
const picked = process.argv.slice(2).filter((a) => ALL.includes(a))
const CLIPS = picked.length ? picked : ALL

const dir = process.env.CLIPS_DIR ?? 'clips'
const FULL = 'shots/orig-full.png'
const kept = [...CLIPS.map((name) => `${dir}/${name}`), ...(picked.length ? [] : [FULL])].filter((path) => existsSync(path))
if (kept.length && !process.argv.includes('--force')) {
  console.error(`kept: ${kept.join(', ')} already recorded; --force records again`)
  process.exit(1)
}

// Logged out, light, clock paused before the page boots so the countdown ticks frame by frame.
const { browser, context, page } = await open({ scale: SCALE, theme: 'light' })
await prepare(context)
await page.clock.install()
await page.clock.pauseAt(new Date(Date.now() + 5000))
await page.goto(URL)
await page.waitForTimeout(3000)
await page.clock.runFor(3000)
await page.waitForTimeout(800)

if (!picked.length) {
  await mkdir('shots', { recursive: true })
  await page.screenshot({ path: FULL, fullPage: true })
}

// Full width for each, so the camera can move across the row.
const wide = ([, y, , h]) => [0, Math.max(0, y - 8), 360, h + 16]
const takes = {
  // The first screen as it is, 9:16: header, member row and card in one picture.
  'orig-page': async () => [0, 0, 360, 640],
  'orig-header': async () => wide(await clipOf(page, 'header')),
  'orig-members': async () => wide(await clipOf(page, 'section')),
  'orig-card': async () => wide(await clipOf(page, 'main')),
}
for (const name of CLIPS) await record(page, name, { clip: await takes[name](), frames: name === 'orig-page' ? 300 : 150 })
await browser.close()
