import { chromium } from 'playwright-core'
import { rm } from 'node:fs/promises'
import { prepare, record } from './record.mjs'

export const BASE = 'http://localhost:5173'

// 360x640 CSS px at 3x = 1080x1920 device px, i.e. native 9:16 full HD.
export async function open({ scale = 3, state, theme = 'dark' } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: scale,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
    colorScheme: theme,
    // Relative to this file, so scripts in a trailer folder share the root login.
    storageState: state && new URL(state, import.meta.url).pathname,
  })
  const page = await context.newPage()
  return { browser, context, page }
}

export async function login(page, name = 'Bender') {
  await page.goto(BASE + '/login/start')
  await page.locator('button[type=submit]', { hasText: name }).first().click()
  await page.waitForLoadState('networkidle')
}

// The InfoBox keys (webapp-vue): a box remembers its fold in localStorage `infobox:<key>`, so
// setting them all before the app boots shows every game folded. Each game has its briefing box
// (key = game ID) and an AwardBox per phase (ui/AwardBox.vue: award:<game>:p1|p2).
const GAMES = ['copy-blocks', 'deduster', 'echo-locate', 'find-pattern', 'guess-hue', 'match-scale', 'mix-color',
  'paint-ratio', 'place-patch', 'push-luck', 'song-snippet', 'spot-object', 'stack-floor', 'turn-pipes']
export const INFO_BOXES = [...GAMES, 'spot-object-review', ...GAMES.flatMap((g) => [`award:${g}:p1`, `award:${g}:p2`])]
export const foldScript = () => `for (const k of ${JSON.stringify(INFO_BOXES)}) localStorage.setItem('infobox:' + k, 'true')`

// A fresh page per clip, its clock paused before the app boots, logged in via state.json.
// fold: every game's info box folded, for recordings the explanation would only clutter.
export async function session(path, { height = 1100, settle = 3000, scale = Number(process.env.SCALE ?? 6), theme = 'dark', fold = false } = {}) {
  const { browser, context, page } = await open({ scale, state: 'state.json', theme })
  await prepare(context)
  if (fold) await context.addInitScript(foldScript())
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
export const lab = (game, { seed = 1000 + Math.floor(Math.random() * 1e6), ...opts } = {}) =>
  session(`/c/huettehuette/lab/${game}?seed=${seed}`, opts)

// A clip rectangle from an element's box, padded.
export async function clipOf(page, selector, pad = 0, extra = {}) {
  const b = await page.locator(selector).first().boundingBox()
  return [b.x - pad, b.y - pad + (extra.dy ?? 0), b.width + 2 * pad, extra.h ?? b.height + 2 * pad]
}

// Trailer 1 must not show the new name: throws if a visible element inside clip [x, y, w, h]
// says "daily" in its own text, alt, aria-label or title.
export async function assertNoName(page, clip) {
  const hits = await page.evaluate(([x, y, w, h]) => {
    const said = (el) => [
      ...[...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent),
      el.getAttribute('alt'), el.getAttribute('aria-label'), el.getAttribute('title'),
    ].filter(Boolean).join(' ')
    return [...document.querySelectorAll('body *')].flatMap((el) => {
      const text = said(el)
      if (!/daily/i.test(text)) return []
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      const shown = r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && Number(s.opacity) > 0
      const inside = r.right > x && r.left < x + w && r.bottom > y && r.top < y + h
      return shown && inside ? [`<${el.tagName.toLowerCase()}> "${text.trim()}"`] : []
    })
  }, clip)
  if (hits.length) throw new Error(`new name "daily" in the clip: ${hits.join(', ')}`)
}

// record() with the name guard on every 15th frame and the last: a name that shows up mid-clip
// (a fly-in, a click, a reveal) aborts the recording and drops what was written.
export async function recordGuarded(page, name, opts) {
  const check = () => assertNoName(page, opts.clip)
  try {
    await check()
    await record(page, name, { ...opts, step: async (i) => { if (opts.step) await opts.step(i); if (i % 15 === 0) await check() } })
    await check()
  } catch (e) {
    await rm(`${process.env.CLIPS_DIR ?? 'clips'}/${name}`, { recursive: true, force: true })
    throw e
  }
}
