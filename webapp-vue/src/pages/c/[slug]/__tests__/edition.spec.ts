import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import * as api from '@/api/communities'
import { ApiError } from '@/api/client'
import type { CommunityResponse, EditionResponse } from '@/api/types'

const { push, refresh, ctx } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  ctx: { community: { value: {} as CommunityResponse } },
}))

vi.mock('vue-router', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
vi.mock('@/communities/useAdminGuard', () => ({ useAdminGuard: vi.fn() }))
vi.mock('@/communities/context', () => ({
  useCommunityContext: () => ({ community: ctx.community, refresh }),
}))

const edition: EditionResponse = {
  id: 'e1',
  label: 'Hüttenwochenende',
  targetAt: '2026-12-20T17:00:00.000Z',
  targetTimezone: 'Europe/Berlin',
  phaseTwoStartRound: -7,
  gamesFromRound: -30,
  gamesUntilRound: 0,
  frozen: false,
}

function community(e: EditionResponse | null): CommunityResponse {
  return {
    id: '1',
    name: 'Hütte Hütte',
    slug: 'hh',
    edition: e,
    viewerIsAdmin: true,
    pendingCount: 0,
    viewerIdentity: null,
    hasTrophy: false,
  }
}

async function mountPage(e: EditionResponse | null) {
  ctx.community = { value: community(e) }
  const Page = (await import('@/pages/c/[slug]/edition.vue')).default
  const w = mount(Page)
  await flushPromises()

  return w
}

const sel = (name: string) => `[data-test=${name}]`

async function fillNew(w: Awaited<ReturnType<typeof mountPage>>) {
  await w.get(sel('date')).setValue('2026-12-20')
  await w.get(sel('time')).setValue('18:00')
  await w.get(sel('first-round')).setValue('-30')
}

describe('edition page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-05T11:00:00Z'))
    vi.spyOn(api, 'createEdition').mockResolvedValue(community(edition))
    vi.spyOn(api, 'replaceEdition').mockResolvedValue(community(edition))
    push.mockReset()
    refresh.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('creates an edition from the entered wall-clock time in the zone', async () => {
    const w = await mountPage(null)
    expect(w.get(sel('label')).attributes('placeholder')).toBe('Hütte Hütte')

    await fillNew(w)
    await w.get(sel('phase-two')).setValue('-7')
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(api.createEdition).toHaveBeenCalledWith('hh', {
      label: null,
      targetAt: '2026-12-20T17:00:00.000Z',
      targetTimezone: 'Europe/Berlin',
      phaseTwoStartRound: -7,
      gamesFromRound: -30,
    })
    expect(api.replaceEdition).not.toHaveBeenCalled()
  })

  it('refreshes and goes to the settings after success', async () => {
    const w = await mountPage(null)
    await fillNew(w)
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(refresh).toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith('/c/hh/settings')
  })

  it('prefills an existing edition and replaces it', async () => {
    const w = await mountPage(edition)

    expect((w.get(sel('label')).element as HTMLInputElement).value).toBe('Hüttenwochenende')
    expect((w.get(sel('date')).element as HTMLInputElement).value).toBe('2026-12-20')
    expect((w.get(sel('time')).element as HTMLInputElement).value).toBe('18:00')
    expect((w.get(sel('phase-two')).element as HTMLInputElement).value).toBe('-7')

    await w.get(sel('phase-two')).setValue('')
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(api.replaceEdition).toHaveBeenCalledWith('hh', {
      label: 'Hüttenwochenende',
      targetAt: '2026-12-20T17:00:00.000Z',
      targetTimezone: 'Europe/Berlin',
      phaseTwoStartRound: null,
      gamesFromRound: -30,
    })
  })

  it('previews the header line, with the label if set', async () => {
    const w = await mountPage(null)
    await fillNew(w)
    expect(w.get(sel('preview')).text()).toBe("Hütte Hütte '26")

    await w.get(sel('label')).setValue('Hüttenwochenende')
    expect(w.get(sel('preview')).text()).toBe("Hüttenwochenende '26")
  })

  it('shows when the entered rounds begin', async () => {
    const w = await mountPage(edition)

    expect(w.get(sel('first-round-date')).text()).toBe('beginnt Do., 19. Nov. 18:00')
    expect(w.get(sel('phase-two-date')).text()).toBe('beginnt Sa., 12. Dez. 18:00')
  })

  it('lets phase two start on round 0', async () => {
    const w = await mountPage(edition)

    expect(w.get(sel('phase-two')).attributes('max')).toBe('0')
  })

  it('cancels back to the settings without saving', async () => {
    // The spies outlive each test; earlier saves would count here.
    vi.clearAllMocks()
    const w = await mountPage(edition)
    await w.get(sel('phase-two')).setValue('-3')

    await w.get(sel('cancel')).trigger('click')
    await flushPromises()

    expect(push).toHaveBeenCalledWith('/c/hh/settings')
    expect(api.replaceEdition).not.toHaveBeenCalled()
    expect(api.createEdition).not.toHaveBeenCalled()
  })

  it('clears phase two with the × button, which only shows while it has a value', async () => {
    const w = await mountPage(edition)

    await w.get(sel('phase-two-clear')).trigger('click')

    expect((w.get(sel('phase-two')).element as HTMLInputElement).value).toBe('')
    expect(w.get(sel('phase-two-date')).text()).toBe('')
    expect(w.find(sel('phase-two-clear')).exists()).toBe(false)
  })

  it('warns in red when phase two starts before the first game round', async () => {
    const w = await mountPage(edition)
    expect(w.find(sel('phase-two-warning')).exists()).toBe(false)

    await w.get(sel('phase-two')).setValue('-31')

    expect(w.get(sel('phase-two-warning')).classes()).toContain('text-error')
  })

  // Now is 2026-11-05 12:00 Berlin: with a start on 20 Dec 18:00, round -45 is running.
  it('asks to confirm an instant start, and only then saves', async () => {
    vi.clearAllMocks()
    const w = await mountPage(null)
    await fillNew(w)
    expect(w.find(sel('start-now')).exists()).toBe(false)

    await w.get(sel('first-round')).setValue('-45')
    expect(w.get(sel('submit')).attributes('disabled')).toBeDefined()

    // Enter in a field submits the form too, past the disabled button.
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(api.createEdition).not.toHaveBeenCalled()

    await w.get(sel('start-now')).setValue(true)
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(api.createEdition).toHaveBeenCalledWith(
      'hh',
      expect.objectContaining({ gamesFromRound: -45 }),
    )
  })

  it('also asks when the first game round starts later today', async () => {
    const w = await mountPage(null)
    await fillNew(w)
    await w.get(sel('first-round')).setValue('-44')

    expect(w.find(sel('start-now')).exists()).toBe(true)
  })

  it('refuses in red a first game round that is already over', async () => {
    const w = await mountPage(null)
    await fillNew(w)
    await w.get(sel('first-round')).setValue('-46')

    expect(w.get(sel('first-round-over')).classes()).toContain('text-error')
    expect(w.find(sel('start-now')).exists()).toBe(false)
    expect(w.get(sel('submit')).attributes('disabled')).toBeDefined()
  })

  it('locks date, time and zone of a frozen edition, without a warning', async () => {
    // Freeze moment (round -31 start, 10 Oct) is long past; the guard alone hides the line.
    const frozen = { ...edition, targetAt: '2026-11-10T17:00:00.000Z', frozen: true }
    const w = await mountPage(frozen)

    for (const f of ['date', 'time', 'zone']) {
      expect(w.get(sel(f)).attributes('disabled')).toBeDefined()
    }
    expect(w.find(sel('first-round-over')).exists()).toBe(false)
    expect(w.find(sel('start-now')).exists()).toBe(false)
  })

  it('explains why a frozen edition is locked, once', async () => {
    const frozen = { ...edition, targetAt: '2026-11-10T17:00:00.000Z', frozen: true }
    const w = await mountPage(frozen)

    expect(w.get(sel('frozen-note')).text()).toBe(
      'Ziel und Zeitzone sind seit Fr., 9. Okt. 18:00 fest – die Runde zum Spielstart kann schon angekündigt sein.',
    )
    expect(w.find(sel('frozen-since')).exists()).toBe(false)
  })

  it('says under the calendar from when start and zone are fixed', async () => {
    const w = await mountPage(edition)

    expect(w.find(sel('frozen-note')).exists()).toBe(false)
    expect(w.get(sel('frozen-since')).text()).toBe(
      'Ziel und Zeitzone sind ab Mi., 18. Nov. 18:00 fest.',
    )
  })

  it('shows the hint instead of the calendar for an out-of-range first round', async () => {
    const w = await mountPage(null)
    await fillNew(w)
    await w.get(sel('first-round')).setValue('-100000')

    expect(w.find('[data-test=edition-grid]').exists()).toBe(false)
    expect(w.find(sel('calendar-hint')).exists()).toBe(true)
  })

  it('draws a far-future start like any other: the range no longer starts today', async () => {
    const w = await mountPage(null)
    await fillNew(w)
    await w.get(sel('date')).setValue('9999-12-20')

    expect(w.findAll('[data-test=edition-grid] [data-round]')).toHaveLength(35)
    expect(w.find(sel('calendar-hint')).exists()).toBe(false)
  })

  it('caps the round inputs', async () => {
    const w = await mountPage(null)

    expect(w.get(sel('first-round')).attributes('min')).toBe('-36500')
    expect(w.get(sel('phase-two')).attributes('min')).toBe('-36500')
  })

  it('sends a frozen edition start and zone exactly as stored', async () => {
    const frozen = { ...edition, targetAt: '2026-11-10T17:00:00.123Z', frozen: true }
    const w = await mountPage(frozen)
    await w.get(sel('label')).setValue('Neu')
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(api.replaceEdition).toHaveBeenCalledWith(
      'hh',
      expect.objectContaining({
        targetAt: '2026-11-10T17:00:00.123Z',
        targetTimezone: 'Europe/Berlin',
      }),
    )
  })

  it('quotes the server detail on a rejected save', async () => {
    vi.spyOn(api, 'replaceEdition').mockRejectedValue(
      new ApiError(409, 'Conflict', { detail: 'Der Lauf ist fix.' }),
    )
    const w = await mountPage(edition)
    await w.get('form').trigger('submit')
    await flushPromises()

    expect(w.get(sel('error')).text()).toBe('Speichern fehlgeschlagen: „Der Lauf ist fix.“')
    expect(push).not.toHaveBeenCalled()
  })

  it('shows a hint instead of the calendar and blocks submit without start or first round', async () => {
    const w = await mountPage(null)

    expect(w.find('[data-test=edition-grid]').exists()).toBe(false)
    expect(w.find(sel('calendar-hint')).exists()).toBe(true)
    expect(w.get(sel('submit')).attributes('disabled')).toBeDefined()

    await fillNew(w)
    expect(w.find('[data-test=edition-grid]').exists()).toBe(true)
    expect(w.find(sel('calendar-hint')).exists()).toBe(false)
    expect(w.get(sel('submit')).attributes('disabled')).toBeUndefined()
  })
})
