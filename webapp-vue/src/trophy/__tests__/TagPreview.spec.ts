import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TagPreview from '@/trophy/TagPreview.vue'

describe('TagPreview', () => {
  const wrapper = mount(TagPreview, {
    props: {
      drawing: {
        version: 1,
        strokes: [
          [0, 0, 1000, 500],
          [-300, -200],
        ],
        webs: [[0, 0, 0, 250]],
      },
    },
  })

  it('draws every stroke as wide as it gets milled, in mm, the rim side up', () => {
    const paths = wrapper.findAll('path')

    expect(paths.map((p) => p.attributes('d'))).toEqual(['M0 0L10 -5', 'M-3 2L-3 2'])
    expect(paths[0]!.attributes('stroke-width')).toBe('2')
    expect(paths[0]!.attributes('stroke-linecap')).toBe('round')
  })

  it('leaves a gap for every web', () => {
    const [web] = wrapper.findAll('line')

    expect(web!.attributes()).toMatchObject({ x1: '0', y1: '0', x2: '0', y2: '-2.5' })
    expect(web!.attributes('stroke-width')).toBe('1.8')
  })

  it('frames the tag, stroke width included', () => {
    expect(wrapper.get('svg').attributes('viewBox')).toBe('-4 -6 15 9')
  })
})
