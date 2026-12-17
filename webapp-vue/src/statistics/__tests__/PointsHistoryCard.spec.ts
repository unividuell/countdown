import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import type { PointsHistory, RosterMemberResponse } from '@/api/types'
import * as motion from '@/ui/motion'
import { useEntrance } from '@/ui/chart/useEntrance'
import PointsHistoryCard from '../PointsHistoryCard.vue'

// happy-dom has no layout; give the chart a 340 x 200 box.
vi.mock('@vueuse/core', () => ({ useElementSize: () => ({ width: ref(340), height: ref(200) }) }))
vi.mock('@/ui/chart/useEntrance', () => ({ useEntrance: vi.fn() }))

const progress = ref(1)
const playing = ref(false)
const play = vi.fn()
const pause = vi.fn()

beforeEach(() => {
  progress.value = 1
  playing.value = false
  play.mockReset()
  pause.mockReset()
  vi.mocked(useEntrance).mockReturnValue({ progress, playing, play, pause })
  vi.spyOn(motion, 'prefersReducedMotion').mockReturnValue(false)
})

const member = (userId: string, shortName: string): RosterMemberResponse => ({
  userId,
  shortName,
  fullName: shortName,
  bgColorHex: userId === 'u-fry' ? '#e4572e' : '#7b4fa3',
  points: { stable: 0 },
  streak: 0,
})
const members = [member('u-leela', 'Leel'), member('u-fry', 'Fry'), member('u-kif', 'Kif')]

const history: PointsHistory = {
  rounds: [
    { number: -6, awardRule: 'ALL_QUALIFYING', game: 'Muster' },
    { number: -5, awardRule: 'ALL_QUALIFYING', game: 'Muster' },
    { number: -3, awardRule: 'CLOSEST_ONLY', game: 'Muster' },
  ],
  // Kif never scored.
  points: { 'u-fry': [1, 0, 5], 'u-leela': [1, 1, 0] },
}

const make = (props: Partial<{ history: PointsHistory; meId: string | undefined }> = {}) =>
  mount(PointsHistoryCard, { props: { history, members, meId: 'u-fry', ...props } })
type Card = ReturnType<typeof make>

const chip = (w: Card, name: string) =>
  w.findAll('[data-test="points-legend"] button').find((b) => b.text() === name)!
const pressed = (w: Card) =>
  w
    .findAll('[data-test="points-legend"] button')
    .filter((b) => b.attributes('aria-pressed') === 'true')
    .map((b) => b.text())
const ends = (w: Card) => w.findAll('[data-test="line-end"]').map((t) => t.text())

describe('PointsHistoryCard', () => {
  it('lists all players in roster order', () => {
    const names = make()
      .findAll('[data-test="points-legend"] button')
      .map((b) => b.text())
    expect(names).toEqual(['Leel', 'Fry', 'Kif'])
  })

  it('draws each line in its player’s colour', () => {
    const fry = make().get('[data-test="line"][data-key="u-fry"]')
    expect(fry.attributes('style')).toContain('#e4572e')
  })

  it('starts with the viewer selected, and their sum at the line’s end', () => {
    const w = make()
    expect(pressed(w)).toEqual(['Fry'])
    expect(ends(w)).toContain('Fry 6')
    expect(ends(w)).toContain('Leel')
  })

  it('tells the sums of those selected, or of all', async () => {
    const w = make()
    const told = () => w.get('[role="img"]').attributes('aria-label')
    expect(told()).toBe('Punkteverlauf: Fry 6')
    await chip(w, 'Fry').trigger('click')
    expect(told()).toBe('Punkteverlauf: Leel 2, Fry 6, Kif 0')
  })

  it('starts with everyone alike when the viewer does not play', () => {
    expect(pressed(make({ meId: 'u-admin' }))).toEqual([])
    expect(pressed(make({ meId: undefined }))).toEqual([])
  })

  it('adds and removes players', async () => {
    const w = make()
    await chip(w, 'Leel').trigger('click')
    expect(pressed(w)).toEqual(['Leel', 'Fry'])
    expect(ends(w)).toContain('Leel 2')

    await chip(w, 'Fry').trigger('click')
    expect(pressed(w)).toEqual(['Leel'])
  })

  it('shows all lines alike once the last one is deselected', async () => {
    const w = make()
    await chip(w, 'Fry').trigger('click')
    expect(pressed(w)).toEqual([])
    expect(w.findAll('[data-test="line"][data-faded="true"]')).toHaveLength(0)
  })

  it('fades the others behind a selection', () => {
    const faded = make()
      .findAll('[data-test="line"][data-faded="true"]')
      .map((l) => l.attributes('data-key'))
    expect(faded).toEqual(['u-leela', 'u-kif'])
  })

  it('marks where phase two begins', () => {
    expect(make().get('[data-test="line-marker"]').text()).toBe('Phase 2')
  })

  it.each([
    ['only phase one', 'ALL_QUALIFYING'],
    ['only phase two', 'CLOSEST_ONLY'],
  ] as const)('has no marker in %s', (_name, awardRule) => {
    const rounds = history.rounds.map((r) => ({ ...r, awardRule }))
    const w = make({ history: { ...history, rounds } })
    expect(w.find('[data-test="line-marker"]').exists()).toBe(false)
  })

  it('replays at rest, pauses while running and goes on when paused', async () => {
    const w = make()
    const button = w.get('[data-test="points-play"]')
    expect(button.attributes('aria-label')).toBe('Nochmal abspielen')
    await button.trigger('click')
    expect(play).toHaveBeenCalledTimes(1)

    progress.value = 0.5
    playing.value = true
    await nextTick()
    expect(button.attributes('aria-label')).toBe('Pause')
    await button.trigger('click')
    expect(pause).toHaveBeenCalledTimes(1)

    playing.value = false
    await nextTick()
    expect(button.attributes('aria-label')).toBe('Weiter')
    await button.trigger('click')
    expect(play).toHaveBeenCalledTimes(2)
  })

  it('offers no replay under reduced motion', () => {
    vi.mocked(motion.prefersReducedMotion).mockReturnValue(true)
    expect(make().find('[data-test="points-play"]').exists()).toBe(false)
  })

  it.each([true, false])('counts up with the line (playing: %s)', (running) => {
    playing.value = running // paused, it names the round it stands at
    progress.value = 0.5 // between -5 and -3: two rounds are through
    const w = make()
    expect(ends(w)).toContain('Fry 1')
    expect(w.text()).toContain('Runde −5')
  })

  it('says so before the first round is finished', () => {
    const w = make({ history: { rounds: [], points: {} } })
    expect(w.text()).toContain('Noch keine Runde abgeschlossen')
    expect(w.find('[data-test="points-legend"]').exists()).toBe(false)
  })
})
