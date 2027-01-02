// Trailer 2's cut as CONCEPT.md ("Ablauf") fixes it: beats, chapters, the fast cut, the end card.
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const { readFileSync } = require('node:fs')

const comp = readFileSync(`${__dirname}/comp.html`, 'utf8')

// Clip folder → game ID; boot and tick are the community page, not a game.
const GAME = {
  stack: 'stack-floor', luck: 'push-luck', mix: 'mix-color', water: 'turn-pipes', pipes: 'turn-pipes',
  hue: 'guess-hue', paint: 'paint-ratio', blocks: 'copy-blocks', build: 'copy-blocks', dust: 'deduster',
  pattern: 'find-pattern', patch: 'place-patch', scale: 'match-scale', echo: 'echo-locate',
  song: 'song-snippet', spot: 'spot-object',
}

let browser, shots, clips
before(async () => {
  const { chromium } = await import('playwright-core')
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } })
  await page.goto(`file://${__dirname}/comp.html`)
  shots = await page.evaluate(() => timeline.map(({ t, clip, from, rate, first, last }) => ({ t, clip, from, rate, first, last })))
  clips = await page.evaluate(() => CLIPS)
})
after(() => browser.close())

const beat = (t) => Math.round(((t - 0.4437) / 0.4) * 2) / 2
const clipsFrom = (a, b) => shots.filter((s) => s.clip && beat(s.t) >= a && beat(s.t) < b).map((s) => s.clip)

test('shots start on the v5 beats', () => {
  // The intro starts with the video, before beat 0 (0.44 s), as in v5.
  assert.equal(shots[0].t, 0)
  assert.deepEqual(shots.slice(1).map((s) => beat(s.t)), [8, 12, 16, 20, 22, 24, 26, 29, 32, 34, 36, 38, 40, 42, 44, 46,
    48, 48.5, 49, 49.5, 50, 50.5, 51, 51.5, 52, 52.5, 53, 53.5, 54, 54.5, 55, 55.5, 56, 56.5, 57, 57.5, 58, 58.5, 59, 59.5, 60, 60.5, 61, 61.5, 62, 62.5, 63, 63.5, 64, 68])
})

test('chapter 8 shows the four new games', () => assert.deepEqual(clipsFrom(40, 48), ['dust', 'pattern', 'patch', 'scale']))

test('the board rests only in the intro: bar 15 is fast cut too', () => assert.deepEqual(shots.filter((s) => s.clip === 'boot').map((s) => s.t), [0]))

test('the fast cut shows all 14 games, the same game never twice in a row', () => {
  const fast = clipsFrom(48, 64).map((c) => GAME[c])
  assert.equal(fast.length, 32)
  assert.equal(new Set(fast).size, 14)
  fast.forEach((g, i) => i && assert.notEqual(g, fast[i - 1], `${g} twice at ${i}`))
})

test('guess-hue twice', () => assert.equal(shots.filter((s) => s.clip === 'hue').length, 2))

test('stack and dust start after their count-in', () => {
  for (const s of shots.filter((s) => s.clip === 'stack' || s.clip === 'dust')) assert.ok(s.from >= 140, `${s.clip} from ${s.from}`)
})

test('stack ends before its run fails (frame ~305, then the results)', () => {
  for (const s of shots.filter((s) => s.clip === 'stack')) {
    const lastFrame = Math.round(s.from + (s.last - s.first) * (s.rate ?? 1))
    assert.ok(lastFrame <= 300, `stack at ${beat(s.t)} reaches frame ${lastFrame}`)
  }
})

test('no reveal, no caption, no text over the app', () => assert.doesNotMatch(comp, /reveal|caption|präsentiert|Demnächst/))

test('the end card says daily, the address and Jetzt', () => assert.match(comp, /daily<\/div>[\s\S]*daily\.unividuell\.org[\s\S]*Jetzt/))

test('the music is 2 dB down', () => assert.match(comp, /gain: -2/))

test('no clip runs out before its shot ends', () => {
  for (const s of shots.filter((s) => s.clip)) {
    const lastFrame = Math.round(s.from + (s.last - s.first) * (s.rate ?? 1))
    assert.ok(lastFrame <= clips[s.clip] - 1, `${s.clip} at ${beat(s.t)} needs frame ${lastFrame} of ${clips[s.clip]}`)
  }
})
