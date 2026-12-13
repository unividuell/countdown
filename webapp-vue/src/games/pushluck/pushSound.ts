/**
 * Drückeberger's voice, synthesised into `soundOutput` like the knock: nothing to load.
 *
 *   latch     the press: a snap, then a knock an octave below the release, like a pen clicking in
 *   click     one short knock, the release: survived, the risk climbs
 *   burst     a short circuit: a clipped mains buzz on a bad contact, crackling sparks, three
 *             bangs on the board's three flashes, then the buzz sags and dies
 *   reached   four knocks rising, the last rings
 *   secured   „ka-ching“: a drawer tick, then two bells a third apart
 */
import { START_LOOKAHEAD_SECONDS } from '@/ui/audio'
import { soundGraph, soundOutput } from '@/ui/soundOutput'
import { QUIET, STOP_FADE_S, knocks } from '@/ui/woodKnock'

/** A5: brighter than Hochstapler's stop, a click rather than a cut. */
export const CLICK_HZ = 880

/** A4: the press clicks in an octave below the release. */
export const LATCH_HZ = 440
const LATCH_SNAP_S = 0.01

/** The button is pressed: it latches until the roll shows and the click releases it. */
export function playLatch(): void {
  const graph = soundGraph()
  if (!graph) return

  const at = graph.currentTime + START_LOOKAHEAD_SECONDS
  noise(graph, soundOutput(graph), {
    at,
    seconds: LATCH_SNAP_S,
    type: 'bandpass',
    hz: 3000,
    peak: 0.2,
  })
  knocks(graph).knock(at, LATCH_HZ)
}

/** A click survived. */
export function playClick(): void {
  const graph = soundGraph()
  if (!graph) return

  knocks(graph).knock(graph.currentTime + START_LOOKAHEAD_SECONDS, CLICK_HZ)
}

/** One sine from 0 to [peak] and down to silence by `at + decayS`, its pitch gliding to [toHz]. */
function tone(
  graph: AudioContext,
  bus: AudioNode,
  voice: { at: number; hz: number; toHz?: number; peak: number; decayS: number },
): void {
  const { at, hz, toHz, peak, decayS } = voice
  const attackS = 0.003
  const end = at + attackS + decayS

  const level = graph.createGain()
  level.gain.setValueAtTime(0, at)
  level.gain.linearRampToValueAtTime(peak, at + attackS)
  level.gain.exponentialRampToValueAtTime(QUIET, end)
  level.gain.linearRampToValueAtTime(0, end + STOP_FADE_S)
  level.connect(bus)

  const oscillator = graph.createOscillator()
  oscillator.frequency.setValueAtTime(hz, at)
  if (toHz !== undefined) oscillator.frequency.exponentialRampToValueAtTime(toHz, end)
  oscillator.connect(level)
  oscillator.start(at)
  oscillator.stop(end + STOP_FADE_S)
}

/** White noise falling off quadratically over [seconds], through one filter. */
function noise(
  graph: AudioContext,
  bus: AudioNode,
  shot: { at: number; seconds: number; type: BiquadFilterType; hz: number; peak: number },
): void {
  const { at, seconds, type, hz, peak } = shot

  // Integer length: a fractional index into a Float32Array is silently dropped.
  const length = Math.ceil(graph.sampleRate * seconds)
  const buffer = graph.createBuffer(1, length, graph.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2
  }

  const source = graph.createBufferSource()
  source.buffer = buffer

  const filter = graph.createBiquadFilter()
  filter.type = type
  filter.frequency.value = hz

  const level = graph.createGain()
  level.gain.value = peak

  source.connect(filter).connect(level).connect(bus)
  source.start(at)
  source.stop(at + seconds)
}

/** When the bangs fall after the burst shows: on the board's three flashes. */
export const BURST_BANGS_S = [0, 0.35, 0.7]
const BURST_BANG_PEAKS = [0.6, 0.5, 0.4]
/** The arc: mains hum and its octave. */
export const BURST_BUZZ_HZ = [100, 50]
/** Each bang's thud, falling to 35 Hz. */
export const BURST_THUD_HZ = 90
const BURST_S = 1.0
/** From here the buzz sags in pitch until it dies. */
const BURST_SAG_S = 0.7

/** A hard clip: turns the clean hum into a snarling arc. */
function clip(graph: AudioContext): WaveShaperNode {
  const curve = new Float32Array(1024)
  for (let i = 0; i < curve.length; i++) {
    curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 12)
  }

  const shaper = graph.createWaveShaper()
  shaper.curve = curve
  shaper.oversample = '4x'
  return shaper
}

/** The arc: saw + square, clipped, gated on and off at random like a bad contact. */
function buzz(graph: AudioContext, bus: AudioNode, at: number): void {
  const gate = graph.createGain()
  gate.gain.setValueAtTime(0, at)

  // The contact flutters: 8–30 ms on, 5–40 ms off; louder around each bang.
  let t = at
  while (t < at + BURST_S) {
    const near = BURST_BANGS_S.some((bang) => Math.abs(t - at - bang) < 0.08)
    gate.gain.setValueAtTime(near ? 0.35 : 0.12 + Math.random() * 0.12, t)
    t += 0.008 + Math.random() * 0.022
    gate.gain.setValueAtTime(0, t)
    t += 0.005 + Math.random() * 0.035
  }
  gate.gain.setValueAtTime(0, at + BURST_S)

  const highpass = graph.createBiquadFilter()
  highpass.type = 'highpass'
  highpass.frequency.value = 80

  const mix = graph.createGain()
  mix.gain.value = 0.5
  mix.connect(clip(graph)).connect(highpass).connect(gate).connect(bus)

  BURST_BUZZ_HZ.forEach((hz, i) => {
    const oscillator = graph.createOscillator()
    oscillator.type = i === 0 ? 'sawtooth' : 'square'
    oscillator.frequency.setValueAtTime(hz, at)
    oscillator.frequency.setValueAtTime(hz, at + BURST_SAG_S)
    oscillator.frequency.exponentialRampToValueAtTime(hz * 0.38, at + BURST_S)
    oscillator.connect(mix)
    oscillator.start(at)
    oscillator.stop(at + BURST_S + STOP_FADE_S)
  })
}

/** Sparks: sparse clicks of bright noise over the whole burst, thinning out. */
function sparks(graph: AudioContext, bus: AudioNode, at: number): void {
  const length = Math.ceil(graph.sampleRate * BURST_S)
  const buffer = graph.createBuffer(1, length, graph.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    samples[i] = Math.random() < 0.004 ? (Math.random() * 2 - 1) * (1 - (0.5 * i) / length) : 0
  }

  const source = graph.createBufferSource()
  source.buffer = buffer

  const band = graph.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 3500
  band.Q.value = 0.8

  const level = graph.createGain()
  level.gain.value = 3

  source.connect(band).connect(level).connect(bus)
  source.start(at)
}

/** The button bursts: a short circuit. */
export function playBurst(): void {
  const graph = soundGraph()
  if (!graph) return

  const at = graph.currentTime + START_LOOKAHEAD_SECONDS
  const bus = soundOutput(graph)

  buzz(graph, bus, at)
  sparks(graph, bus, at)
  BURST_BANGS_S.forEach((offset, i) => {
    const peak = BURST_BANG_PEAKS[i]!
    noise(graph, bus, { at: at + offset, seconds: 0.06, type: 'highpass', hz: 200, peak })
    tone(graph, bus, {
      at: at + offset,
      hz: BURST_THUD_HZ,
      toHz: 35,
      peak: peak * 0.8,
      decayS: 0.12,
    })
  })
}

/** G5 C6 E6 G6: a major chord climbing, an octave above the reveal's verdict. */
export const REACHED_HZ = [783.99, 1046.5, 1318.51, 1567.98]
const REACHED_STAGGER_S = 0.08

/** The hidden target is reached. */
export function playReached(): void {
  const graph = soundGraph()
  if (!graph) return

  const at = graph.currentTime + START_LOOKAHEAD_SECONDS
  const { knock } = knocks(graph)
  REACHED_HZ.forEach((hz, i) => knock(at + i * REACHED_STAGGER_S, hz, i === REACHED_HZ.length - 1))
}

/** E7 then G#7: the register's bell, a major third up. */
export const SECURED_HZ = [2637.02, 3322.44]
const SECURED_TICK_S = 0.015
const SECURED_BELL_AT_S = 0.05
const SECURED_GAP_S = 0.09

/** The clicks are secured. */
export function playSecured(): void {
  const graph = soundGraph()
  if (!graph) return

  const at = graph.currentTime + START_LOOKAHEAD_SECONDS
  const bus = soundOutput(graph)

  noise(graph, bus, { at, seconds: SECURED_TICK_S, type: 'highpass', hz: 4000, peak: 0.15 })
  SECURED_HZ.forEach((hz, i) =>
    tone(graph, bus, {
      at: at + SECURED_BELL_AT_S + i * SECURED_GAP_S,
      hz,
      peak: 0.1,
      decayS: 0.6,
    }),
  )
}
