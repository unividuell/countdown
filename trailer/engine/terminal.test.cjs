const { test } = require('node:test')
const assert = require('node:assert')
const { terminalState } = require('./terminal.js')

const L = [{ at: 0, text: 'rm firebase.json', kind: 'cmd' }, { at: 1, text: 'log a', kind: 'log' }]

test('a command types in', () => assert.deepEqual(terminalState(L, 0.25, { typeCps: 20 }).rows, ['$ rm fi']))
test('a log line appears whole', () => assert.deepEqual(terminalState(L, 1.0).rows, ['$ rm firebase.json', 'log a']))
test('nothing before the first line', () => assert.deepEqual(terminalState(L, -0.1).rows, []))
test('old lines scroll away', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ at: 0, text: `l${i}`, kind: 'log' }))
  const rows = terminalState(many, 1, { maxLines: 22 }).rows
  assert.equal(rows.length, 22)
  assert.equal(rows[21], 'l29')
})
test('the cursor blinks at 2 Hz', () => {
  assert.equal(terminalState(L, 0.1).cursor, true)
  assert.equal(terminalState(L, 0.3).cursor, false)
})

// A service coming up, docker style: spinner and bar while it runs, a check and its time once done.
const B = [{ at: 1, kind: 'bar', text: 'countdown-web', dur: 2, done: 'Started', pad: 16, width: 10 }]
test('a bar starts empty', () => assert.deepEqual(terminalState(B, 1).rows, [' ⠋ countdown-web    [>         ]']))
test('a bar fills with time', () => assert.deepEqual(terminalState(B, 2).rows, [' ⠋ countdown-web    [=====>    ]']))
test('the spinner turns at 10 Hz', () => assert.match(terminalState(B, 2.15).rows[0], /^ ⠙ /))
test('a finished bar shows its check and time', () =>
  assert.deepEqual(terminalState(B, 3).rows, [' ✔ countdown-web    Started  2.0s']))

// One progress bar riding under the last row, apt style, filling from `at` to `until`.
const P = [{ at: 0, kind: 'progress', until: 4, width: 10 }, { at: 1, text: 'log a', kind: 'log' }, { at: 3, text: 'log b', kind: 'log' }]
test('the progress bar sits under the last row', () =>
  assert.deepEqual(terminalState(P, 1).rows, ['log a', '[==        ]  25%']))
test('the progress bar moves down with new rows', () =>
  assert.deepEqual(terminalState(P, 3).rows, ['log a', 'log b', '[=======   ]  75%']))
test('the progress bar ends full', () => assert.equal(terminalState(P, 9).rows.at(-1), '[==========] 100%'))

// A prompt can wait: the row shows "$ " from `at`, typing starts at `typeAt`, at its own `cps`.
const W = [{ at: 1, typeAt: 3, cps: 10, text: 'docker', kind: 'cmd' }]
test('a waiting prompt shows only "$ "', () => assert.deepEqual(terminalState(W, 2).rows, ['$ ']))
test('a waiting prompt types from typeAt at its own speed', () => assert.deepEqual(terminalState(W, 3.35).rows, ['$ doc']))
