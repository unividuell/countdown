import { test } from 'node:test'
import assert from 'node:assert/strict'
import { between, inside, H } from './camera.mjs'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`)
const A = { x: 100, y: 500, w: 6 }
const B = { x: 180, y: 320, w: 360 }

test('a region is 16:9 upright', () => near(H(A), 6 * 16 / 9))

test('between starts and ends on its regions', () => {
  for (const [e, r] of [[0, A], [1, B]]) {
    const got = between(A, B, [100, 500], e)
    near(got.x, r.x); near(got.y, r.y); near(got.w, r.w)
  }
})

test('between zooms evenly: half way is the geometric mean width', () =>
  near(between(A, B, [100, 500], 0.5).w, Math.sqrt(6 * 360)))

test('between moves the anchor straight across the screen', () => {
  const r = between(A, B, [100, 500], 0.5)
  // On screen: centre at A (0, 0), at B ((100-180)/360, (500-320)/640); half way the mean.
  near((100 - r.x) / r.w, (0 + (100 - 180) / 360) / 2)
  near((500 - r.y) / H(r), (0 + (500 - 320) / 640) / 2)
})

test('inside shifts a region back into the page', () => {
  const r = inside({ x: 300, y: 20, w: 150 }, [360, 640])
  near(r.x, 360 - 75); near(r.y, H(r) / 2); near(r.w, 150)
})
