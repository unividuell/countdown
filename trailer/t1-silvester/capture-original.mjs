// Records the original (huettehuette, production) for the farewell: header, member row, round card.
// Run once and keep: the live page changes from day to day. --force records again.
//   cd t1-silvester && SCALE=6 node capture-original.mjs [--force]
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { open, clipOf } from '../lib.mjs'
import { prepare, record } from '../record.mjs'

const URL = 'https://huettehuette.unividuell.org/'
const SCALE = Number(process.env.SCALE ?? 6)
const CLIPS = ['orig-header', 'orig-members', 'orig-card']

const dir = process.env.CLIPS_DIR ?? 'clips'
const FULL = 'shots/orig-full.png'
const kept = [...CLIPS.map((name) => `${dir}/${name}`), FULL].filter((path) => existsSync(path))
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

await mkdir('shots', { recursive: true })
await page.screenshot({ path: FULL, fullPage: true })

// Full width for each, so the camera can move across the row.
const wide = ([, y, , h]) => [0, Math.max(0, y - 8), 360, h + 16]
await record(page, 'orig-header', { clip: wide(await clipOf(page, 'header')), frames: 150 })
await record(page, 'orig-members', { clip: wide(await clipOf(page, 'section')), frames: 150 })
await record(page, 'orig-card', { clip: wide(await clipOf(page, 'main')), frames: 150 })
await browser.close()
