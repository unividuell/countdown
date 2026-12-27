// What a terminal shows `secondsIn` into its shot. Pure, so node tests it without a browser.
//   lines: [{ at: seconds, text, kind: 'cmd' | 'log' | 'bar' }]
//   a command types in at `typeCps` characters per second behind "$ ", a log line appears whole,
//   only the last `maxLines` screen rows stay (a row wider than `cols` wraps onto more), the cursor
//   blinks at 2 Hz.
//   A bar is a service coming up, docker style, over `dur` seconds (name padded to `pad`, bar
//   `width` wide):  ⠹ countdown-core-1   [=====>    ]   then   ✔ countdown-core-1   Started  2.2s
//   A command can wait at an empty prompt: shown from `at`, typed from `typeAt` at `cps`.
//   A progress line is apt's bar as a row, `cols` wide, full at `until`:  Progress: [ 75%] [###...]
//   A busy line bounces a block until `until` (one round trip per `period`), then shows `done`:
//   [   <=>    ]
;(() => {
  const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'

  function barRow({ text, dur, done = 'Started', pad = 28, width = 12 }, since) {
    const name = text.padEnd(pad)
    if (since >= dur) return ` ✔ ${name} ${done}  ${dur.toFixed(1)}s`
    const k = Math.min(width - 1, Math.floor((since / dur) * width))
    return ` ${SPIN[Math.floor(since * 10) % SPIN.length]} ${name} [${'='.repeat(k)}>${' '.repeat(width - k - 1)}]`
  }

  // apt's bar: "Progress: [ 25%] [###.........]", `cols` characters in all.
  function progressBar({ at, until }, since, cols) {
    const p = Math.min(1, since / (until - at))
    const n = cols - 19
    const k = Math.floor(p * n)
    return `Progress: [${String(Math.floor(p * 100)).padStart(3)}%] [${'#'.repeat(k)}${'.'.repeat(n - k)}]`
  }

  function busyRow({ until, period = 1.2, width = 24, done = '' }, since, secondsIn) {
    if (secondsIn >= until) return done
    // Triangle wave: left edge at 0, right edge at half a period, back at a whole one.
    const phase = (since % period) / period
    const x = Math.round((phase < 0.5 ? phase * 2 : 2 - phase * 2) * (width - 3))
    return `[${' '.repeat(x)}<=>${' '.repeat(width - 3 - x)}]`
  }

  function terminalState(lines, secondsIn, { typeCps = 28, maxLines = 22, cols = 56 } = {}) {
    const rows = []
    for (const line of lines) {
      const since = secondsIn - line.at
      if (since < 0) continue
      if (line.kind === 'cmd') {
        const typing = Math.max(0, secondsIn - (line.typeAt ?? line.at))
        rows.push('$ ' + line.text.slice(0, Math.floor(typing * (line.cps ?? typeCps))))
      }
      else if (line.kind === 'bar') rows.push(barRow(line, since))
      else if (line.kind === 'progress') rows.push(progressBar(line, since, cols))
      else if (line.kind === 'busy') rows.push(busyRow(line, since, secondsIn))
      else rows.push(line.text)
    }

    // From the bottom up, as many rows as fill `maxLines` screen rows.
    let used = 0
    let first = rows.length
    while (first > 0) {
      used += Math.max(1, Math.ceil([...rows[first - 1]].length / cols))
      if (used > maxLines) break
      first--
    }
    return { rows: rows.slice(first), cursor: ((secondsIn % 0.5) + 0.5) % 0.5 < 0.25 }
  }

  if (typeof module !== 'undefined') module.exports = { terminalState }
  else window.terminalState = terminalState
})()
