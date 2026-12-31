import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, ref } from 'vue'
import type { VNode } from 'vue'
import * as api from '@/api/communities'
import type { RoundAssets } from '@/api/assets'
import * as client from '@/api/client'
import * as countdownApi from '@/api/countdown'
import * as rounds from '@/api/rounds'
import * as statistics from '@/api/statistics'
import { communityKey } from '@/communities/context'
import type {
  CommunityResponse,
  MeResponse,
  RosterMemberResponse,
  RoundResponse,
} from '@/api/types'
import { _resetAuthState, useAuth } from '@/auth/useAuth'
import MemberRow from '@/members/MemberRow.vue'
import Page from '@/pages/c/[slug]/index.vue'
import CardCarousel from '@/ui/CardCarousel.vue'
import { countdownCard, statisticsCards } from '@/statistics/cards'
import StatisticsSlot from '@/statistics/StatisticsSlot.vue'
import GameSharesCard from '@/statistics/GameSharesCard.vue'
import RoundCard from '@/rounds/RoundCard.vue'
import RoundFallback from '@/communities/fallbacks/RoundFallback.vue'
import RoundHistory from '@/rounds/RoundHistory.vue'
import type { RoundReview } from '@/rounds/review'
import { _resetCountdownState } from '@/communities/useCountdown'
import { SPOILER_HOLD_MS, announceResults } from '@/ui/resultsLanding'
import { useRound } from '@/rounds/useRound'
import type { RoundStage } from '@/rounds/useRound'

/**
 * Stubbed at the page level: what the section renders is covered by `RoundHistory.spec.ts`, and the
 * real component would fetch. This file only checks the page's wiring — which entry point the
 * history is given.
 */
vi.mock('@/rounds/RoundHistory.vue', () => ({
  default: defineComponent({
    name: 'RoundHistory',
    props: { slug: { type: String, required: true }, from: { type: Number, default: null } },
    template: '<div data-test="round-history" />',
  }),
}))

// The page mounts RoundFallback, which uses the module-level countdown clock.
enableAutoUnmount(afterEach)
beforeEach(_resetCountdownState)
beforeEach(_resetAuthState)
// No points and records unless a case says so; unmocked, the slot would fetch for real.
beforeEach(() => {
  vi.spyOn(statistics, 'getPointsHistory').mockResolvedValue({ rounds: [], points: {} })
  vi.spyOn(statistics, 'getRecords').mockResolvedValue([])
})
// Unconditional, so a case that fails between `useFakeTimers` and its last assertion cannot leave
// the rest of the file on a frozen clock. A no-op when the timers are already real.
afterEach(() => vi.useRealTimers())

/**
 * `useRound` is mocked at the page level: its own derivation of `stage` from a `RoundResponse` is
 * already covered by `src/rounds/__tests__/useRound.spec.ts`, so this file only has to check the
 * page's wiring — which branch a given `stage` picks, and that a `guessed` emit reaches the
 * roster's `refresh`. Real `ref`/`computed` (not plain objects) so the template's auto-unwrapping
 * behaves exactly as it does for the real hook.
 */
vi.mock('@/rounds/useRound', () => ({ useRound: vi.fn() }))

function mockUseRound(
  over: {
    stage?: RoundStage
    loading?: boolean
    failed?: boolean
    round?: RoundResponse | null
  } = {},
): ReturnType<typeof useRound> {
  return {
    round: ref(over.round ?? null),
    state: ref(over.loading ? 'loading' : over.failed ? 'failed' : 'ready'),
    stage: computed(() => over.stage ?? 'no-game'),
    busy: ref(false),
    notice: ref(null),
    reveal: vi.fn().mockResolvedValue(undefined),
    submit: vi.fn().mockResolvedValue(undefined),
    skip: vi.fn().mockResolvedValue(undefined),
    giveUp: vi.fn().mockResolvedValue(undefined),
    reload: vi.fn().mockResolvedValue(undefined),
  }
}

const aRoundResponse = (over: Partial<RoundResponse> = {}): RoundResponse => ({
  round: { number: 12, start: '2026-08-14T10:00:00Z', end: '2026-08-15T10:00:00Z' },
  game: {
    id: 'guess-hue',
    displayName: 'Farbgespür',
    requiresReveal: false,
    scoresOnDuration: false,
  },
  noGameReason: null,
  previousRoundNumber: null,
  scene: null,
  payload: null,
  solution: null,
  me: null,
  others: [],
  awardRule: 'ALL_QUALIFYING',
  awardPoints: 1,
  canOverride: false,
  roundGameId: null,
  assetKeys: {},
  ...over,
})

beforeEach(() => {
  vi.mocked(useRound).mockReturnValue(mockUseRound())
})

const community: CommunityResponse = {
  id: 'c1',
  name: 'Team',
  slug: 'team',
  edition: null,
  viewerIsAdmin: false,
  pendingCount: 0,
  viewerIdentity: null,
  hasTrophy: false,
}

const withEdition: Partial<CommunityResponse> = {
  edition: {
    id: 'e1',
    label: null,
    targetAt: '2026-06-25T09:00:00Z',
    targetTimezone: 'Europe/Berlin',
    phaseTwoStartRound: null,
    gamesFromRound: -24,
    gamesUntilRound: 0,
    frozen: false,
  },
}

function mountPage(over: Partial<CommunityResponse> = {}) {
  return mount(Page, {
    global: {
      provide: {
        [communityKey as symbol]: {
          community: ref({ ...community, ...over }),
          refresh: async () => {},
        },
      },
    },
  })
}

describe('community home', () => {
  it('reserves the row height while loading, so nothing jumps', () => {
    vi.spyOn(api, 'getRoster').mockReturnValue(new Promise(() => {}))
    const w = mountPage()
    expect(w.find('[data-test="roster-placeholder"]').exists()).toBe(true)
  })

  // happy-dom computes no layout, so this cannot measure the jump — it pins the decision that let
  // the jump in: the height must come from one place. Three branches each carrying their own
  // min-height is how the loading state ended up 10px shorter than a row with live-points badges.
  it('takes the reserved height from the section, not from each state', async () => {
    vi.spyOn(api, 'getRoster').mockResolvedValue([
      {
        userId: 'u1',
        shortName: 'AMY',
        fullName: 'amy',
        bgColorHex: '#8e44ad',
        streak: 0,
        points: { stable: 3, live: { points: 5, provisional: true } },
      },
    ])
    const w = mountPage()
    const section = w.get('section')
    expect(section.classes()).toContain('min-h-[86px]')
    expect(w.get('[data-test="roster-placeholder"]').classes().join(' ')).not.toContain('min-h')
    await flushPromises()
    expect(w.get('section').classes()).toContain('min-h-[86px]')
    expect(w.get('[data-test="row"]').classes().join(' ')).not.toContain('min-h')
  })

  it('tells the row who the viewer is, so their own rise can box its way through', async () => {
    // Only the viewer's own climb gets the shoving treatment (see members/reorder.ts), and the row
    // has no way to know who that is — the page is where the session and the roster meet.
    const viewer: MeResponse = {
      id: 'u1',
      username: 'amy',
      githubLogin: 'amy',
      githubName: null,
      email: null,
      bgColorHex: null,
      displayName: null,
      avatar: { shortName: 'AMY', bgColorHex: '#8e44ad' },
      isSuperAdmin: false,
      mayCreateCommunities: false,
      createdAt: null,
    }
    vi.spyOn(client, 'apiFetch').mockResolvedValue(viewer)
    await useAuth().bootstrap()
    vi.spyOn(api, 'getRoster').mockResolvedValue([
      {
        userId: 'u1',
        shortName: 'AMY',
        fullName: 'amy',
        bgColorHex: '#8e44ad',
        streak: 0,
        points: { stable: 3 },
      },
    ])

    const w = mountPage()
    await flushPromises()

    expect(w.findComponent(MemberRow).props('meId')).toBe('u1')
  })

  it('renders the row once the roster arrives', async () => {
    vi.spyOn(api, 'getRoster').mockResolvedValue([
      {
        userId: 'u1',
        shortName: 'AMY',
        fullName: 'amy',
        bgColorHex: '#8e44ad',
        streak: 0,
        points: { stable: 3 },
      },
    ])
    const w = mountPage()
    await flushPromises()
    expect(w.find('[data-swarm-item]').exists()).toBe(true)
    expect(w.find('[data-test="roster-placeholder"]').exists()).toBe(false)
  })

  it('says so when the roster cannot be loaded', async () => {
    vi.spyOn(api, 'getRoster').mockRejectedValue(new Error('boom'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = mountPage()
    await flushPromises()
    expect(w.find('[data-test="roster-error"]').text()).toContain('konnten nicht')
  })

  it('fills the space below the row with the fallback content', async () => {
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const w = mountPage()
    await flushPromises()
    expect(w.find('[data-test="fallback-no-date"]').text()).toContain('Noch kein Termin')
  })

  it('withholds the roster from the fallback until it has loaded', () => {
    vi.spyOn(api, 'getRoster').mockReturnValue(new Promise(() => {}))
    const w = mountPage()
    expect(w.findComponent(RoundFallback).props('members')).toBe(null)
  })

  // A failed roster never retries, so null ("not known yet") would hold the card at a placeholder
  // forever; [] is "no winner information", which the card can still say something about.
  it('tells the fallback there is no winner when the roster failed', async () => {
    vi.spyOn(api, 'getRoster').mockRejectedValue(new Error('boom'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = mountPage()
    await flushPromises()
    expect(w.findComponent(RoundFallback).props('members')).toEqual([])
  })

  it('shows the round card when the round has a game', () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'playing' }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const w = mountPage()
    expect(w.findComponent(RoundCard).exists()).toBe(true)
  })

  // Round card, then the countdown and the statistics as one carousel, then the history.
  it('hangs the countdown and the statistics as a carousel under the round card', () => {
    vi.mocked(useRound).mockReturnValue(
      mockUseRound({ stage: 'playing', round: aRoundResponse({ previousRoundNumber: 13 }) }),
    )
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const w = mountPage(withEdition)

    const carousel = w.getComponent(CardCarousel)
    expect(carousel.props('cards')).toEqual([countdownCard, ...statisticsCards])
    expect(carousel.getComponent(RoundFallback).props('countdownOnly')).toBe(true)

    // Sibling order on the page; the fallback renders nothing until the countdown lands.
    const order = (w.vm.$.subTree.children as VNode[])
      .map((n) => {
        const t = n.type as { name?: string; __name?: string }
        return t.name ?? t.__name
      })
      .filter((name) => name !== undefined)
    expect(order).toEqual(['RoundCard', 'StatisticsSlot', 'RoundHistory'])
  })

  it('hands the statistics the roster in its displayed order', async () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'playing', round: aRoundResponse() }))
    const roster = ['u-2', 'u-1'].map((userId) => ({
      userId,
      shortName: userId,
      fullName: userId,
      bgColorHex: '#336699',
      points: { stable: 0 },
      streak: 0,
    }))
    vi.spyOn(api, 'getRoster').mockResolvedValue(roster)
    const w = mountPage(withEdition)
    await flushPromises()
    expect(w.getComponent(StatisticsSlot).props('members')).toEqual(roster)
  })

  it('loads the statistics only once swiped to', async () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'playing', round: aRoundResponse() }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const get = vi
      .spyOn(statistics, 'getGameShares')
      .mockResolvedValue([{ id: 'guess-hue', displayName: 'Farbgespür', rounds: 3 }])
    const w = mountPage(withEdition)
    await flushPromises()
    expect(get).not.toHaveBeenCalled()

    w.getComponent(CardCarousel).vm.$emit('update:active', 1)
    await flushPromises()

    expect(get).toHaveBeenCalledTimes(1)
    expect(w.findComponent(GameSharesCard).exists()).toBe(true)
  })

  it('shows the statistics alone under the poster after the target', async () => {
    vi.mocked(useRound).mockReturnValue(
      mockUseRound({
        stage: 'no-game',
        round: aRoundResponse({
          round: { number: 1, start: '2026-08-14T10:00:00Z', end: '2026-08-15T10:00:00Z' },
          game: null,
        }),
      }),
    )
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    vi.spyOn(statistics, 'getGameShares').mockResolvedValue([
      { id: 'guess-hue', displayName: 'Farbgespür', rounds: 3 },
    ])
    const w = mountPage(withEdition)
    await flushPromises()

    expect(w.getComponent(CardCarousel).props('cards')).toEqual([
      { id: 'games', label: 'Spielverteilung' },
    ])
    expect(w.findComponent(GameSharesCard).exists()).toBe(true)

    // Under the poster, above the history.
    const slot = w.getComponent(StatisticsSlot).element
    const history = w.getComponent(RoundHistory).element
    expect(slot.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('keeps the countdown alone before the game window', async () => {
    vi.mocked(useRound).mockReturnValue(
      mockUseRound({
        stage: 'no-game',
        round: aRoundResponse({
          round: { number: -40, start: '2026-08-14T10:00:00Z', end: '2026-08-15T10:00:00Z' },
          game: null,
        }),
      }),
    )
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const get = vi.spyOn(statistics, 'getGameShares').mockResolvedValue([])
    const w = mountPage(withEdition)
    await flushPromises()

    expect(w.findComponent(CardCarousel).exists()).toBe(false)
    expect(w.find('[data-test="statistics-placeholder"]').exists()).toBe(false)
    expect(get).not.toHaveBeenCalled()
  })

  it('drops the slot when there is nothing to count', async () => {
    vi.mocked(useRound).mockReturnValue(
      mockUseRound({
        stage: 'no-game',
        round: aRoundResponse({
          round: { number: 1, start: '2026-08-14T10:00:00Z', end: '2026-08-15T10:00:00Z' },
          game: null,
        }),
      }),
    )
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    vi.spyOn(statistics, 'getGameShares').mockResolvedValue([])
    const w = mountPage(withEdition)
    await flushPromises()

    expect(w.find('[data-test="statistics-placeholder"]').exists()).toBe(false)
    expect(w.findComponent(GameSharesCard).exists()).toBe(false)
    expect(w.findComponent(RoundHistory).exists()).toBe(true)
  })

  it('swaps the carousel for the poster slot when the target passes', async () => {
    const hook = mockUseRound({ stage: 'playing', round: aRoundResponse() })
    const stage = ref<RoundStage>('playing')
    hook.stage = computed(() => stage.value)
    vi.mocked(useRound).mockReturnValue(hook)
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    vi.spyOn(statistics, 'getGameShares').mockResolvedValue([
      { id: 'guess-hue', displayName: 'Farbgespür', rounds: 3 },
    ])
    const w = mountPage(withEdition)
    await flushPromises()
    expect(w.findComponent(CardCarousel).exists()).toBe(true)

    hook.round.value = aRoundResponse({
      round: { number: 1, start: '2026-08-14T10:00:00Z', end: '2026-08-15T10:00:00Z' },
      game: null,
    })
    stage.value = 'no-game'
    await flushPromises()

    expect(w.getComponent(CardCarousel).props('cards')).toEqual([
      { id: 'games', label: 'Spielverteilung' },
    ])
    expect(w.findComponent(GameSharesCard).exists()).toBe(true)
  })

  // `useRound` reloads only after a 409, so the page itself must refetch at the target; otherwise
  // the countdown card empties out and the statistics never take over.
  describe('at the target', () => {
    const numbered = (number: number, end = '2026-06-25T09:00:00Z') =>
      aRoundResponse({ round: { number, start: '2026-06-24T09:00:00Z', end } })

    /** The page at `clock` on the client and `serverNow` on the server; the target is 09:00:00. */
    async function arrive(clock: string, serverNow: string, number: number) {
      vi.useFakeTimers()
      vi.setSystemTime(Date.parse(`2026-06-25T${clock}Z`))
      // The fallback's countdown load sets the shared skew.
      vi.spyOn(countdownApi, 'getCountdown').mockResolvedValue({
        serverNow: `2026-06-25T${serverNow}Z`,
      } as never)
      const hook = mockUseRound({ stage: 'playing', round: numbered(number) })
      vi.mocked(hook.reload).mockImplementation(async () => {
        const ahead = Date.parse(`2026-06-25T${clock}Z`) - Date.parse(`2026-06-25T${serverNow}Z`)
        const past = Date.now() - ahead >= Date.parse('2026-06-25T09:00:00Z')
        hook.round.value = numbered(past ? 1 : 0)
      })
      vi.mocked(useRound).mockReturnValue(hook)
      vi.spyOn(api, 'getRoster').mockResolvedValue([])
      vi.spyOn(statistics, 'getGameShares').mockResolvedValue([])
      mountPage(withEdition)
      await flushPromises()
      return hook
    }

    it('reloads the round once the clock passes it, and not before', async () => {
      const hook = await arrive('08:59:55', '08:59:55', 0)

      await vi.advanceTimersByTimeAsync(3000)
      expect(hook.reload).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(3000)
      expect(hook.reload).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(60_000)
      expect(hook.reload).toHaveBeenCalledTimes(1)
    })

    it('does not reload when it is already past on arrival', async () => {
      const hook = await arrive('09:00:30', '09:00:30', 1)
      await vi.advanceTimersByTimeAsync(5000)
      expect(hook.reload).not.toHaveBeenCalled()
    })

    // A phone waking up at the target has no network yet.
    it('tries again while the reload fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const hook = await arrive('08:59:55', '08:59:55', 0)
      vi.mocked(hook.reload).mockRejectedValueOnce(new Error('offline'))

      await vi.advanceTimersByTimeAsync(6000)
      expect(hook.reload).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(5000)
      expect(hook.reload).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(hook.reload).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(hook.reload).toHaveBeenCalledTimes(2)
    })

    // Before the countdown load has corrected it, the client's clock reads as past the target.
    it('hands over with a client clock ahead of the server', async () => {
      const hook = await arrive('09:00:50', '08:59:50', 0)
      await vi.advanceTimersByTimeAsync(5000)
      expect(hook.round.value!.round!.number).toBe(0)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(hook.round.value!.round!.number).toBe(1)
    })

    it('stops asking when the target has moved away', async () => {
      const hook = await arrive('08:59:55', '08:59:55', 0)
      vi.mocked(hook.reload).mockImplementation(async () => {
        hook.round.value = numbered(-6, '2026-06-26T09:00:00Z')
      })
      await vi.advanceTimersByTimeAsync(60_000)
      expect(hook.reload).toHaveBeenCalledTimes(1)
    })
  })

  // A game this build has no renderer for, so the card mounts without a real game under it: only
  // what the page hands the card is under test here.
  const unrendered = {
    id: 'no-renderer',
    displayName: '?',
    requiresReveal: false,
    scoresOnDuration: false,
  }

  it("hands the card the running round's assets, addressed by its own run", () => {
    const key = { key: 'a2V5', mediaType: 'audio/mpeg' }
    const round = aRoundResponse({
      game: unrendered,
      roundGameId: 'rg-12',
      assetKeys: { 'clip-0': key },
    })
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'playing', round }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])

    const assets = mountPage().getComponent(RoundCard).props('assets') as RoundAssets

    expect(assets.url('photo')).toBe('/api/communities/team/rounds/12/assets/photo?round=rg-12')
    expect(assets.key('clip-0')).toEqual(key)
    expect(assets.key('clip-1')).toBeNull()
  })

  it('hands the card no assets while the round has no game row', () => {
    const round = aRoundResponse({ game: unrendered })
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'playing', round }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])

    expect(mountPage().getComponent(RoundCard).props('assets')).toBeUndefined()
  })

  it('falls back to the countdown when the round has no game', () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'no-game' }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const w = mountPage()
    expect(w.findComponent(RoundFallback).exists()).toBe(true)
    expect(w.findComponent(RoundFallback).props('countdownOnly')).toBe(false)
    expect(w.findComponent(RoundCard).exists()).toBe(false)
  })

  it('does not flip between the card and the fallback while the round is loading', () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ loading: true }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const w = mountPage()
    expect(w.find('[data-test="round-placeholder"]').exists()).toBe(true)
    expect(w.findComponent(RoundCard).exists()).toBe(false)
    expect(w.findComponent(RoundFallback).exists()).toBe(false)
  })

  // The placeholder reserves the round's height, and `aspect-square` makes that height its width.
  // Without the bleed it reserves 343px where the card will be 375, so the page drops 32px the
  // moment the response lands — the very jump this element exists to prevent.
  it('reserves the width the round will actually have', () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ loading: true }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const w = mountPage()
    const placeholder = w.get('[data-test="round-placeholder"]')

    expect(placeholder.classes()).toContain('round-bleed')
    expect(placeholder.classes()).toContain('aspect-square')
    expect(placeholder.classes()).not.toContain('w-full')
  })

  // Mirrors the roster's own `roster-error` branch just above it: a transient 500 must say so,
  // not fall through to the "no game" fallback — which for a running event reads as "Und jetzt
  // viel Spaß zusammen!", i.e. the opposite of "something is wrong, try again later".
  it('says so instead of falling back when the round failed to load', () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ failed: true }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const w = mountPage()
    expect(w.find('[data-test="round-error"]').text()).toContain('konnte nicht')
    expect(w.findComponent(RoundFallback).exists()).toBe(false)
    expect(w.findComponent(RoundCard).exists()).toBe(false)
  })

  // The failed-load branch must win even when `stage` still reads a stale card-worthy value —
  // e.g. the GET succeeded (so `stage` derived `sealed`) but a later implicit reveal 404'd (so
  // `state` flipped to `failed`). Pins the ordering fix: `roundState === 'failed'` is checked
  // ahead of `stage !== 'no-game'`, not the other way round.
  it('never renders a play affordance when the round failed to load, even with a stale sealed stage', () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ failed: true, stage: 'sealed' }))
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    const w = mountPage()
    expect(w.find('[data-test="round-error"]').text()).toContain('konnte nicht')
    expect(w.findComponent(RoundCard).exists()).toBe(false)
    expect(w.findComponent(RoundFallback).exists()).toBe(false)
  })

  // The card's own contract (submit went through ⇒ emit `guessed`) is RoundCard's own test's job;
  // these two only check what the page does with that emit — so the emit is triggered directly
  // rather than by driving a game component to a real guess.
  //
  // What the page must route it into is `refreshAfterGuess`, not `refresh`: the round's points are
  // in the roster's answer the moment the guess is accepted, and the ranking would print them
  // above a game that is still revealing them. The hold itself belongs to `useRoster` and is
  // tested there; here it is only the wiring — hence the fake timers.
  it('takes the new points and the new order once the game has shown them', async () => {
    vi.useFakeTimers()
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'playing' }))
    const amy = {
      userId: 'u1',
      shortName: 'AMY',
      fullName: 'amy',
      bgColorHex: '#8e44ad',
      streak: 0,
    }
    const fry = {
      userId: 'u2',
      shortName: 'FRY',
      fullName: 'fry',
      bgColorHex: '#bf40b3',
      streak: 0,
    }
    const getRoster = vi.spyOn(api, 'getRoster')
    // Reset, not a queue of `Once`s: spies are installed per test and never restored here, so both
    // the call counter *and* unconsumed queue entries carry over from this file's earlier tests.
    getRoster.mockReset()
    let answer: RosterMemberResponse[] = [
      { ...fry, points: { stable: 3 } },
      { ...amy, points: { stable: 0 } },
    ]
    getRoster.mockImplementation(async () => answer)
    const w = mountPage()
    await vi.advanceTimersByTimeAsync(0)
    getRoster.mockClear()
    // The server ranks by stable + live, so a guess can reorder the row: amy's live points overtake
    // fry. The row has to follow that, badges and order both — but not before its time.
    answer = [
      { ...amy, points: { stable: 0, live: { points: 5, provisional: true } } },
      { ...fry, points: { stable: 3 } },
    ]

    await w.findComponent(RoundCard).vm.$emit('guessed')
    await vi.advanceTimersByTimeAsync(0)

    expect(w.findAll('[data-swarm-item]').map((el) => el.attributes('aria-label'))).toEqual([
      'fry, 3 Punkte',
      'amy, 0 Punkte',
    ])

    // The reveal's results land: the answer, asked at once, shows now.
    announceResults()
    await vi.advanceTimersByTimeAsync(0)

    expect(getRoster).toHaveBeenCalledTimes(1)
    expect(w.findAll('[data-swarm-item]').map((el) => el.attributes('aria-label'))).toEqual([
      'amy, 0 Punkte, diese Runde vorläufig +5',
      'fry, 3 Punkte',
    ])
  })

  it('patches the row in place after a guess instead of flying it in again', async () => {
    vi.useFakeTimers()
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'playing' }))
    const getRoster = vi.spyOn(api, 'getRoster')
    getRoster.mockReset()
    getRoster.mockResolvedValue([
      {
        userId: 'u1',
        shortName: 'AMY',
        fullName: 'amy',
        bgColorHex: '#8e44ad',
        streak: 0,
        points: { stable: 0 },
      },
    ])
    const w = mountPage()
    await vi.advanceTimersByTimeAsync(0)
    const rowBefore = w.get('[data-test="row"]').element

    await w.findComponent(RoundCard).vm.$emit('guessed')
    await vi.advanceTimersByTimeAsync(SPOILER_HOLD_MS)
    await vi.advanceTimersByTimeAsync(0)

    // MemberRow measures its resting positions in `onMounted`, so a remount is exactly what replays
    // the fly-in. Same DOM element ⇒ the row was patched, not torn down and rebuilt. The
    // placeholder is the visible half of that tear-down: `state` must not dip through 'loading'.
    expect(w.get('[data-test="row"]').element).toBe(rowBefore)
    expect(w.find('[data-test="roster-placeholder"]').exists()).toBe(false)
  })

  // A ballot re-scores the round on the server, so the roster's points move just as after a guess.
  // Unlike a guess there is nothing to hold for: the scoreboard shows the new numbers at once.
  it('takes the new points right after a ballot on the running round', async () => {
    const round = aRoundResponse({ game: unrendered })
    vi.mocked(useRound).mockReturnValue(mockUseRound({ stage: 'playing', round }))
    vi.spyOn(rounds, 'castVote').mockResolvedValue(round)
    const amy = {
      userId: 'u1',
      shortName: 'AMY',
      fullName: 'amy',
      bgColorHex: '#8e44ad',
      streak: 0,
    }
    const getRoster = vi.spyOn(api, 'getRoster')
    getRoster.mockReset()
    getRoster.mockResolvedValue([
      { ...amy, points: { stable: 0, live: { points: 1, provisional: false } } },
    ])
    const w = mountPage()
    await flushPromises()
    getRoster.mockResolvedValue([
      { ...amy, points: { stable: 0, live: { points: 0, provisional: false } } },
    ])

    const review = w.getComponent(RoundCard).props('review') as RoundReview
    await review.vote('u1', 'FLAG')
    await flushPromises()

    expect(w.get('[data-swarm-item]').attributes('aria-label')).toBe(
      'amy, 0 Punkte, diese Runde ohne Punkte',
    )
  })

  it('leaves the roster alone when a ballot is refused', async () => {
    vi.mocked(useRound).mockReturnValue(
      mockUseRound({ stage: 'playing', round: aRoundResponse({ game: unrendered }) }),
    )
    vi.spyOn(rounds, 'castVote').mockRejectedValue(new Error('boom'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const getRoster = vi.spyOn(api, 'getRoster')
    getRoster.mockReset()
    getRoster.mockResolvedValue([])
    const w = mountPage()
    await flushPromises()
    getRoster.mockClear()

    const review = w.getComponent(RoundCard).props('review') as RoundReview
    await review.vote('u1', 'FLAG')
    await flushPromises()

    expect(getRoster).not.toHaveBeenCalled()
  })

  // The previous round is still open for review, and its points count into `stable`.
  it('takes the new points after a ballot in the history', async () => {
    const getRoster = vi.spyOn(api, 'getRoster')
    getRoster.mockReset()
    getRoster.mockResolvedValue([])
    vi.mocked(useRound).mockReturnValue(
      mockUseRound({ stage: 'no-game', round: aRoundResponse({ previousRoundNumber: 13 }) }),
    )
    const w = mountPage()
    await flushPromises()
    getRoster.mockClear()

    await w.findComponent(RoundHistory).vm.$emit('reviewed')
    await flushPromises()

    expect(getRoster).toHaveBeenCalledTimes(1)
  })

  it("hands the history the running round's previous-round pointer", () => {
    // `game: null` — the mocked `stage` is decoupled from the round data here (`useRound` itself
    // is mocked), and this test cares only about `from`. Keeping the real `guess-hue` id would
    // mount the actual game component, which requires a real payload/solution/`me` for a 'done'
    // round; irrelevant detail this test has no reason to supply.
    vi.mocked(useRound).mockReturnValue(
      mockUseRound({
        stage: 'done',
        round: aRoundResponse({ previousRoundNumber: 13, game: null }),
      }),
    )

    const w = mountPage()

    expect(w.findComponent(RoundHistory).props('from')).toBe(13)
  })

  it('hangs the history under the fallback too', () => {
    vi.mocked(useRound).mockReturnValue(
      mockUseRound({ stage: 'no-game', round: aRoundResponse({ previousRoundNumber: 13 }) }),
    )

    const w = mountPage()

    // After the event, looking back is the only reason left to open the page.
    expect(w.findComponent(RoundFallback).exists()).toBe(true)
    expect(w.findComponent(RoundHistory).props('from')).toBe(13)
  })

  it('mounts no history while the round is still loading', () => {
    vi.mocked(useRound).mockReturnValue(mockUseRound({ loading: true }))

    const w = mountPage()

    expect(w.findComponent(RoundHistory).exists()).toBe(false)
  })

  it('hands the card the reveal itself — the count-in is the hold on the cover now', async () => {
    vi.spyOn(api, 'getRoster').mockResolvedValue([])
    // `game: null` for the same reason as the history test above: no real game gets mounted.
    const hook = mockUseRound({ stage: 'sealed', round: aRoundResponse({ game: null }) })
    vi.mocked(useRound).mockReturnValue(hook)
    hook.busy.value = true

    const w = mountPage()
    await flushPromises()

    expect(w.getComponent(RoundCard).props('reveal')).toBe(hook.reveal)
    expect(w.getComponent(RoundCard).props('busy')).toBe(true)
  })
})
