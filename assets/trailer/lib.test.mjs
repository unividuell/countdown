import { test } from 'node:test'
import assert from 'node:assert'
import { chromium } from 'playwright-core'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { assertNoName, INFO_BOXES, foldScript } from './lib.mjs'

const page = async (html) => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const p = await browser.newPage({ viewport: { width: 360, height: 640 } })
  await p.setContent(html)
  return { browser, p }
}
const BOX = [0, 0, 360, 100]

test('the new name in the clip stops the recording', async () => {
  const { browser, p } = await page('<h1 style="margin:0">Daily</h1>')
  await assert.rejects(assertNoName(p, BOX), /daily/i)
  await browser.close()
})

test('the name as an image label counts too', async () => {
  const { browser, p } = await page('<img alt="daily logo" width="40" height="40">')
  await assert.rejects(assertNoName(p, BOX), /daily/i)
  await browser.close()
})

test('the name outside the clip is fine', async () => {
  const { browser, p } = await page('<div style="height:300px"></div><p>daily.unividuell.org</p>')
  await assertNoName(p, BOX)
  await browser.close()
})

test('a clip without the name passes', async () => {
  const { browser, p } = await page('<h1>Farbgespür</h1>')
  await assertNoName(p, BOX)
  await browser.close()
})

test('a name appearing mid-recording aborts it and drops the clip', async () => {
  const { mkdtempSync, existsSync } = await import('node:fs')
  const dir = mkdtempSync('/private/tmp/claude-501/s/716242443374/scratchpad/clips-')
  process.env.CLIPS_DIR = dir
  const { recordGuarded } = await import('./lib.mjs')
  const { browser, p } = await page('<h1 id="t">Farbgespür</h1>')
  await p.clock.install()
  await p.evaluate(() => { window.__seek = () => {} })
  const step = async (i) => { if (i === 20) await p.evaluate(() => { document.getElementById('t').textContent = 'daily' }) }
  try {
    await assert.rejects(() => recordGuarded(p, 'leak', { clip: BOX, frames: 40, step }), /daily/i)
    assert.equal(existsSync(`${dir}/leak`), false)
  } finally {
    delete process.env.CLIPS_DIR
    await browser.close()
  }
})

// Every InfoBox key in the app, so a new game with its own box turns this red: the literal
// storage-keys, and AwardBox's award:<game-id>:p1|p2 (ui/AwardBox.vue).
const storageKeys = () => {
  const root = new URL('../../webapp-vue/src', import.meta.url).pathname
  const sources = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.vue')).map((f) => readFileSync(join(root, f), 'utf8'))
  const literal = sources.flatMap((s) => [...s.matchAll(/(?<!:)storage-key="([^"]+)"/g)].map((m) => m[1]))
  const awards = sources.flatMap((s) => [...s.matchAll(/<AwardBox[^>]*?\sgame-id="([^"]+)"/g)].flatMap((m) => [`award:${m[1]}:p1`, `award:${m[1]}:p2`]))
  return [...new Set([...literal, ...awards])]
}

test('every game keeps its info box folded', () => {
  assert.deepEqual([...INFO_BOXES].sort(), storageKeys().sort())
})

test('fold writes the keys before the app boots', async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext()
  await context.addInitScript(foldScript())
  await context.route('http://fold.test/**', (route) => route.fulfill({ body: '<p>app</p>', contentType: 'text/html' }))
  const p = await context.newPage()
  await p.goto('http://fold.test/')
  try {
    for (const key of INFO_BOXES) assert.equal(await p.evaluate((k) => localStorage.getItem(`infobox:${k}`), key), 'true')
  } finally {
    await browser.close()
  }
})
