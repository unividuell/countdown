import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SectionCard from '../SectionCard.vue'

describe('SectionCard', () => {
  it('draws its heading and content on the shared card surface', () => {
    const w = mount(SectionCard, { props: { title: 'Aktiv' }, slots: { default: '<p>Amy</p>' } })
    const body = w.get('[data-test=round-surface-body]')

    expect(body.get('h2').text()).toBe('Aktiv')
    expect(body.get('p').text()).toBe('Amy')
  })
})
