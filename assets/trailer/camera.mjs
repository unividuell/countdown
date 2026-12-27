// A camera moved while recording: each frame is rendered sharp at the region it shows, so a zoom
// from one dot to the whole page never upscales a picture.
//
//   region { x, y, w }: centre and width in CSS px, upright 16:9 (height = w * 16 / 9)

export const H = (r) => r.w * 16 / 9
const lerp = (a, b, e) => a + (b - a) * e

export const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

// From region a to b at e (0..1): the width zooms evenly (log scale) and the anchor point travels in
// a straight line across the screen, so a zoom out of a dot keeps that dot steady in view.
export function between(a, b, anchor, e) {
  const w = Math.exp(lerp(Math.log(a.w), Math.log(b.w), e))
  const sx = lerp((anchor[0] - a.x) / a.w, (anchor[0] - b.x) / b.w, e)
  const sy = lerp((anchor[1] - a.y) / H(a), (anchor[1] - b.y) / H(b), e)
  return { x: anchor[0] - sx * w, y: anchor[1] - sy * w * 16 / 9, w }
}

// The region shifted back inside the page [width, height]; screenshots outside it come out blank.
export function inside(r, [vw, vh]) {
  const [hw, hh] = [r.w / 2, H(r) / 2]
  return { x: Math.min(vw - hw, Math.max(hw, r.x)), y: Math.min(vh - hh, Math.max(hh, r.y)), w: r.w }
}
