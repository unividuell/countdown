// Renders trophy shots frame by frame into clips/trophy-<shot>/ (1080x1920 JPEGs, 30 fps).
//   node trophy/render.mjs orbit spin through engrave     (from t1-silvester/)
//   node trophy/render.mjs engrave --frames 0,40,80        single frames, for a look
// Served from a made-up origin: ES modules don't load from file://. three comes from webapp-vue,
// /cup/ from assets/trophy.
import { chromium } from 'playwright-core'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'

const here = import.meta.dirname
const three = resolve(here, '../../../../webapp-vue/node_modules/three')
const cup = resolve(here, '../../../trophy')
const ORIGIN = 'http://trophy.test'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain' }
const LENGTH = { orbit: 98, spin: 98, through: 98, engrave: 131 }

const args = process.argv.slice(2)
const pick = args.indexOf('--frames')
const only = pick >= 0 ? args[pick + 1].split(',').map(Number) : null
const shots = args.filter((a, i) => !a.startsWith('--') && (pick < 0 || i !== pick + 1))

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
page.on('console', (m) => m.type() === 'error' && console.log('page:', m.text()))
page.on('pageerror', (e) => console.log('page error:', e.message))
await page.route(`${ORIGIN}/**`, async (route) => {
  const path = new URL(route.request().url()).pathname
  const file = path.startsWith('/three/') ? join(three, path.slice(7)) : path.startsWith('/cup/') ? join(cup, path.slice(5)) : join(here, path === '/' ? 'index.html' : path)
  try { await route.fulfill({ body: await readFile(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' }) }
  catch { await route.fulfill({ status: 404 }) }
})
await page.goto(`${ORIGIN}/`)
await page.waitForFunction(() => window.trophyReady, null, { timeout: 180000 })
console.log('gpu:', await page.evaluate(() => {
  const gl = document.querySelector('canvas').getContext('webgl2'), d = gl.getExtension('WEBGL_debug_renderer_info')
  return `${d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?'}, max texture ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}`
}))

for (const shot of shots) {
  const dir = join(process.env.CLIPS_DIR ?? join(here, '../clips'), `trophy-${shot}`)
  if (!only) { await rm(dir, { recursive: true, force: true }) }
  await mkdir(dir, { recursive: true })
  for (const i of only ?? Array.from({ length: LENGTH[shot] }, (_, i) => i)) {
    await page.evaluate(([s, t]) => window.trophy.render(s, t), [shot, i / 30])
    await page.screenshot({ path: join(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 93 })
  }
  console.log(shot, only ? only.join(',') : LENGTH[shot], 'frames')
}
await browser.close()
