import { test } from 'node:test'
import assert from 'node:assert'
import { chromium } from 'playwright-core'
import { assertNoName } from './lib.mjs'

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
