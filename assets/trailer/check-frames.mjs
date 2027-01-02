// Guards a refactor of the engine: renders two PNGs per shot and saves or compares them.
// Chrome's raster is not bit-stable between runs (a few pixels off by one level, ~110 dB PSNR),
// so "identical" means PSNR >= 60 dB; any real change of the picture lands far below.
//   node check-frames.mjs t2-start save t2-start/preview/ref
//   node check-frames.mjs t2-start compare t2-start/preview/ref   -> exit 1 on any difference
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const [trailer, mode, dirArg] = process.argv.slice(2)
const root = import.meta.dirname
const dir = resolve(root, dirArg)
process.chdir(resolve(root, trailer))

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => console.error('page error', e))
await page.goto('file://' + resolve('comp.html'))

// Two frames inside each shot, clear of the cut: transitions start at `first`.
const frames = await page.evaluate(() => timeline.flatMap((s) => [s.first + 2, s.last - 2]))

// PSNR in dB between a saved PNG and a fresh one; Infinity when equal.
function psnr(file, png) {
  const tmp = `${dir}/.fresh.png`
  writeFileSync(tmp, png)
  const log = spawnSync('ffmpeg', ['-i', file, '-i', tmp, '-lavfi', 'psnr', '-f', 'null', '-']).stderr.toString()
  const m = log.match(/average:(\S+)/)
  return m[1] === 'inf' ? Infinity : Number(m[1])
}

mkdirSync(dir, { recursive: true })
let same = 0
for (const f of frames) {
  await page.evaluate((n) => window.renderFrame(n), f)
  const png = await page.screenshot({ type: 'png' })
  const file = `${dir}/${String(f).padStart(4, '0')}.png`
  if (mode === 'save') writeFileSync(file, png)
  else if (existsSync(file) && psnr(file, png) >= 60) same++
  else console.log('differs', f)
}
await browser.close()

if (mode === 'save') console.log('saved', frames.length)
else {
  console.log(`identical ${same}/${frames.length}`)
  process.exit(same === frames.length ? 0 : 1)
}
