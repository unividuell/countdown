import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { nextTick } from 'vue'
import TrophyScene from '@/trophy/TrophyScene.vue'

describe('TrophyScene', () => {
  it('says so when the device cannot draw 3D', async () => {
    // happy-dom has no WebGL. Three.js logs why.
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    onTestFinished(() => quiet.mockRestore())

    const wrapper = mount(TrophyScene, { props: { strokes: [], webs: [], narrow: [] } })
    await nextTick()

    expect(wrapper.text()).toContain('Dein Gerät kann die 3D-Ansicht nicht zeigen.')
  })
})
