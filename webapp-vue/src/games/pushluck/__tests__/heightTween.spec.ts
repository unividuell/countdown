import { afterEach, describe, expect, it, vi } from 'vitest'
import { HEIGHT_MS, heightTween } from '../heightTween'

function sized(height: number): HTMLElement {
  const el = document.createElement('div')
  Object.defineProperty(el, 'offsetHeight', { value: height })
  return el
}

function motion(reduce: boolean): void {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: reduce } as MediaQueryList)
}

describe('heightTween', () => {
  afterEach(() => vi.restoreAllMocks())

  it('pins the old height, eases to the new one, then lets go', () => {
    motion(false)
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => frames.push(f))
    const cell = sized(600)
    const tween = heightTween(() => cell)

    tween.onBeforeLeave()
    expect(cell.style.height).toBe('600px')
    expect(cell.style.overflowY).toBe('clip')

    tween.onEnter(sized(250))
    expect(cell.style.height).toBe('600px')
    frames.forEach((f) => f(0))
    expect(cell.style.height).toBe('250px')
    expect(cell.style.transition).toBe(`height ${HEIGHT_MS}ms ease-in-out`)

    tween.onAfterEnter()
    expect(cell.style.height).toBe('')
    expect(cell.style.transition).toBe('')
    expect(cell.style.overflowY).toBe('')
  })

  it('reduced motion pins nothing', () => {
    motion(true)
    const raf = vi.spyOn(window, 'requestAnimationFrame')
    const cell = sized(600)
    const tween = heightTween(() => cell)

    tween.onBeforeLeave()
    tween.onEnter(sized(250))

    expect(cell.style.height).toBe('')
    expect(raf).not.toHaveBeenCalled()
  })
})
