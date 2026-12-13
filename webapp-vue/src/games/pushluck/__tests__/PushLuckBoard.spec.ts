import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import type { StepView } from '@/api/types'
import PushLuckBoard, { MIN_ROLL_MS } from '../PushLuckBoard.vue'
import { glowOf } from '../glow'
import { playBlow, playClick, playLatch, playReached, playSecured } from '../pushSound'
import type { PushLuckPayload } from '../types'

vi.mock('../pushSound', () => ({
  playLatch: vi.fn(),
  playClick: vi.fn(),
  playBlow: vi.fn(),
  playReached: vi.fn(),
  playSecured: vi.fn(),
}))

enableAutoUnmount(afterEach)

const PHASE_ONE: PushLuckPayload = { stepPercent: 1, cashOut: false }
const PHASE_TWO: PushLuckPayload = { stepPercent: 1, cashOut: true }

const SURVIVED: StepView = { input: null, answer: { blown: false, reached: false } }
const BLOW: StepView = { input: null, answer: { blown: true, reached: false } }
const REACHED: StepView = { input: null, answer: { blown: false, reached: true } }

function survived(n: number): StepView[] {
  return Array.from({ length: n }, () => SURVIVED)
}

type Board = ReturnType<typeof mountBoard>

function mountBoard(over: Partial<InstanceType<typeof PushLuckBoard>['$props']> = {}) {
  return mount(PushLuckBoard, {
    props: {
      payload: PHASE_ONE,
      steps: [] as StepView[],
      disabled: false,
      submitted: false,
      awardRule: null,
      awardPoints: null,
      ...over,
    },
  })
}

/** The board's own, or a host's around it. */
type Mounted = Pick<Board, 'get' | 'find'>

const button = (w: Mounted) => w.get('[data-test="push-luck-button"]')
const secure = (w: Mounted) => w.find('[data-test="push-luck-secure"]')
const resend = (w: Mounted) => w.find('[data-test="push-luck-resend"]')

/** The host while a click is out: busy, then the round with the new step, then idle again. */
async function answer(w: Board, next: StepView[]) {
  await w.setProps({ disabled: true })
  await w.setProps({ steps: next })
  await w.setProps({ disabled: false })
}

/**
 * A host shaped like `useRound.run`: busy around each request, the new round set before busy falls.
 * The click's answer takes `answerMs`, a hand-in `guessMs`, and a hand-in lands as `submitted`.
 */
function mountHost(start: StepView[], next: StepView[], answerMs: number, guessMs: number) {
  const steps = ref(start)
  const busy = ref(false)
  const submitted = ref(false)
  const guesses: unknown[] = []

  const after = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  async function run(action: () => Promise<void>): Promise<void> {
    busy.value = true
    try {
      await action()
    } finally {
      busy.value = false
    }
  }

  const Host = defineComponent(
    () => () =>
      h(PushLuckBoard, {
        payload: PHASE_ONE,
        steps: steps.value,
        disabled: busy.value,
        submitted: submitted.value,
        awardRule: null,
        awardPoints: null,
        onSkip: () =>
          run(async () => {
            await after(answerMs)
            steps.value = next
          }),
        onGuess: (value: unknown) => {
          guesses.push(value)
          void run(async () => {
            await after(guessMs)
            submitted.value = true
          })
        },
      }),
  )

  return { w: mount(Host), guesses }
}

describe('PushLuckBoard', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.useRealTimers())

  it("shows the next click's risk", () => {
    const w = mountBoard({ payload: { stepPercent: 2, cashOut: false }, steps: survived(7) })

    expect(button(w).find('[data-test="risk"]').text()).toBe('14')
    expect(w.get('[data-test="push-luck-frame"]').text()).toBe('14%')
  })

  it('a tap asks for the next step', async () => {
    const w = mountBoard({ steps: survived(4) })

    await button(w).trigger('click')

    expect(w.emitted('skip')).toEqual([[4]])
  })

  it('one click in flight', async () => {
    const w = mountBoard()

    await button(w).trigger('click')
    await button(w).trigger('click')

    expect(w.emitted('skip')).toEqual([[0]])
  })

  it('a refused click frees the button again', async () => {
    const w = mountBoard()

    await button(w).trigger('click')
    await w.setProps({ disabled: true })
    await w.setProps({ disabled: false })
    await button(w).trigger('click')

    expect(w.emitted('skip')).toEqual([[0], [0]])
  })

  it('a tap latches at once, a locked one does not', async () => {
    vi.useFakeTimers()
    const w = mountBoard()

    await button(w).trigger('click')
    expect(playLatch).toHaveBeenCalledTimes(1)

    await button(w).trigger('click')
    expect(playLatch).toHaveBeenCalledTimes(1)
  })

  it('the result shows no earlier than MIN_ROLL_MS after the tap', async () => {
    vi.useFakeTimers()
    const w = mountBoard({ steps: survived(3) })

    await button(w).trigger('click')
    expect(button(w).classes()).toContain('push-tremble')

    await answer(w, survived(4))
    expect(button(w).find('[data-test="risk"]').text()).toBe('3')
    expect(playClick).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(MIN_ROLL_MS)

    expect(button(w).find('[data-test="risk"]').text()).toBe('4')
    expect(button(w).classes()).not.toContain('push-tremble')
    expect(playClick).toHaveBeenCalledTimes(1)
  })

  it('an answer slower than MIN_ROLL_MS shows at once', async () => {
    vi.useFakeTimers()
    const w = mountBoard()

    await button(w).trigger('click')
    await vi.advanceTimersByTimeAsync(MIN_ROLL_MS * 2)
    expect(button(w).find('[data-test="risk"]').text()).toBe('0')

    await answer(w, survived(1))

    expect(button(w).find('[data-test="risk"]').text()).toBe('1')
  })

  it('a blow-out flickers the button out, bangs and submits once', async () => {
    vi.useFakeTimers()
    const w = mountBoard({ steps: survived(2) })

    await button(w).trigger('click')
    await answer(w, [...survived(2), BLOW])
    await vi.advanceTimersByTimeAsync(MIN_ROLL_MS)

    expect(playBlow).toHaveBeenCalledTimes(1)
    expect(button(w).classes()).toContain('push-flicker')
    expect(
      button(w).find('[data-test="risk"]').element.parentElement!.parentElement!.classList,
    ).toContain('invisible')
    expect(w.get('[data-test="push-luck-blown"]').text()).toBe('Durchgebrannt')
    expect(button(w).attributes('disabled')).toBeDefined()
    expect(w.emitted('guess')).toEqual([[{}]])
    expect(w.emitted('blown')).toHaveLength(1)
  })

  it('the button glows hotter with every click shown', async () => {
    const glow = (w: Board) =>
      (button(w).find('.push-face').element as HTMLElement).style.getPropertyValue('--glow')

    const w = mountBoard({ steps: survived(4) })

    expect(glow(w)).toBe(String(glowOf(4)))
  })

  it('reaching the target cheers and submits once', async () => {
    vi.useFakeTimers()
    const w = mountBoard({ steps: survived(2) })

    await button(w).trigger('click')
    await answer(w, [...survived(2), REACHED])
    await vi.advanceTimersByTimeAsync(MIN_ROLL_MS)

    expect(playReached).toHaveBeenCalledTimes(1)
    expect(playBlow).not.toHaveBeenCalled()
    expect(button(w).attributes('disabled')).toBeDefined()
    expect(w.emitted('guess')).toEqual([[{}]])
  })

  it('resumes from stored steps', () => {
    const w = mountBoard({ payload: PHASE_TWO, steps: survived(5) })

    expect(button(w).find('[data-test="risk"]').text()).toBe('5')
    expect(button(w).find('[data-test="percent"]').text()).toBe('%')
    expect(secure(w).text()).toContain('Abgabe')
    expect(secure(w).text()).toContain('Reicht mir')
    expect(secure(w).attributes('disabled')).toBeUndefined()
  })

  it.each([
    ['blown', BLOW],
    ['reached', REACHED],
  ])('auto-submit once after %s', async (_, last) => {
    const w = mountBoard({ steps: [...survived(3), last] })

    expect(w.emitted('guess')).toEqual([[{}]])

    await w.setProps({ disabled: true })
    await w.setProps({ disabled: false })
    await w.setProps({ steps: [...survived(3), last] })

    expect(w.emitted('guess')).toEqual([[{}]])
    expect(playBlow).not.toHaveBeenCalled()
    expect(playReached).not.toHaveBeenCalled()
  })

  it.each([
    ['blown', BLOW],
    ['reached', REACHED],
  ])('a failed auto-submit after %s offers „Erneut senden“', async (_, last) => {
    const w = mountBoard({ steps: [...survived(3), last] })
    expect(resend(w).exists()).toBe(false)

    await w.setProps({ disabled: true })
    expect(resend(w).exists()).toBe(false)

    await w.setProps({ disabled: false })
    await resend(w).trigger('click')

    expect(w.emitted('guess')).toEqual([[{}], [{}]])
    expect(resend(w).exists()).toBe(false)

    await w.setProps({ disabled: true })
    await w.setProps({ disabled: false })

    expect(resend(w).exists()).toBe(true)
  })

  it('a live blow-out whose hand-in fails offers „Erneut senden“', async () => {
    vi.useFakeTimers()
    const w = mountBoard({ steps: survived(2) })

    await button(w).trigger('click')
    await answer(w, [...survived(2), BLOW])
    expect(resend(w).exists()).toBe(false)

    await vi.advanceTimersByTimeAsync(MIN_ROLL_MS)
    expect(w.emitted('guess')).toEqual([[{}]])
    expect(resend(w).exists()).toBe(false)

    await w.setProps({ disabled: true })
    await w.setProps({ disabled: false })

    expect(resend(w).exists()).toBe(true)
  })

  it('an answer slower than MIN_ROLL_MS hands in once, after the host lets go', async () => {
    vi.useFakeTimers()
    const { w, guesses } = mountHost(survived(2), [...survived(2), BLOW], MIN_ROLL_MS + 100, 300)

    await button(w).trigger('click')
    await vi.advanceTimersByTimeAsync(MIN_ROLL_MS + 100)

    expect(guesses).toEqual([{}])
    expect(resend(w).exists()).toBe(false)

    await vi.advanceTimersByTimeAsync(300)

    expect(guesses).toEqual([{}])
    expect(resend(w).exists()).toBe(false)
  })

  it('no „Erneut senden“ once the guess landed', async () => {
    const w = mountBoard({ steps: [...survived(3), BLOW] })

    await w.setProps({ disabled: true })
    await w.setProps({ disabled: false, submitted: true })

    expect(resend(w).exists()).toBe(false)
  })

  it('a stored blow-out is a burnt-out button, without a flicker', () => {
    const w = mountBoard({ steps: [...survived(3), BLOW] })

    expect(button(w).classes()).toContain('push-dead')
    expect(button(w).classes()).not.toContain('push-flicker')
    expect(w.emitted('blown')).toBeUndefined()
  })

  it('no auto-submit with a guess already in', () => {
    const w = mountBoard({ steps: [...survived(3), BLOW], submitted: true })

    expect(w.emitted('guess')).toBeUndefined()
  })

  it('no secure button in phase one', () => {
    const w = mountBoard({ steps: survived(3) })

    expect(secure(w).exists()).toBe(false)
    expect(w.text()).not.toContain('Abgabe')
  })

  it('secure sends the empty guess', async () => {
    const w = mountBoard({ payload: PHASE_TWO, steps: survived(3) })

    await secure(w).trigger('click')

    expect(playSecured).toHaveBeenCalledTimes(1)
    expect(w.emitted('guess')).toEqual([[{}]])
    expect(button(w).attributes('disabled')).toBeDefined()
  })

  it('secure is disabled before the first click and while one is in flight', async () => {
    const w = mountBoard({ payload: PHASE_TWO })
    expect(secure(w).attributes('disabled')).toBeDefined()

    await w.setProps({ steps: survived(1) })
    expect(secure(w).attributes('disabled')).toBeUndefined()

    await button(w).trigger('click')
    expect(secure(w).attributes('disabled')).toBeDefined()
  })

  it('a failed secure can be sent again', async () => {
    const w = mountBoard({ payload: PHASE_TWO, steps: survived(3) })

    await secure(w).trigger('click')
    await w.setProps({ disabled: true })
    await w.setProps({ disabled: false })
    await secure(w).trigger('click')

    expect(w.emitted('guess')).toEqual([[{}], [{}]])
  })
})
