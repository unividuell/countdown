import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { expectJudgesWithVerdict } from '@/games/__tests__/judgesWithVerdict'
import { TIMELINE_TIMERS } from '@/games/__tests__/timelineTiming'
import PushLuckReveal from '../PushLuckReveal.vue'
import type { ScoreRow } from '../scoreboard'
import { trailOf } from '../trail'
import type { PushLuckSolution } from '../types'

vi.mock('@/ui/verdictSound', () => ({ playVerdict: vi.fn(() => ({ stop: vi.fn() })) }))

const PHASE_ONE: PushLuckSolution = { target: 4 }
const PHASE_TWO = null

function row(userId: string, rolls: number[], over: Partial<ScoreRow> = {}): ScoreRow {
  return {
    userId,
    name: userId,
    colorHex: '#336699',
    ink: '#ffffff',
    points: 0,
    provisional: false,
    durationLabel: null,
    tick: 0,
    clicks: rolls.length,
    burst: false,
    trail: trailOf(rolls, 1),
    ...over,
  }
}

const MINE = row('me', [50, 50, 50, 50], { points: 1 })
const BURST = row('them', [50, 50, 50, 50, 50, 50, 50, 50, 0], { burst: true, tick: 1 })

function mountReveal(solution: PushLuckSolution | null) {
  return mount(PushLuckReveal, {
    props: {
      solution,
      rows: [MINE, BURST],
      mineUserId: 'me',
      live: false,
      animate: false,
    },
  })
}

describe('PushLuckReveal', () => {
  it('draws the trails without the board’s square frame', () => {
    const w = mountReveal(PHASE_ONE)

    expect(w.find('[data-test="trail-me"]').exists()).toBe(true)
    expect(w.find('[data-test="push-luck-frame"]').exists()).toBe(false)
  })

  it('phase one names the target over the level column', () => {
    expect(mountReveal(PHASE_ONE).get('[data-test="push-luck-target"]').text()).toBe('4')
  })

  it('phase two has no target', () => {
    const w = mountReveal(PHASE_TWO)

    expect(w.text()).not.toContain('Ziel')
    expect(w.find('[data-test="push-luck-target"]').exists()).toBe(false)
  })

  it('the scoreboard shows the level kept, a dash for a burst', () => {
    const w = mountReveal(PHASE_TWO)

    expect(w.get('[data-test="cell-level-me"]').text()).toBe('4')
    expect(w.get('[data-test="cell-level-them"]').text()).toBe('—')
  })

  it('no name is a button', () => {
    expect(mountReveal(PHASE_TWO).find('button').exists()).toBe(false)
  })

  // The rule every reveal keeps — see `judgesWithVerdict`.
  it('judges with its verdict: my row and the target land silently, the others after', async () => {
    vi.useFakeTimers({ toFake: [...TIMELINE_TIMERS, 'setInterval', 'clearInterval'] })
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList)
    try {
      await expectJudgesWithVerdict({
        mount: () =>
          mount(PushLuckReveal, {
            props: {
              solution: PHASE_ONE,
              rows: [MINE, BURST],
              mineUserId: 'me',
              live: false,
              animate: true,
            },
          }),
        mineUserId: 'me',
        // The target sits in the table's head, which the shared scoreboard times itself.
        judging: () => false,
        verdict: 'silent',
      })
    } finally {
      vi.useRealTimers()
      vi.restoreAllMocks()
    }
  })

  it('the others’ trails land after mine', async () => {
    vi.useFakeTimers({ toFake: [...TIMELINE_TIMERS, 'setInterval', 'clearInterval'] })
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList)
    try {
      const w = mount(PushLuckReveal, {
        props: {
          solution: PHASE_TWO,
          rows: [MINE, BURST],
          mineUserId: 'me',
          live: false,
          animate: true,
        },
      })
      const shown = (userId: string) =>
        w.get(`[data-test="trail-${userId}"]`).classes('opacity-100')

      expect(shown('me')).toBe(false)
      expect(shown('them')).toBe(false)

      await vi.advanceTimersByTimeAsync(300)
      expect(shown('me')).toBe(true)
      expect(shown('them')).toBe(false)

      await vi.advanceTimersByTimeAsync(1_000)
      expect(shown('them')).toBe(true)
    } finally {
      vi.useRealTimers()
      vi.restoreAllMocks()
    }
  })
})
