import { chromium } from 'playwright-core'

export const BASE = 'http://localhost:5173'

// 360x640 CSS px at 3x = 1080x1920 device px, i.e. native 9:16 full HD.
export async function open({ scale = 3, state } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: scale,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
    colorScheme: 'dark',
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
