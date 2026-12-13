// Every section of trailer 1 starts on a bar of the track (CONCEPT.md, Ablauf).
const { test } = require('node:test')
const assert = require('node:assert')
const { readFileSync } = require('node:fs')

const T = (n) => 0.05 + n * 2.1812
const comp = readFileSync(`${__dirname}/comp.html`, 'utf8')

test('section starts sit on the concept bars', () => {
  const bars = [...new Set([...comp.matchAll(/t: T\((\d+)\)/g)].map((m) => Number(m[1])))].sort((a, b) => a - b)
  assert.deepEqual(bars, [2, 3, 4, 5, 6, 7, 8, 10, 16, 20, 23, 26, 30, 33, 34, 37, 38, 42])
})

test('the drop is bar 10', () => assert.ok(Math.abs(T(10) - 21.86) < 0.01))

test('comp.html uses the measured grid', () => assert.match(comp, /const T = \(n\) => 0\.05 \+ n \* 2\.1812/))
