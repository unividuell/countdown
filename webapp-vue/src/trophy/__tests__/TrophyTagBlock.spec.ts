import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import type { TagDrawing } from '@/api/types'
import TrophyTagBlock from '@/trophy/TrophyTagBlock.vue'

const getTrophyTag = vi.fn()
const putTrophyTag = vi.fn()
const deleteTrophyTag = vi.fn()
vi.mock('@/api/trophyTag', () => ({
  getTrophyTag: (...args: unknown[]) => getTrophyTag(...args),
  putTrophyTag: (...args: unknown[]) => putTrophyTag(...args),
  deleteTrophyTag: (...args: unknown[]) => deleteTrophyTag(...args),
}))
vi.mock('@/trophy/TagEditor.vue', () => ({
  // What Vue unwraps an async import by.
  __esModule: true,
  default: {
    name: 'TagEditor',
    props: ['drawing', 'busy', 'error'],
    emits: ['save', 'close'],
    template: '<div data-test="editor">{{ error }}</div>',
  },
}))

const TAG: TagDrawing = { version: 1, strokes: [[0, 0, 100, 0]], webs: [] }
const OTHER: TagDrawing = { version: 1, strokes: [[0, 0, 0, 500]], webs: [] }

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

async function open(stored?: TagDrawing) {
  getTrophyTag.mockResolvedValue(stored)
  const wrapper = mount(TrophyTagBlock, { props: { slug: 'team' } })
  await flushPromises()
  await wrapper.get('[data-test="tag-edit"]').trigger('click')
  await vi.dynamicImportSettled()
  await flushPromises()
  const editor = () => wrapper.findComponent({ name: 'TagEditor' })
  return { wrapper, editor }
}

describe('TrophyTagBlock', () => {
  it('offers to paint one when there is none', async () => {
    getTrophyTag.mockResolvedValue(undefined)
    const wrapper = mount(TrophyTagBlock, { props: { slug: 'team' } })
    await flushPromises()

    expect(getTrophyTag).toHaveBeenCalledWith('team')
    expect(wrapper.get('[data-test="tag-edit"]').text()).toBe('Tag malen')
    expect(wrapper.find('svg[role="img"]').exists()).toBe(false)
  })

  it('shows the stored one and offers to change it', async () => {
    getTrophyTag.mockResolvedValue(TAG)
    const wrapper = mount(TrophyTagBlock, { props: { slug: 'team' } })
    await flushPromises()

    expect(wrapper.get('[data-test="tag-edit"]').text()).toBe('Tag ändern')
    expect(wrapper.find('svg[role="img"]').exists()).toBe(true)
  })

  it('offers no editor before it knows what is stored: saving would overwrite it unseen', async () => {
    getTrophyTag.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(TAG)
    const wrapper = mount(TrophyTagBlock, { props: { slug: 'team' } })
    expect(wrapper.find('[data-test="tag-edit"]').exists()).toBe(false)
    await flushPromises()

    expect(wrapper.text()).toContain('Dein Tag konnte nicht geladen werden.')
    expect(wrapper.find('[data-test="tag-edit"]').exists()).toBe(false)

    await wrapper.get('[data-test="tag-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).not.toContain('Dein Tag konnte nicht geladen werden.')
    expect(wrapper.get('[data-test="tag-edit"]').text()).toBe('Tag ändern')
  })

  it('stores what the editor hands over, closes it and shows the new tag', async () => {
    putTrophyTag.mockResolvedValue(undefined)
    const { wrapper, editor } = await open(TAG)
    expect(editor().props('drawing')).toEqual(TAG)

    editor().vm.$emit('save', OTHER)
    await flushPromises()

    expect(putTrophyTag).toHaveBeenCalledWith('team', OTHER)
    expect(editor().exists()).toBe(false)
    expect(wrapper.get('svg[role="img"] path').attributes('d')).toBe('M0 0L0 -5')
  })

  it('deletes an emptied tag', async () => {
    deleteTrophyTag.mockResolvedValue(undefined)
    const { wrapper, editor } = await open(TAG)

    editor().vm.$emit('save', null)
    await flushPromises()

    expect(deleteTrophyTag).toHaveBeenCalledWith('team')
    expect(putTrophyTag).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="tag-edit"]').text()).toBe('Tag malen')
  })

  it('keeps the editor open when saving fails, and forgets the error for the next time', async () => {
    putTrophyTag.mockRejectedValue(
      new ApiError(400, 'Bad Request', { detail: 'A stroke leaves the field' }),
    )
    const { wrapper, editor } = await open()

    editor().vm.$emit('save', OTHER)
    await flushPromises()
    expect(editor().props('error')).toBe('Speichern fehlgeschlagen: „A stroke leaves the field“')

    editor().vm.$emit('close')
    await flushPromises()
    await wrapper.get('[data-test="tag-edit"]').trigger('click')
    await flushPromises()
    expect(editor().props('error')).toBeNull()
  })
})
