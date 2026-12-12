import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { gameEntry, gameProps } from '@/games/__tests__/gameFixtures'
import type { GameProps } from '@/games/GameProps'
import { gameComponents } from '@/games/registry'
import PushLuckBoard, { SHATTER_MS } from '../PushLuckBoard.vue'
import PushLuckGame from '../PushLuckGame.vue'
import PushLuckReveal from '../PushLuckReveal.vue'
import type { ScoreRow } from '../scoreboard'

enableAutoUnmount(afterEach)

const PAYLOAD = { stepPercent: 1, cashOut: false }
const STEPS = [{ input: null, answer: { burst: false, reached: false } }]

function mountGame(over: Partial<GameProps> = {}) {
  return mount(PushLuckGame, {
    props: gameProps({
      payload: PAYLOAD,
      awardRule: 'ALL_QUALIFYING',
      awardPoints: 1,
      closed: false,
      steps: STEPS,
      ...over,
    }),
    global: { stubs: { PushLuckBoard: true, PushLuckReveal: true } },
  })
}

describe('PushLuckGame', () => {
  it('an unreadable payload says so', () => {
    expect(mountGame({ payload: { stepPercent: 'x' } }).text()).toContain(
      'Diese Runde lässt sich hier nicht anzeigen.',
    )
  })

  it('shows the board while not done', () => {
    const board = mountGame().getComponent(PushLuckBoard)

    expect(board.props('payload')).toEqual(PAYLOAD)
    expect(board.props('steps')).toEqual(STEPS)
    expect(board.props('submitted')).toBe(false)
  })

  it('a guess of mine shows the reveal instead of the board', () => {
    const w = mountGame({ myGuess: {} })

    expect(w.findComponent(PushLuckBoard).exists()).toBe(false)
    expect(w.findComponent(PushLuckReveal).exists()).toBe(true)
  })

  it('a closed round shows the reveal instead of the board', () => {
    const w = mountGame({ closed: true })

    expect(w.findComponent(PushLuckBoard).exists()).toBe(false)
    expect(w.findComponent(PushLuckReveal).exists()).toBe(true)
  })

  it('the reveal gets the rows, the target, and is live only under CLOSEST_ONLY', () => {
    const entry = gameEntry({
      userId: 'me',
      outcome: { clicks: 2, burst: false },
      steps: [{ roll: 50 }, { roll: 50 }],
      points: 1,
    })
    const reveal = mountGame({
      closed: true,
      entries: [entry],
      mineUserId: 'me',
      solution: { target: 4 },
      awardRule: 'CLOSEST_ONLY',
    }).getComponent(PushLuckReveal)

    expect(reveal.props('solution')).toEqual({ target: 4 })
    expect(reveal.props('rows').map((row: ScoreRow) => row.clicks)).toEqual([2])
    expect(reveal.props('live')).toBe(true)
    expect(reveal.props('animate')).toBe(false)
  })

  it('a live burst keeps the board until it has shattered', async () => {
    vi.useFakeTimers()
    try {
      const w = mountGame()

      w.getComponent(PushLuckBoard).vm.$emit('shatter')
      await w.setProps({ myGuess: {} })
      await vi.advanceTimersByTimeAsync(SHATTER_MS - 1)
      expect(w.findComponent(PushLuckBoard).exists()).toBe(true)
      expect(w.findComponent(PushLuckReveal).exists()).toBe(false)

      await vi.advanceTimersByTimeAsync(1)
      expect(w.findComponent(PushLuckBoard).exists()).toBe(false)
      expect(w.getComponent(PushLuckReveal).props('animate')).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('is in the registry', () => {
    expect(gameComponents['push-luck']).toBe(PushLuckGame)
  })

  it("the board's step and guess are passed up", () => {
    const w = mountGame()
    const board = w.getComponent(PushLuckBoard)

    board.vm.$emit('skip', 1)
    board.vm.$emit('guess', {})

    expect(w.emitted('skip')).toEqual([[1]])
    expect(w.emitted('guess')).toEqual([[{}]])
  })
})
