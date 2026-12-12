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

  it('the legend first, then the levels, then the trails', () => {
    const w = mountTrails([row('me', [50, 50]), row('b', [50])])
    const order = w.findAll('[data-test="legend"], [data-test^="trail-"], [data-test="head"]')

    expect(order.map((el) => el.attributes('data-test'))).toEqual([
      'legend',
      'head',
      'trail-me',
      'trail-b',
    ])
  })

  it('a legend runs from safe to close', () => {
    const text = mountTrails([row('me', [50])])
      .get('[data-test="legend"]')
      .text()

    expect(text).toMatch(/^locker.*knapp$/su)
  })

  it('a secured run rings the level it secured', () => {
    const w = mountTrails([row('me', [50, 50, 50], { points: 1 })])

    const third = w.findAll('[data-test="dot"]')[2]!.element.parentElement!

    expect(third.querySelector('[data-test="end"]')).not.toBeNull()
    expect(w.findAll('[data-test="end"]')).toHaveLength(1)
  })

  it('the ring is green where secured, gold where N was reached', () => {
    const secured = mountTrails([row('me', [50, 50, 50], { points: 0 })])
    const reached = mountTrails([row('me', [50, 50, 50], { points: 1 })], 3)

    expect(secured.get('[data-test="end"]').classes()).toContain('trail-secured')
    expect(reached.get('[data-test="end"]').classes()).toContain('trail-reached')
  })

  it('phase one heads at least up to N, without a line or a goal text', () => {
    const w = mountTrails([row('me', [50, 0], { burst: true })], 6)

    expect(w.findAll('[data-test="level"]')).toHaveLength(6)
    expect(w.text()).not.toContain('Ziel')
    expect(w.find('[data-test="goal-line"]').exists()).toBe(false)
  })

  it('phase two marks no level in gold', () => {
    const w = mountTrails([row('me', [50, 50, 50, 50])], null)

    expect(w.find('.trail-goal-text').exists()).toBe(false)
  })

  it('an unreadable outcome still shows its dots, without an end mark', () => {
    const w = mountTrails([row('me', [50, 50], { clicks: null })])

    expect(w.findAll('[data-test="dot"]')).toHaveLength(2)
    expect(w.find('[data-test="end"]').exists()).toBe(false)
  })

  it('rings the phase-two winner strong, the beaten secured ones light', () => {
    const w = mountTrails([row('me', [50, 50, 50], { points: 1 }), row('b', [50], { points: 0 })])

    expect(w.get('[data-test="trail-me"] [data-test="end"]').classes()).toContain(
      'trail-secured-winner',
    )
    expect(w.get('[data-test="trail-b"] [data-test="end"]').classes()).toContain('trail-secured')
  })

  it('outlines every dot but the ringed one', () => {
    const w = mountTrails([row('me', [50, 50, 50], { points: 1 })])

    expect(w.findAll('[data-test="outline"]')).toHaveLength(2)
    expect(w.findAll('[data-test="end"]')).toHaveLength(1)
  })

  it('names no one on screen; each trail and the legend take a player colour', () => {
    const w = mountTrails([
      row('b', [50], { colorHex: '#aa0000' }),
      row('me', [50], { colorHex: '#00aa00' }),
    ])
    const hexOf = (el: { element: Element }) => (el.element as HTMLElement).style.backgroundColor

    expect(w.get('[data-test="trail-b"] [data-test="name"]').classes()).toContain('sr-only')
    expect(hexOf(w.get('[data-test="trail-b"] [data-test="dot"]'))).toBe('#aa0000')
    expect(w.get('[data-test="legend"]').findAll('span[style]').map(hexOf)).toEqual(
      Array(5).fill('#00aa00'),
    )
    expect(w.find('button').exists()).toBe(false)
  })
})
