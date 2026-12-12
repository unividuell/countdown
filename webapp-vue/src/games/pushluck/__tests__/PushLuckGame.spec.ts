import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { gameProps } from '@/games/__tests__/gameFixtures'
import type { GameProps } from '@/games/GameProps'
import PushLuckBoard from '../PushLuckBoard.vue'
import PushLuckGame from '../PushLuckGame.vue'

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
    global: { stubs: { PushLuckBoard: true } },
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

  it('a guess of mine takes the board away', () => {
    expect(mountGame({ myGuess: {} }).findComponent(PushLuckBoard).exists()).toBe(false)
  })

  it('a closed round takes the board away', () => {
    expect(mountGame({ closed: true }).findComponent(PushLuckBoard).exists()).toBe(false)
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
