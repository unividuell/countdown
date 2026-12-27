// Renders a trailer's comp.html frame by frame; paths below are relative to that trailer's folder.
//   node render.mjs t2-start preview          -> one still per shot (start and end) into preview/
//   node render.mjs t2-start frames 54 127    -> single frames into preview/
//   node render.mjs t2-start out/x.mp4        -> all frames, piped into ffmpeg with comp.html's audio
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { audioArgs } from './audio.mjs'

const [dir, ...args] = process.argv.slice(2)
process.chdir(resolve(import.meta.dirname, dir))
mkdirSync('preview', { recursive: true })
mkdirSync('out', { recursive: true })
const FPS = 30

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => console.error('page error', e))
await page.goto('file://' + resolve('comp.html'))
const total = await page.evaluate(() => window.totalFrames)
// Frame 0 is the music's first sample.
const AUDIO = await page.evaluate(() => window.AUDIO)

if (args[0] === 'frames') {
  for (const f of args.slice(1).map(Number)) {
    await page.evaluate((n) => window.renderFrame(n), f)
    await page.screenshot({ path: `preview/frame-${f}.jpg`, type: 'jpeg', quality: 85 })
  }
} else if (args[0] === 'preview') {
  const marks = await page.evaluate(() => timeline.map((s) => [s.first, s.last - s.first]))
  let n = 0
  for (const [at, len] of marks) {
    for (const p of [0.08, 0.92]) {
      const frame = Math.round(at + len * p)
      await page.evaluate((f) => window.renderFrame(f), frame)
      await page.screenshot({ path: `preview/${String(n++).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 80 })
    }
  }
  console.log('preview stills', n)
} else {
  const duration = total / FPS
  const ff = spawn('ffmpeg', [
    '-v', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    ...audioArgs(AUDIO), '-map', '0:v',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest',
    args[0] ?? 'out/trailer.mp4',
  ], { stdio: ['pipe', 'inherit', 'inherit'] })
  for (let f = 0; f < total; f++) {
    await page.evaluate((n) => window.renderFrame(n), f)
    const jpg = await page.screenshot({ type: 'jpeg', quality: 95 })
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r))
    if (f % 150 === 0) console.log(`frame ${f}/${total}`)
  }
  ff.stdin.end()
  await new Promise((r) => ff.on('close', r))
  console.log('done', total, 'frames')
}
await browser.close()
