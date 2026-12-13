// What a terminal shows `secondsIn` into its shot. Pure, so node tests it without a browser.
//   lines: [{ at: seconds, text, kind: 'cmd' | 'log' | 'bar' }]
//   a command types in at `typeCps` characters per second behind "$ ", a log line appears whole,
//   only the last `maxLines` rows stay, the cursor blinks at 2 Hz.
//   A bar is a service coming up, docker style, over `dur` seconds (name padded to `pad`, bar
//   `width` wide):  ⠹ countdown-core-1   [=====>    ]   then   ✔ countdown-core-1   Started  2.2s
//   A command can wait at an empty prompt: shown from `at`, typed from `typeAt` at `cps`.
//   A progress line rides under the last row, apt style, full at `until`:  [=======   ]  75%
;(() => {
  const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'

  function barRow({ text, dur, done = 'Started', pad = 28, width = 12 }, since) {
    const name = text.padEnd(pad)
    if (since >= dur) return ` ✔ ${name} ${done}  ${dur.toFixed(1)}s`
    const k = Math.min(width - 1, Math.floor((since / dur) * width))
    return ` ${SPIN[Math.floor(since * 10) % SPIN.length]} ${name} [${'='.repeat(k)}>${' '.repeat(width - k - 1)}]`
  }

  function progressRow({ at, until, width = 24 }, since) {
    const p = Math.min(1, since / (until - at))
    const k = Math.floor(p * width)
    return `[${'='.repeat(k)}${' '.repeat(width - k)}] ${String(Math.floor(p * 100)).padStart(3)}%`
  }

  function terminalState(lines, secondsIn, { typeCps = 28, maxLines = 22 } = {}) {
    const rows = []
    let progress = null
    for (const line of lines) {
      const since = secondsIn - line.at
      if (since < 0) continue
      if (line.kind === 'cmd') {
        const typing = Math.max(0, secondsIn - (line.typeAt ?? line.at))
        rows.push('$ ' + line.text.slice(0, Math.floor(typing * (line.cps ?? typeCps))))
      }
      else if (line.kind === 'bar') rows.push(barRow(line, since))
      else if (line.kind === 'progress') progress = progressRow(line, since)
      else rows.push(line.text)
    }
    if (progress) rows.push(progress)
    return { rows: rows.slice(-maxLines), cursor: ((secondsIn % 0.5) + 0.5) % 0.5 < 0.25 }
  }

  if (typeof module !== 'undefined') module.exports = { terminalState }
  else window.terminalState = terminalState
})()
