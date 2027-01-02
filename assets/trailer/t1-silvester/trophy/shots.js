// The trophy chapter's shots: (t seconds, ring) -> { eye, at, up, fov, spin, tilt, written, dur }.
// Distances in mm. On a 9:16 frame at fov 28 the horizontal view is ~15.9°: the whole ring
// (106 mm, a little air) fits at ~430 mm.
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
const out = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 3)
const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const polar = (dist, az, el, at = [0, 0, 0]) => [at[0] + dist * Math.cos(el) * Math.sin(az), at[1] + dist * Math.sin(el), at[2] + dist * Math.cos(el) * Math.cos(az)]

// Where every intro ends: the viewer's start view, from +z and a little above, the label read
// through the bore.
const REST = { dist: 440, el: 0.6 }
export const INTRO = 6 * 0.5453

// The names, one after the other, each written in its own time (seconds); between them the ring
// turns the next one to the far side, where it reads upright. Then the camera rises over all three.
export const ENGRAVE = 8 * 0.5453
export const WRITE = [{ at: 0.15, dur: 1.0 }, { at: 1.35, dur: 1.1 }, { at: 2.65, dur: 0.7 }]
const TURNS = [{ from: 0.95, to: 1.45 }, { from: 2.25, to: 2.75 }]
const RISE = { from: 3.2, to: ENGRAVE }
const written = (t) => WRITE.map((w) => Math.min(1, Math.max(0, (t - w.at) / w.dur)))
const dur = WRITE.map((w) => w.dur)

import { NAMES } from './names.js'

// Ring turn at t: name k's angle, so that it sits at the far side. Each turn goes on the same way.
const facing = NAMES.map((n, k) => (k === 0 ? n.at : n.at + 2 * Math.PI * (n.at < NAMES[k - 1].at)))
function turned(t) {
  let k = 0
  for (const [i, turn] of TURNS.entries()) if (t > turn.from) k = i + ease((t - turn.from) / (turn.to - turn.from))
  const i = Math.min(NAMES.length - 2, Math.floor(k)), f = k - i
  return { spin: facing[i] + (facing[i + 1] - facing[i]) * f, r: NAMES[i].r + (NAMES[i + 1].r - NAMES[i].r) * f }
}

export const SHOTS = {
  // A: the camera circles in from behind and comes to rest on the label.
  orbit: (t) => {
    const k = ease(t / INTRO)
    return { eye: polar(620 + (REST.dist - 620) * k, -2.6 * (1 - k), 0.12 + (REST.el - 0.12) * k) }
  },

  // B: the camera stays, the ring turns on its axis and settles upright.
  spin: (t) => {
    const k = out(t / INTRO)
    return { eye: polar(REST.dist + 120 * (1 - k), 0, REST.el), spin: -4.2 * (1 - k), tilt: 1.1 * (1 - k) }
  },

  // C: from high above down into the bore, turned to the label inside, then up and out to rest.
  through: (t) => {
    const k = ease(t / INTRO)
    const keys = [
      { eye: [0, 520, 0.01], at: [0, 0, 0], up: [0, 0, -1] },
      { eye: [0, 30, 6], at: [0, 0, -31], up: [0, 0, -1] },
      { eye: [0, 0, 10], at: [0, 0, -31], up: [0, 1, 0] },
      { eye: [0, 60, 40], at: [0, 0, -20], up: [0, 1, 0] },
      { eye: polar(REST.dist, 0, REST.el), at: [0, 0, 0], up: [0, 1, 0] },
    ]
    const x = k * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(x)), f = ease(x - i)
    const a = keys[i], b = keys[i + 1]
    return { eye: lerp(a.eye, b.eye, f), at: lerp(a.at, b.at, f), up: lerp(a.up, b.up, f) }
  },

  // The names: close on the far side of the top face, the ring turning each into place, then up.
  engrave: (t) => {
    const { spin, r } = turned(t), up = ease((t - RISE.from) / (RISE.to - RISE.from))
    const target = lerp([0, 18, -r], [0, 0, 0], up)
    return { eye: polar(150 + 310 * up, 0, 0.95 + 0.45 * up, target), at: target, spin, written: written(t), dur }
  },
}
