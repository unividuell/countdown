import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { ref } from 'vue'
import * as api from '@/api/communities'
import * as gamesApi from '@/api/games'
import { ApiError } from '@/api/client'
import type { CommunityResponse, EditionResponse, GameEntry } from '@/api/types'

const { community, refresh } = vi.hoisted(() => ({
  community: { current: null as never },
  refresh: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ replace: vi.fn() }),
}))
vi.mock('@/communities/useAdminGuard', () => ({ useAdminGuard: vi.fn() }))
vi.mock('@/communities/context', () => ({
  useCommunityContext: () => ({ community: community.current, refresh }),
}))

const edition: EditionResponse = {
  id: 'e1',
  label: 'Hüttenwochenende',
  targetAt: '2099-12-20T17:00:00.000Z',
  targetTimezone: 'Europe/Berlin',
  phaseTwoStartRound: -7,
  gamesFromRound: -30,
  gamesUntilRound: 0,
  frozen: false,
}

function useCommunity(e: EditionResponse | null) {
  const c = ref<CommunityResponse>({
    id: '1',
    slug: 'team',
    name: 'Team',
    edition: e,
    viewerIsAdmin: true,
    viewerIdentity: null,
    hasTrophy: false,
  })
  community.current = c as never

  return c
}

const games: GameEntry[] = [
  { id: 'echo-locate', displayName: 'Peilung', weight: 'OFTEN' },
  { id: 'song-snippet', displayName: 'Songblitz', weight: 'NORMAL' },
]

beforeEach(() => {
  vi.spyOn(gamesApi, 'listGames').mockResolvedValue(games)
  vi.spyOn(gamesApi, 'saveGameWeights').mockResolvedValue(undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

async function mountSettings() {
  const Settings = (await import('@/pages/c/[slug]/settings.vue')).default
  const w = mount(Settings, { global: { stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()

  return w
}

describe('settings — name', () => {
  beforeEach(() => {
    useCommunity(null)
    vi.spyOn(api, 'updateCommunity').mockResolvedValue({} as CommunityResponse)
  })

  it('prefills the name from the community in context', async () => {
    const w = await mountSettings()
    expect((w.find('input').element as HTMLInputElement).value).toBe('Team')
  })

  it('saves only the trimmed name', async () => {
    const w = await mountSettings()
    await w.find('input').setValue('  Team Nord ')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(api.updateCommunity).toHaveBeenCalledWith('team', 'Team Nord')
  })

  it('quotes the server detail when saving the name fails', async () => {
    vi.spyOn(api, 'updateCommunity').mockRejectedValue(
      new ApiError(400, 'Bad Request', { detail: 'Name vergeben.' }),
    )
    const w = await mountSettings()
    await w.find('form').trigger('submit')
    await flushPromises()

    expect(w.text()).toContain('Speichern fehlgeschlagen: „Name vergeben.“')
  })

  it('shows the community URL prefixed with /c/, not the bare slug', async () => {
    const w = await mountSettings()
    expect(w.text()).toContain('/c/team/')
  })

  it('follows the community name after a refresh', async () => {
    const c = useCommunity(null)
    const w = await mountSettings()

    c.value = { ...c.value, name: 'Team Süd' }
    await flushPromises()

    expect((w.find('input').element as HTMLInputElement).value).toBe('Team Süd')
  })
})

describe('settings — in flight', () => {
  const never = () => new Promise<never>(() => {})
  const busy = (w: Awaited<ReturnType<typeof mountSettings>>) =>
    w.findAll('[aria-busy=true]').map((b) => b.attributes('data-test'))

  it('shows the running save on its own button only', async () => {
    useCommunity(null)
    vi.spyOn(api, 'updateCommunity').mockImplementation(never)
    const w = await mountSettings()

    await w.find('form').trigger('submit')
    expect(busy(w)).toEqual(['save-name'])
  })

  it('shows the running save of the weights', async () => {
    useCommunity(null)
    vi.spyOn(gamesApi, 'saveGameWeights').mockImplementation(never)
    const w = await mountSettings()

    await w.get('form[data-test=game-weights]').trigger('submit')
    expect(busy(w)).toEqual(['save-weights'])
  })
})

describe('settings — sections', () => {
  it('gives every section its own headed card', async () => {
    useCommunity(null)
    const w = await mountSettings()
    const cards = w.findAll('[data-test=round-surface]')

    expect(cards.map((c) => c.get('h2').text())).toEqual(['Spielgemeinschaft', 'Spiele', 'Edition'])
  })
})

describe('settings — edition', () => {
  beforeEach(() => {
    // The calendar draws one cell per round from today; a 2099 start would be ~27k cells.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2099-12-01T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('without an edition offers to create one, with no date fields', async () => {
    useCommunity(null)
    const w = await mountSettings()

    expect(w.text()).toContain('Kein Lauf aktiv.')
    const link = w.getComponent(RouterLinkStub)
    expect(link.text()).toBe('Edition erzeugen')
    expect(link.props('to')).toBe('/c/team/edition')
    expect(w.find('select').exists()).toBe(false)
    expect(w.find('input[type=date]').exists()).toBe(false)
  })

  it('with an edition shows its label, the calendar and an edit link', async () => {
    useCommunity(edition)
    const w = await mountSettings()

    expect(w.text()).toContain('Hüttenwochenende')
    expect(w.get('[data-test=edition-start]').text()).toBe('So., 20. Dez. 2099, 18:00')
    expect(w.find('[data-test=edition-grid]').exists()).toBe(true)
    const link = w.getComponent(RouterLinkStub)
    expect(link.text()).toBe('Edition bearbeiten')
    expect(link.props('to')).toBe('/c/team/edition')
  })

  it('says from when start and zone are fixed', async () => {
    useCommunity({ ...edition, targetAt: '2100-01-20T17:00:00.000Z' })
    const w = await mountSettings()

    expect(w.get('[data-test=edition-frozen-since]').text()).toBe(
      'Ziel und Zeitzone sind ab Sa., 19. Dez. 2099 18:00 fest.',
    )
  })

  it('words it in the past once fixed', async () => {
    useCommunity({ ...edition, frozen: true })
    const w = await mountSettings()

    expect(w.get('[data-test=edition-frozen-since]').text()).toMatch(
      /^Ziel und Zeitzone sind seit /,
    )
  })

  it('falls back to the community name without a label', async () => {
    useCommunity({ ...edition, label: null })
    const w = await mountSettings()

    expect(w.get('[data-test=edition-title]').text()).toBe('Team')
  })
})

describe('settings — end edition', () => {
  // happy-dom has no `window.confirm`; the answer is the test's.
  const answer = (yes: boolean) => {
    const confirm = vi.fn(() => yes)
    vi.stubGlobal('confirm', confirm)

    return confirm
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2099-12-01T12:00:00Z'))
    vi.spyOn(api, 'archiveEdition').mockResolvedValue({} as CommunityResponse)
    refresh.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('asks before ending and ends on yes', async () => {
    useCommunity(edition)
    const confirm = answer(true)
    const w = await mountSettings()

    await w.get('[data-test=archive-edition]').trigger('click')
    await flushPromises()

    expect(confirm).toHaveBeenCalledWith(
      'Edition „Hüttenwochenende“ beenden? Alle Runden, Tipps und Spieldaten werden gelöscht. Nur die Endrangliste bleibt.',
    )
    expect(api.archiveEdition).toHaveBeenCalledWith('team')
    expect(refresh).toHaveBeenCalled()
  })

  it('does nothing when the confirm is declined', async () => {
    useCommunity(edition)
    answer(false)
    const w = await mountSettings()

    await w.get('[data-test=archive-edition]').trigger('click')
    await flushPromises()

    expect(api.archiveEdition).not.toHaveBeenCalled()
  })

  it('says so when ending fails', async () => {
    useCommunity(edition)
    answer(true)
    vi.spyOn(api, 'archiveEdition').mockRejectedValue(new ApiError(500, 'Server Error', null))
    const w = await mountSettings()

    await w.get('[data-test=archive-edition]').trigger('click')
    await flushPromises()

    expect(w.text()).toContain('Beenden fehlgeschlagen.')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('offers no end button without an edition', async () => {
    useCommunity(null)
    const w = await mountSettings()

    expect(w.find('[data-test=archive-edition]').exists()).toBe(false)
  })
})

describe('settings — games', () => {
  beforeEach(() => {
    useCommunity(null)
    vi.spyOn(api, 'updateCommunity').mockResolvedValue({} as CommunityResponse)
  })

  const weightsForm = (w: Awaited<ReturnType<typeof mountSettings>>) =>
    w.get('form[data-test=game-weights]')

  it('shows every game with its stored stage', async () => {
    const w = await mountSettings()

    expect(w.text()).toContain('Peilung')
    expect(
      weightsForm(w)
        .findAll<HTMLInputElement>('input:checked')
        .map((i) => i.element.value),
    ).toEqual(['OFTEN', 'NORMAL'])
  })

  it('has its own save button, apart from the name', async () => {
    const w = await mountSettings()
    await w.find('input[name=weight-song-snippet][value=RARE]').setValue(true)
    await weightsForm(w).trigger('submit')
    await flushPromises()

    expect(gamesApi.saveGameWeights).toHaveBeenCalledWith('team', {
      'echo-locate': 'OFTEN',
      'song-snippet': 'RARE',
    })
    expect(api.updateCommunity).not.toHaveBeenCalled()
  })

  it('saving the name leaves the weights alone', async () => {
    const w = await mountSettings()
    await w.find('input[name=weight-song-snippet][value=RARE]').setValue(true)
    await w.find('input').setValue('Team Nord')
    await w.find('form').trigger('submit')
    await flushPromises()

    expect(api.updateCommunity).toHaveBeenCalledWith('team', 'Team Nord')
    expect(gamesApi.saveGameWeights).not.toHaveBeenCalled()
  })

  it('refuses to switch every game off', async () => {
    const w = await mountSettings()
    await w.find('input[name=weight-echo-locate][value=OFF]').setValue(true)
    await w.find('input[name=weight-song-snippet][value=OFF]').setValue(true)
    await weightsForm(w).trigger('submit')
    await flushPromises()

    expect(weightsForm(w).text()).toContain('Mindestens ein Spiel muss an bleiben.')
    expect(gamesApi.saveGameWeights).not.toHaveBeenCalled()
  })

  it('shows a failed save in its own form and keeps the selection', async () => {
    vi.spyOn(gamesApi, 'saveGameWeights').mockRejectedValue(
      new ApiError(400, 'Bad Request', { detail: 'unknown games' }),
    )
    const w = await mountSettings()
    await w.find('input[name=weight-song-snippet][value=RARE]').setValue(true)
    await weightsForm(w).trigger('submit')
    await flushPromises()

    expect(weightsForm(w).text()).toContain('Speichern fehlgeschlagen')
    expect(
      (w.find('input[name=weight-song-snippet][value=RARE]').element as HTMLInputElement).checked,
    ).toBe(true)
  })
})
