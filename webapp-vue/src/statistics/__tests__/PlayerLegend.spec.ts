import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { RosterMemberResponse } from '@/api/types'
import PlayerLegend from '../PlayerLegend.vue'

const member = (userId: string, shortName: string): RosterMemberResponse => ({
  userId,
  shortName,
  fullName: shortName,
  bgColorHex: '#336699',
  points: { stable: 0 },
  streak: 0,
})
const members = [member('u-leela', 'LEEL'), member('u-fry', 'FRY'), member('u-kif', 'KFKR')]

describe('PlayerLegend', () => {
  it('sets the selected players in bold', async () => {
    const w = mount(PlayerLegend, { props: { members, selected: [] as string[] } })
    const bold = () => w.findAll('.font-bold').map((n) => n.text())
    expect(bold()).toEqual([])

    await w.setProps({ selected: ['u-leela', 'u-kif'] })
    expect(bold()).toEqual(['LEEL', 'KFKR'])
  })
})
