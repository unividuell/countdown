import { test } from 'node:test'
import assert from 'node:assert'
import { audioArgs } from './audio.mjs'

test('plain music stays one input', () => assert.deepEqual(audioArgs({ music: 'm.mp3' }), ['-i', 'm.mp3', '-map', '1:a']))

test('the gag is mixed over ducked music', () => {
  const a = audioArgs({
    music: 'm.mp3',
    overlays: [{ src: 'g.flac', at: 80.75, from: 1.75, duck: { level: 0.2, down: 0.3, up: 0.6, until: 82.94 } }],
  }).join(' ')
  assert.match(a, /-i g\.flac/)
  assert.match(a, /atrim=start=1\.75/)
  assert.match(a, /adelay=80750/)
  assert.match(a, /amix=inputs=2:normalize=0/)
  assert.match(a, /80\.45/)
  assert.match(a, /82\.94/)
})

test('an overlay can be raised in dB', () => {
  const a = audioArgs({ music: 'm.mp3', overlays: [{ src: 'g.flac', at: 1, gain: 18 }] }).join(' ')
  assert.match(a, /\[2:a\][^;]*volume=18dB/)
})

test('the music can be lowered in dB', () => {
  const a = audioArgs({ music: 'm.mp3', gain: -2 }).join(' ')
  assert.match(a, /\[1:a\][^;]*volume=-2dB/)
  assert.match(a, /-map \[a\]/)
})

test('gain and ducking share the music chain', () => {
  const a = audioArgs({ music: 'm.mp3', gain: -2, overlays: [{ src: 'g.flac', at: 5, duck: { level: 0.2, down: 0.3, up: 0.6, until: 7 } }] }).join(' ')
  assert.match(a, /\[1:a\]volume=-2dB,volume='if/)
})
