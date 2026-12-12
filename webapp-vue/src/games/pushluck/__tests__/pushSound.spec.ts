import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BURST_THUMP_HZ,
  CLICK_HZ,
  REACHED_HZ,
  SECURED_HZ,
  playBurst,
  playClick,
  playReached,
  playSecured,
} from '../pushSound'
import { bodies, graph, noises, resetGraph, sound, started } from '@/ui/__tests__/fakeGraph'

vi.mock('@/ui/audio', async () => (await import('@/ui/__tests__/fakeGraph')).audioMock)
vi.mock('@/ui/soundOutput', async () => (await import('@/ui/__tests__/fakeGraph')).soundOutputMock)

describe('pushSound', () => {
  beforeEach(resetGraph)

  it('a click knocks once', () => {
    playClick()

    expect(bodies().map(({ hz }) => hz)).toEqual([CLICK_HZ])
  })

  it('a burst is noise over a thump', () => {
    playBurst()

    expect(noises).toHaveLength(1)
    expect(started.map(({ hz }) => hz)).toEqual([BURST_THUMP_HZ])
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
    const all = [playClick, playBurst, playReached, playSecured]

    graph.state = 'suspended'
    all.forEach((play) => play())
    resetGraph()
    sound.on = false
    all.forEach((play) => play())

    expect(started).toEqual([])
    expect(noises).toEqual([])
  })
})
