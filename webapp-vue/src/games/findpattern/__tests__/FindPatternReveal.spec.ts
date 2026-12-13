import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import FindPatternReveal from '@/games/findpattern/FindPatternReveal.vue'
import PatternGrid from '@/games/findpattern/PatternGrid.vue'
import {
  SOLUTION_DELAY_MS,
  TIP_COLUMN,
  VERDICT_MS,
  othersDelayMs,
} from '@/games/revealChoreography'
import {
  RECEDED_OPACITY,
  RECEDE_DELAY_MS,
  RECEDE_MS,
  RESTORE_AT_MS,
  RESTORE_MS,
  TILE_STEP_MS,
} from '@/games/findpattern/preview'
import type { ScoreRow } from '@/games/findpattern/scoreboard'
import type { FindPatternPayload, FindPatternSolution } from '@/games/findpattern/types'
import { ARMED_MS, TIMELINE_TIMERS, VERDICT_AT_MS } from '@/games/__tests__/timelineTiming'
import { playVerdict } from '@/ui/verdictSound'
import { soundOnStage } from '@/ui/useSoundAwake'
import { expectJudgesWithVerdict } from '@/games/__tests__/judgesWithVerdict'

/** The possibilities are told and the board is whole again: `find-pattern`'s story ends. */
const STORY_ENDS_MS = ARMED_MS + RESTORE_AT_MS + RESTORE_MS
const stopVerdict = vi.fn()
vi.mock('@/ui/verdictSound', () => ({ playVerdict: vi.fn(() => ({ stop: stopVerdict })) }))

const PAYLOAD: FindPatternPayload = {
  cols: 8,
  rows: 14,
  patternLength: 4,
}

const BOARD_SRC = 'blob:board'

const SOLUTION: FindPatternSolution = {
  blocks: Array.from({ length: 112 }, (_, index) => index % 4),
  pattern: [1, 2, 3, 0],
  palette: ['#ffffff', '#cccccc', '#999999', '#666666'],
  delta: 0.14,
  startIndices: [1, 5],
}

function row(over: Partial<ScoreRow> & { userId: string }): ScoreRow {
  return {
    name: over.userId,
    colorHex: '#7c3aed',
    ink: '#ffffff',
    chips: [],
    correct: true,
    gaveUp: false,
    durationLabel: null,
    points: 1,
    provisional: false,
    startIndex: 5,
    tick: 0,
    ...over,
  }
}

function mountReveal(
  rows: ScoreRow[],
  overrides: Partial<InstanceType<typeof FindPatternReveal>['$props']> = {},
) {
  return mount(FindPatternReveal, {
    props: {
      payload: PAYLOAD,
      solution: SOLUTION,
      boardSrc: BOARD_SRC,
      rows,
      mineUserId: 'mine',
      live: false,
      animate: false,
      won: null,
      ...overrides,
    },
  })
}

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
}

describe('FindPatternReveal', () => {
  afterEach(() => {
    setHidden(false)
    vi.restoreAllMocks()
  })

  it('lights the tone index of every cell that belongs to a possibility', () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    // startIndices 1 and 5, four cells each.
    expect(wrapper.findAll('[data-test^="pattern-number-"]')).toHaveLength(8)
    expect(wrapper.get('[data-test="pattern-number-1"]').text()).toBe('1')
    expect(wrapper.find('[data-test="pattern-number-40"]').exists()).toBe(false)
  })

  it('lets any cell be inspected and put away again', async () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    await wrapper.get('[data-test="pattern-cell-40"]').trigger('click')
    expect(wrapper.get('[data-test="pattern-number-40"]').text()).toBe('0')

    await wrapper.get('[data-test="pattern-cell-40"]').trigger('click')
    expect(wrapper.find('[data-test="pattern-number-40"]').exists()).toBe(false)
  })

  it('lets a possibility be switched off, like any other cell', async () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    await wrapper.get('[data-test="pattern-cell-1"]').trigger('click')

    expect(wrapper.find('[data-test="pattern-number-1"]').exists()).toBe(false)
  })

  it('draws my own tip outermost and the others inside it', () => {
    const wrapper = mountReveal([
      row({ userId: 'other', colorHex: '#00ff00', startIndex: 5 }),
      row({ userId: 'mine', colorHex: '#ff0000', startIndex: 5 }),
    ])

    const outlines = wrapper.findAll('[data-test="pattern-outline-5"]')
    expect(outlines).toHaveLength(2)
    expect(outlines[0]!.attributes('style')).toContain('#ff0000')
    expect(outlines[0]!.attributes('style')).toContain('top: 0px')
    expect(outlines[1]!.attributes('style')).toContain('#00ff00')
    expect(outlines[1]!.attributes('style')).toContain('top: 2px')
  })

  it('caps the reveal grid at the same width the board uses', () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    const frame = wrapper.findComponent(PatternGrid).element.parentElement
    expect(frame?.className).toContain('max-w-[22rem]')
  })

  it('never lays the palette out beside the board — always below, at every width', () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    expect(wrapper.html()).not.toContain('md:grid')
  })

  it('shows the palette with its indices and the round’s delta', () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    const tones = wrapper.findAll('[data-test="palette-tone"]')
    expect(tones).toHaveLength(4)
    expect(tones.map((tone) => tone.text())).toEqual(['0', '1', '2', '3'])
    expect(wrapper.get('[data-test="palette-delta"]').text()).toContain('0,14')
  })

  it('adapts each palette swatch’s ink to its own tone', () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    const tones = wrapper.findAll<HTMLElement>('[data-test="palette-tone"]')
    // White (#ffffff) reads dark, near-black (#666666) reads light — not the same ink throughout.
    expect(tones[0]!.element.style.color).not.toBe(tones[3]!.element.style.color)
  })

  it('carries the scoreboard, wired to the same rows, solution and settings', () => {
    const wrapper = mountReveal(
      [row({ userId: 'mine' }), row({ userId: 'other', points: 0, correct: false })],
      { live: true, animate: true },
    )

    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.find('[data-test="tip-mine"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-test="solution-chip"]').map((chip) => chip.text())).toEqual(
      SOLUTION.pattern.map(String),
    )
    expect(wrapper.find('[data-test="scoreboard-live"]').exists()).toBe(true)
    // `animate` reaches the scoreboard too — it has not had its own chance to fade in yet.
    expect(wrapper.get('tbody td').classes()).toContain('opacity-0')
  })

  it('draws the board from boardSrc, and shows no other picture', () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    expect(wrapper.findAll('img').map((img) => img.attributes('src'))).toEqual([BOARD_SRC])
  })

  it('is fully drawn at once when it is not a live reveal', () => {
    const wrapper = mountReveal([
      row({ userId: 'other', colorHex: '#00ff00', startIndex: 5, tick: 0 }),
      row({ userId: 'mine', colorHex: '#ff0000', startIndex: 5, tick: 1 }),
    ])

    for (const outline of wrapper.findAll('[data-test="pattern-outline-5"]')) {
      expect(outline.attributes('style')).toContain('transition-delay: 0ms')
    }
    expect(wrapper.get('[data-test="pattern-palette"]').classes()).toContain('opacity-100')
  })

  it('leaves the board whole and uncovered when it is not a live reveal', () => {
    const wrapper = mountReveal([row({ userId: 'mine' })])

    const grid = wrapper.findComponent(PatternGrid)
    expect(grid.props('imageOpacity')).toBe(1)
    expect(grid.props('tiles')).toEqual([])
    expect(wrapper.get('[data-test="pattern-number-1"]').attributes('style')).toContain(
      'transition-delay: 0ms',
    )
  })

  describe('as a live reveal', () => {
    beforeEach(() => {
      vi.useFakeTimers({
        toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'],
      })
      setHidden(false)
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it("stages every other player's outline on its own row's beat", () => {
      const wrapper = mountReveal(
        [
          row({ userId: 'other', colorHex: '#00ff00', startIndex: 5, tick: 1 }),
          row({ userId: 'mine', colorHex: '#ff0000', startIndex: 5, tick: 0 }),
        ],
        { animate: true },
      )

      const outlines = wrapper.findAll('[data-test="pattern-outline-5"]')
      expect(outlines[0]!.attributes('style')).toContain('transition-delay: 0ms')
      expect(outlines[1]!.attributes('style')).toContain(
        `transition-delay: ${othersDelayMs(1, TIP_COLUMN, 2)}ms`,
      )
    })

    it("keeps every other player's outline hidden until my verdict has rung out, mine never hidden", async () => {
      const wrapper = mountReveal(
        [
          row({ userId: 'other', colorHex: '#00ff00', startIndex: 5, tick: 1 }),
          row({ userId: 'mine', colorHex: '#ff0000', startIndex: 5, tick: 0 }),
        ],
        { animate: true },
      )

      const [mine, other] = wrapper.findAll('[data-test="pattern-outline-5"]')
      expect(mine!.classes()).toContain('opacity-100')
      expect(other!.classes()).toContain('opacity-0')

      vi.advanceTimersByTime(STORY_ENDS_MS + VERDICT_MS - 50)
      await wrapper.vm.$nextTick()
      expect(wrapper.findAll('[data-test="pattern-outline-5"]')[1]!.classes()).toContain(
        'opacity-0',
      )

      vi.advanceTimersByTime(50)
      await wrapper.vm.$nextTick()

      expect(wrapper.findAll('[data-test="pattern-outline-5"]')[1]!.classes()).toContain(
        'opacity-100',
      )
    })

    it('starts the possibilities hidden, then lights them on beat 3', async () => {
      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true })

      expect(wrapper.get('[data-test="pattern-number-1"]').classes()).toContain('opacity-0')

      vi.advanceTimersByTime(50)
      await wrapper.vm.$nextTick()

      expect(wrapper.get('[data-test="pattern-number-1"]').classes()).toContain('opacity-100')
    })

    it('lets the board step back while the possibilities uncover', async () => {
      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true })

      const grid = wrapper.findComponent(PatternGrid)
      // Still whole in the frame it mounts in — the clearing is a transition, and a transition needs a
      // painted „from“.
      expect(grid.props('imageOpacity')).toBe(1)

      vi.advanceTimersByTime(50)
      await wrapper.vm.$nextTick()

      expect(grid.props('imageOpacity')).toBe(RECEDED_OPACITY)
      expect(grid.props('imageFadeMs')).toBe(RECEDE_MS)
      expect(grid.props('imageFadeDelayMs')).toBe(RECEDE_DELAY_MS)
    })

    it('covers every cell of every possibility, in lockstep', async () => {
      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true })

      vi.advanceTimersByTime(50)
      await wrapper.vm.$nextTick()

      // startIndices 1 and 5: eight cells, and each possibility's own step lands together.
      const tiles = wrapper.findComponent(PatternGrid).props('tiles') ?? []
      expect(tiles.map((tile) => tile.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
      const byIndex = new Map(tiles.map((tile) => [tile.index, tile.delayMs]))
      expect(byIndex.get(1)).toBe(SOLUTION_DELAY_MS)
      expect(byIndex.get(5)).toBe(SOLUTION_DELAY_MS)
      expect(byIndex.get(4)).toBe(SOLUTION_DELAY_MS + 3 * TILE_STEP_MS)
    })

    it('lets each tone index arrive with its own block', async () => {
      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true })

      vi.advanceTimersByTime(50)
      await wrapper.vm.$nextTick()

      expect(wrapper.get('[data-test="pattern-number-1"]').attributes('style')).toContain(
        `transition-delay: ${SOLUTION_DELAY_MS}ms`,
      )
      expect(wrapper.get('[data-test="pattern-number-4"]').attributes('style')).toContain(
        `transition-delay: ${SOLUTION_DELAY_MS + 3 * TILE_STEP_MS}ms`,
      )
    })

    it('shows a cell inspected after the cascade at once, with no delay of its own', async () => {
      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true })

      vi.advanceTimersByTime(50)
      await wrapper.get('[data-test="pattern-cell-40"]').trigger('click')

      expect(wrapper.get('[data-test="pattern-number-40"]').attributes('style')).toContain(
        'transition-delay: 0ms',
      )
    })

    it('has the board whole again before the results land on it', async () => {
      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true })

      vi.advanceTimersByTime(50)
      await wrapper.vm.$nextTick()
      expect(wrapper.findComponent(PatternGrid).props('imageOpacity')).toBe(RECEDED_OPACITY)

      vi.advanceTimersByTime(RESTORE_AT_MS)
      await wrapper.vm.$nextTick()

      const grid = wrapper.findComponent(PatternGrid)
      expect(grid.props('imageOpacity')).toBe(1)
      expect(grid.props('imageFadeMs')).toBe(RESTORE_MS)
      // Coming back, the board leads and the tiles leave under it — no delay of their own.
      expect(grid.props('imageFadeDelayMs')).toBe(0)
    })

    it('starts the palette hidden, then fades it in on beat 3', async () => {
      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true })

      expect(wrapper.get('[data-test="pattern-palette"]').classes()).toContain('opacity-0')

      vi.advanceTimersByTime(50)
      await wrapper.vm.$nextTick()

      expect(wrapper.get('[data-test="pattern-palette"]').classes()).toContain('opacity-100')
    })

    it('skips straight to the end under reduced motion', () => {
      vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList)

      const wrapper = mountReveal(
        [
          row({ userId: 'other', colorHex: '#00ff00', startIndex: 5, tick: 1 }),
          row({ userId: 'mine', colorHex: '#ff0000', startIndex: 5, tick: 0 }),
        ],
        { animate: true },
      )

      expect(wrapper.get('[data-test="pattern-palette"]').classes()).toContain('opacity-100')
      for (const outline of wrapper.findAll('[data-test="pattern-outline-5"]')) {
        expect(outline.attributes('style')).toContain('transition-delay: 0ms')
      }
    })

    it('skips straight to the end in a background tab', () => {
      setHidden(true)

      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true })

      expect(wrapper.get('[data-test="pattern-palette"]').classes()).toContain('opacity-100')
    })
  })

  describe('verdict', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: TIMELINE_TIMERS })
      vi.mocked(playVerdict).mockClear()
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('plays mine once the possibilities are told and the board is whole again', () => {
      mountReveal([row({ userId: 'mine' })], { animate: true, won: true })
      vi.advanceTimersByTime(STORY_ENDS_MS - 50)
      expect(playVerdict).not.toHaveBeenCalled()

      vi.advanceTimersByTime(50)

      expect(playVerdict).toHaveBeenCalledExactlyOnceWith(true)
    })

    it('stays silent on a reload into a round already revealed', () => {
      mountReveal([row({ userId: 'mine' })], { animate: false, won: true })
      vi.advanceTimersByTime(VERDICT_AT_MS)

      expect(playVerdict).not.toHaveBeenCalled()
    })

    it('leaving cuts a verdict that is sounding', () => {
      const wrapper = mountReveal([row({ userId: 'mine' })], { animate: true, won: false })
      vi.advanceTimersByTime(STORY_ENDS_MS)
      wrapper.unmount()

      expect(stopVerdict).toHaveBeenCalled()
    })

    it('leaves the sound switch to the header, and asks it to wake the graph while here', () => {
      expect(mountReveal([]).find('button[aria-label="Ton"]').exists()).toBe(false)
      expect(soundOnStage.value).toBe(true)
    })
  })

  // The rule every reveal keeps — see `judgesWithVerdict`.
  it('judges with its verdict: its facts land with my row and its sound', async () => {
    vi.useFakeTimers({ toFake: [...TIMELINE_TIMERS, 'setInterval', 'clearInterval'] })
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList)
    try {
      await expectJudgesWithVerdict({
        mount: () =>
          mountReveal(
            [
              row({ userId: 'other', colorHex: '#00ff00', startIndex: 5, tick: 1 }),
              row({ userId: 'mine', colorHex: '#ff0000', startIndex: 5, tick: 0 }),
            ],
            { animate: true, won: true },
          ),
        mineUserId: 'mine',
        judging: () => false,
        verdict: 'sound',
      })
    } finally {
      vi.useRealTimers()
      vi.restoreAllMocks()
    }
  })
})
