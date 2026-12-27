import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, type PropType } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import type { TagDrawing } from '@/api/types'
import { analyse } from '@/trophy/analysis'
import type { Point } from '@/trophy/field'
import { MAX_POINTS } from '@/trophy/strokes'
import TagEditor from '@/trophy/TagEditor.vue'

const resetView = vi.fn()

const Scene = defineComponent({
  name: 'TrophyScene',
  props: {
    strokes: { type: Array as PropType<number[][]>, required: true },
    webs: { type: Array as PropType<number[][]>, required: true },
    narrow: { type: Array as PropType<Point[]>, required: true },
  },
  emits: ['paint', 'finish', 'discard'],
  setup(_, { expose }) {
    expose({ resetView })
    return () => h('div')
  },
})

const NARROW = 'Rote Stellen sind sehr schmal und könnten in der Schablone brechen.'
const FULL = 'Mehr passt nicht auf den Tag.'
const HINT = 'Ziehen malt, Scrollen schiebt, Strg/⌘ + Scrollen zoomt.'
const LINE: TagDrawing = { version: 1, strokes: [[0, 0, 100, 0]], webs: [] }

let wrapper: VueWrapper
let ask: ReturnType<typeof vi.fn<(question?: string) => boolean>>

const body = () => document.body.textContent
const scene = () => wrapper.getComponent(Scene)
const editor = () => wrapper.getComponent(TagEditor)

function button(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === label,
  )
  if (!found) throw new Error(`no button „${label}“`)
  return found
}

async function click(label: string): Promise<void> {
  button(label).click()
  await flushPromises()
}

async function paint(...points: Point[]): Promise<void> {
  for (const point of points) scene().vm.$emit('paint', point)
  scene().vm.$emit('finish')
  await flushPromises()
}

const loop = (): Point[] =>
  Array.from({ length: 37 }, (_, i) => {
    const a = (i / 36) * 2 * Math.PI
    return [300 * Math.cos(a), 300 * Math.sin(a)]
  })

function open(props: Partial<InstanceType<typeof TagEditor>['$props']> = {}): void {
  wrapper = mount(TagEditor, {
    props: { drawing: null, busy: false, error: null, ...props },
    global: { stubs: { TrophyScene: Scene } },
    attachTo: document.body,
  })
}

beforeEach(() => {
  resetView.mockClear()
  ask = vi.fn(() => false)
  vi.stubGlobal('confirm', ask)
  // Without a router the guards have nothing to hang on to, and say so.
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  wrapper.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('painting', () => {
  it('shows the stroke while it grows and keeps it', async () => {
    open()
    scene().vm.$emit('paint', [0, 0])
    scene().vm.$emit('paint', [100, 0])
    await flushPromises()
    expect(scene().props('strokes')).toEqual([[0, 0, 100, 0]])

    scene().vm.$emit('finish')
    await flushPromises()
    expect(scene().props('strokes')).toEqual([[0, 0, 100, 0]])
  })

  it('hands the scene a new list for every point, or it would not redraw', async () => {
    open()
    scene().vm.$emit('paint', [0, 0])
    await flushPromises()
    const before = scene().props('strokes')
    scene().vm.$emit('paint', [100, 0])
    await flushPromises()

    expect(scene().props('strokes')).not.toBe(before)
  })

  it('drops a discarded stroke', async () => {
    open({ drawing: LINE })
    scene().vm.$emit('paint', [500, 0])
    scene().vm.$emit('discard')
    await flushPromises()

    expect(scene().props('strokes')).toEqual(LINE.strokes)
    expect(button('Rückgängig').disabled).toBe(true)
  })

  it('ignores what does not fit any more, and says so', async () => {
    const zigzag = Array.from({ length: MAX_POINTS - 1 }, (_, i) => [(i % 2) * 100, 0]).flat()
    open({ drawing: { version: 1, strokes: [zigzag], webs: [] } })
    expect(body()).not.toContain(FULL)

    await paint([500, 0], [600, 0])

    expect(scene().props('strokes').at(-1)).toEqual([500, 0])
    expect(body()).toContain(FULL)

    await click('Rückgängig')
    expect(body()).not.toContain(FULL)
  })

  it('marks thin walls and still saves', async () => {
    open()
    await paint([-160, -300], [-160, 300])
    expect(body()).not.toContain(NARROW)
    await paint([160, -300], [160, 300])

    expect(body()).toContain(NARROW)
    // How to paint and move stays readable beside it.
    expect(body()).toContain(HINT)
    expect(scene().props('narrow').length).toBeGreaterThan(0)
    expect(button('Speichern').disabled).toBe(false)
  })

  it('shows the webs of a stored tag at once', () => {
    const strokes = [loop().flat().map(Math.round)]
    open({ drawing: { version: 1, strokes, webs: [] } })

    expect(scene().props('webs')).toHaveLength(2)
  })
})

describe('taking back', () => {
  it('has nothing to act on at first', () => {
    open()

    expect(button('Rückgängig').disabled).toBe(true)
    expect(button('Leeren').disabled).toBe(true)
  })

  it('takes back one movement, even if it left the field in between', async () => {
    open()
    await paint([0, 0])
    await paint([300, 0], [300, 5000], [600, 0])
    expect(scene().props('strokes')).toHaveLength(3)

    await click('Rückgängig')

    expect(scene().props('strokes')).toEqual([[0, 0]])
  })

  it('takes back a „Leeren“', async () => {
    open({ drawing: LINE })
    await click('Leeren')
    expect(scene().props('strokes')).toEqual([])

    await click('Rückgängig')
    expect(scene().props('strokes')).toEqual(LINE.strokes)
  })
})

describe('saving', () => {
  it('hands over strokes and webs', async () => {
    open()
    await paint(...loop())
    await click('Speichern')

    const [saved] = editor().emitted('save')![0] as [TagDrawing]
    expect(saved.version).toBe(1)
    expect(saved.strokes).toHaveLength(1)
    expect(saved.webs).toEqual(analyse(saved.strokes).webs)
    expect(saved.webs).toHaveLength(2)
  })

  it('is null once emptied', async () => {
    open({ drawing: LINE })
    await click('Leeren')
    await click('Speichern')

    expect(editor().emitted('save')).toEqual([[null]])
  })

  it('shows an error and keeps the strokes', async () => {
    open()
    await paint([0, 0], [100, 0])
    await wrapper.setProps({ error: 'Speichern fehlgeschlagen.' })

    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'Speichern fehlgeschlagen.',
    )
    expect(scene().props('strokes')).toHaveLength(1)
  })

  it('takes no change while busy: it would be gone once the editor closes', async () => {
    open()
    await paint([0, 0])
    await wrapper.setProps({ busy: true })
    await paint([500, 0])

    expect(scene().props('strokes')).toEqual([[0, 0]])
    expect(button('Rückgängig').disabled).toBe(true)
    expect(button('Leeren').disabled).toBe(true)
  })

  it('waits while busy', () => {
    open({ busy: true })

    expect(button('Speichern').disabled).toBe(true)
  })
})

describe('closing', () => {
  const escape = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  }

  it('closes at once when nothing has changed', async () => {
    open({ drawing: LINE })
    await click('Abbrechen')
    escape()

    expect(editor().emitted('close')).toHaveLength(2)
    expect(ask).not.toHaveBeenCalled()
  })

  it.each([
    ['Abbrechen', () => button('Abbrechen').click()],
    ['Escape', escape],
  ])('asks before %s throws strokes away', async (_, close) => {
    open()
    await paint([0, 0])

    close()
    expect(ask).toHaveBeenCalledWith('Deinen Tag verwerfen?')
    expect(editor().emitted('close')).toBeUndefined()

    ask.mockReturnValue(true)
    close()
    expect(editor().emitted('close')).toHaveLength(1)
  })
})

describe('reloading', () => {
  const reload = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  it('is held up by the browser only while there are unsaved strokes', async () => {
    open()
    expect(reload()).toBe(false)

    await paint([0, 0])
    expect(reload()).toBe(true)

    wrapper.unmount()
    expect(reload()).toBe(false)
  })

  it('is not set off by a finger dragging down on the buttons', () => {
    open()

    expect(document.querySelector('[role="dialog"]')!.classList).toContain('touch-none')
  })
})

describe('the dialog', () => {
  it('is named and takes the focus', () => {
    open()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!

    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('aria-label')).toBe('Dein Tag auf dem Pokal')
    expect(document.activeElement).toBe(dialog)
  })

  it('lets the page behind it be used again when it goes', () => {
    const app = Object.assign(document.createElement('div'), { id: 'app' })
    document.body.append(app)

    open()
    expect(app.inert).toBe(true)

    wrapper.unmount()
    expect(app.inert).toBe(false)
    app.remove()
  })

  it('resets the view', async () => {
    open()
    await click('Ansicht zurücksetzen')

    expect(resetView).toHaveBeenCalledOnce()
  })
})

describe('leaving the page', () => {
  async function onPage() {
    const page = {
      render: () => h(TagEditor, { drawing: null, busy: false, error: null }),
    }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/c/:slug/profile', component: page },
        { path: '/', component: { render: () => h('div') } },
      ],
    })
    await router.push('/c/a/profile')
    wrapper = mount(RouterView, {
      global: { plugins: [router], stubs: { TrophyScene: Scene } },
      attachTo: document.body,
    })
    await flushPromises()
    return router
  }

  it.each(['/', '/c/b/profile'])('asks before going to %s with strokes', async (to) => {
    const router = await onPage()
    await paint([0, 0])

    await router.push(to)
    expect(ask).toHaveBeenCalledWith('Deinen Tag verwerfen?')
    expect(router.currentRoute.value.path).toBe('/c/a/profile')

    ask.mockReturnValue(true)
    await router.push(to)
    expect(router.currentRoute.value.path).toBe(to)
  })

  it('does not ask without', async () => {
    const router = await onPage()
    await router.push('/')

    expect(ask).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/')
  })
})
