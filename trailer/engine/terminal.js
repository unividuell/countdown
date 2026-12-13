// What a terminal shows `secondsIn` into its shot. Pure, so node tests it without a browser.
//   lines: [{ at: seconds, text, kind: 'cmd' | 'log' }]
//   a command types in at `typeCps` characters per second behind "$ ", a log line appears whole,
//   only the last `maxLines` rows stay, the cursor blinks at 2 Hz.
;(() => {
  function terminalState(lines, secondsIn, { typeCps = 28, maxLines = 22 } = {}) {
    const rows = []
    for (const line of lines) {
      const since = secondsIn - line.at
      if (since < 0) continue
      if (line.kind === 'cmd') rows.push('$ ' + line.text.slice(0, Math.floor(since * typeCps)))
      else rows.push(line.text)
    }
    return { rows: rows.slice(-maxLines), cursor: ((secondsIn % 0.5) + 0.5) % 0.5 < 0.25 }
  }

  if (typeof module !== 'undefined') module.exports = { terminalState }
  else window.terminalState = terminalState
})()
