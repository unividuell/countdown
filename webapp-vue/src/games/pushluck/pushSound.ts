/**
 * Drückeberger's voice, synthesised into `soundOutput` like the knock: nothing to load.
 *
 *   click     one short knock: survived, the risk climbs
 *   burst     a noise crack over a falling thump
 *   reached   four knocks rising, the last rings
 *   secured   „ka-ching“: a drawer tick, then two bells a third apart
 */
import { START_LOOKAHEAD_SECONDS } from '@/ui/audio'
import { soundGraph, soundOutput } from '@/ui/soundOutput'
import { QUIET, STOP_FADE_S, knocks } from '@/ui/woodKnock'

/** A5: brighter than Hochstapler's stop, a click rather than a cut. */
export const CLICK_HZ = 880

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

const BURST_NOISE_S = 0.35
const BURST_NOISE_HZ = 2500
/** The thump under the crack: 110 Hz falling to 40 Hz. */
export const BURST_THUMP_HZ = 110
const BURST_THUMP_TO_HZ = 40

/** The button bursts. */
export function playBurst(): void {
  const graph = soundGraph()
  if (!graph) return

  const at = graph.currentTime + START_LOOKAHEAD_SECONDS
  const bus = soundOutput(graph)

  noise(graph, bus, { at, seconds: BURST_NOISE_S, type: 'lowpass', hz: BURST_NOISE_HZ, peak: 0.5 })
  tone(graph, bus, { at, hz: BURST_THUMP_HZ, toHz: BURST_THUMP_TO_HZ, peak: 0.4, decayS: 0.25 })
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
