import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { testTimeline } from '@/games/__tests__/timelineTiming'
import PushLuckTrails from '../PushLuckTrails.vue'
import type { ScoreRow } from '../scoreboard'
import { trailOf } from '../trail'

/** A row whose run is [rolls] on a 1 % staircase. */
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

function mountTrails(rows: ScoreRow[], target: number | null = null) {
  return mount(PushLuckTrails, {
    global: { provide: testTimeline(false).provide },
    props: { rows, target, mineUserId: 'me' },
  })
}

const opacity = (dot: { element: Element }) => Number((dot.element as HTMLElement).style.opacity)

describe('PushLuckTrails', () => {
  it('one trail per player, one dot per click', () => {
    const w = mountTrails([row('me', [50, 50]), row('b', [50]), row('c', [50, 50, 50])])

    expect(w.findAll('[data-test^="trail-"]')).toHaveLength(3)
    expect(w.get('[data-test="trail-c"]').findAll('[data-test="dot"]')).toHaveLength(3)
  })

  it('a roll at the risk glows hotter than one far above it', () => {
    const w = mountTrails([row('me', [0]), row('b', [50])])

    const hot = w.get('[data-test="trail-me"] [data-test="dot"]')
    const cool = w.get('[data-test="trail-b"] [data-test="dot"]')

    expect(opacity(hot)).toBeGreaterThan(opacity(cool))
  })

  it('a burst run ends in its burst mark, a secured one in a check', () => {
    const w = mountTrails([
      row('me', [50, 50, 50], { points: 1 }),
      row('b', [50, 0], { burst: true }),
    ])

    const burstDots = w.get('[data-test="trail-b"]').findAll('[data-test="dot"]')

    expect(burstDots.at(-1)!.attributes()).toHaveProperty('data-burst')
    expect(w.get('[data-test="trail-b"]').find('[data-test="end"]').exists()).toBe(false)
    expect(w.get('[data-test="trail-me"]').find('[data-test="end"]').exists()).toBe(true)
    expect(w.text()).not.toMatch(/💥|✓/u)
  })

  it('a head numbers the levels, the target in gold', () => {
    const w = mountTrails([row('me', [50, 50, 50])], 4)

    expect(w.findAll('[data-test="level"]').map((level) => level.text())).toEqual([
      '1',
      '2',
      '3',
      '4',
    ])
    expect(w.findAll('[data-test="level"]')[3]!.classes()).toContain('trail-goal-text')
  })

  it('a long head labels the first and every fifth level', () => {
    const w = mountTrails([row('me', Array<number>(23).fill(99))])

    const labels = w.findAll('[data-test="level"]').map((level) => level.text())

    expect(labels.filter((label) => label !== '')).toEqual(['1', '5', '10', '15', '20'])
  })

  it('a legend runs from close to safe', () => {
    const text = mountTrails([row('me', [50])])
      .get('[data-test="legend"]')
      .text()

    expect(text).toMatch(/^knapp.*locker$/su)
  })

  it('phase one draws the gold column after dot N, and says N', () => {
    const w = mountTrails([row('me', [50, 50, 50, 50])], 4)

    const line = w.get('[data-test="goal-line"]').element as HTMLElement
    const fourth = w.findAll('[data-test="dot"]')[3]!.element as HTMLElement

    expect(line.style.gridColumn).toBe(fourth.style.gridColumn)
    expect(w.get('[data-test="goal"]').text()).toBe('Ziel: 4 Klicks')
  })

  it('phase two draws no gold column', () => {
    const w = mountTrails([row('me', [50, 50, 50, 50])], null)

    expect(w.find('[data-test="goal-line"]').exists()).toBe(false)
    expect(w.find('[data-test="goal"]').exists()).toBe(false)
  })

  it('an unreadable outcome still shows its dots, without an end mark', () => {
    const w = mountTrails([row('me', [50, 50], { clicks: null })])

    expect(w.findAll('[data-test="dot"]')).toHaveLength(2)
    expect(w.find('[data-test="end"]').exists()).toBe(false)
  })

  it('every name looks the same, none is a button', () => {
    const w = mountTrails([row('me', [50]), row('b', [50])])

    expect(w.get('[data-test="trail-me"] [data-test="name"]').classes()).toEqual(
      w.get('[data-test="trail-b"] [data-test="name"]').classes(),
    )
    expect(w.find('button').exists()).toBe(false)
  })
})
