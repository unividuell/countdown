import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BURST_BANGS_S,
  BURST_BUZZ_HZ,
  BURST_THUD_HZ,
  CLICK_HZ,
  LATCH_HZ,
  REACHED_HZ,
  SECURED_HZ,
  playBurst,
  playClick,
  playLatch,
  playReached,
  playSecured,
} from '../pushSound'
import { bodies, graph, noises, resetGraph, sound, started } from '@/ui/__tests__/fakeGraph'

vi.mock('@/ui/audio', async () => (await import('@/ui/__tests__/fakeGraph')).audioMock)
vi.mock('@/ui/soundOutput', async () => (await import('@/ui/__tests__/fakeGraph')).soundOutputMock)

describe('pushSound', () => {
  beforeEach(resetGraph)

  it('a press latches: a snap, then a knock below the release', () => {
    playLatch()

    expect(noises).toHaveLength(1)
    expect(bodies().map(({ hz }) => hz)).toEqual([LATCH_HZ])
    expect(LATCH_HZ).toBeLessThan(CLICK_HZ)
  })

  it('a click knocks once', () => {
    playClick()

    expect(bodies().map(({ hz }) => hz)).toEqual([CLICK_HZ])
  })

  it('a burst is a short circuit: a buzz, sparks, and a bang on each flash', () => {
    playBurst()

    expect(started.map(({ hz }) => hz)).toEqual([
      ...BURST_BUZZ_HZ,
      ...BURST_BANGS_S.map(() => BURST_THUD_HZ),
    ])
    expect(started.slice(2).map(({ at }) => at)).toEqual(BURST_BANGS_S)
    // The sparks, then one crack per bang.
    expect(noises.map(({ at }) => at)).toEqual([0, ...BURST_BANGS_S])
  })

  it('reaching knocks a rising chord', () => {
    playReached()

    expect(bodies().map(({ hz }) => hz)).toEqual(REACHED_HZ)
  })

  it('securing ticks, then rings two bells', () => {
    playSecured()

    expect(noises).toHaveLength(1)
    expect(started.map(({ hz }) => hz)).toEqual(SECURED_HZ)
    expect(started[0]!.at).toBeGreaterThan(noises[0]!.at)
  })

  it('stays silent while the graph sleeps or is muted', () => {
    const all = [playLatch, playClick, playBurst, playReached, playSecured]

    graph.state = 'suspended'
    all.forEach((play) => play())
    resetGraph()
    sound.on = false
    all.forEach((play) => play())

    expect(started).toEqual([])
    expect(noises).toEqual([])
  })
})
