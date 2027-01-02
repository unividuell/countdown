// Frame-exact recording of the live app.
//
// The page clock is paused and stepped by hand, so timers and requestAnimationFrame advance one
// video frame per screenshot. CSS transitions and animations ignore that clock; `seek` pauses each
// one on first sight and walks its currentTime along the same virtual time.
//
//   virtual time  |--dt--|--dt--|--dt--|      dt = 1000 / fps / slow
//   screenshot           1      2      3      real time per frame: whatever it takes
import { mkdir, rm } from 'node:fs/promises'

const SEEK = `
window.__seek = (dt) => {
  for (const a of document.getAnimations()) {
    if (a.__vt === undefined) { a.__vt = 0; a.pause() }
    a.__vt += dt
    const end = a.effect?.getComputedTiming().endTime
    if (Number.isFinite(end) && a.__vt >= end) a.finish()
    else a.currentTime = a.__vt
  }
}`

export async function prepare(context) {
  await context.addInitScript(SEEK)
}

/**
 * @param clip   [x, y, w, h] in CSS px
 * @param frames how many video frames
 * @param slow   2 = half speed (the app advances half a frame per video frame)
 * @param step   async (i) => {...} runs before each frame, e.g. to move the mouse
 * @param camera (i) => region (camera.mjs) shown in `clip` instead, the page zoomed so it renders sharp
 */
export async function record(page, name, { clip, frames, fps = 30, slow = 1, step, camera }) {
  // CLIPS_DIR lets a trial run write elsewhere instead of overwriting a clip the cut uses.
  const dir = `${process.env.CLIPS_DIR ?? 'clips'}/${name}`
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  const dt = 1000 / fps / slow
  let owed = 0
  for (let i = 0; i < frames; i++) {
    // Whole milliseconds for the clock, the remainder carried over.
    owed += dt
    const ms = Math.floor(owed)
    owed -= ms
    if (ms > 0) await page.clock.runFor(ms)
    if (step) await step(i)
    await page.evaluate((d) => window.__seek(d), dt)
    const path = `${dir}/${String(i).padStart(4, '0')}.jpg`
    // The camera zooms the page itself for the shot (CDP's clip scale misplaces deep zooms) and
    // takes it back before the next step's clicks.
    const zoom = camera && camera(i)
    if (zoom) await page.evaluate(({ k, x, y }) => Object.assign(document.documentElement.style, {
      transformOrigin: '0 0', transform: `scale(${k}) translate(${-x}px, ${-y}px)`,
    }), { k: clip[2] / zoom.w, x: zoom.x - zoom.w / 2 - clip[0] / (clip[2] / zoom.w), y: zoom.y - zoom.w * 8 / 9 - clip[1] / (clip[2] / zoom.w) })
    await page.screenshot({ path, type: 'jpeg', quality: 93, clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } })
    if (zoom) await page.evaluate(() => { document.documentElement.style.transform = '' })
  }
  console.log(name, frames, 'frames')
}
