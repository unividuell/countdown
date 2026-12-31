import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

const refresh = vi.fn().mockResolvedValue(undefined)
const refreshInherited = vi.fn()
const community = ref({
  slug: 'team',
  name: 'Team',
  hasTrophy: false,
  viewerIdentity: {} as object | null,
})
vi.mock('@/communities/context', () => ({
  useCommunityContext: () => ({ community, refresh }),
}))
vi.mock('@/trophy/TrophyTagBlock.vue', () => ({
  default: {
    template: '<div data-test="trophy-block" :data-slug="slug" />',
    props: { slug: String },
  },
}))
const active = ref([
  { id: '1', name: 'Team', slug: 'team' },
  { id: '2', name: 'Other', slug: 'other' },
])
vi.mock('@/communities/useCommunities', async () => {
  const { computed } = await import('vue')
  return {
    useCommunities: () => ({ active, severalCommunities: computed(() => active.value.length > 1) }),
  }
})
vi.mock('@/profile/GlobalProfileBlock.vue', () => ({
  default: {
    template:
      '<button data-test="global-block" :data-several="String(severalCommunities)" @click="$emit(\'saved\')" />',
    props: { severalCommunities: Boolean },
    emits: ['saved'],
  },
}))
vi.mock('@/profile/CommunityProfileBlock.vue', () => ({
  default: {
    template:
      '<button data-test="community-block" :data-sole="String(!!sole)" @click="$emit(\'saved\')" />',
    props: { slug: String, communityName: String, sole: Boolean },
    emits: ['saved'],
    methods: { refreshInherited },
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
  community.value = { slug: 'team', name: 'Team', hasTrophy: false, viewerIdentity: {} }
  active.value = [
    { id: '1', name: 'Team', slug: 'team' },
    { id: '2', name: 'Other', slug: 'other' },
  ]
})

describe('/c/:slug/profile', () => {
  it('shows the community block above the global one', async () => {
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    const w = mount(Page)
    const html = w.html()
    expect(html.indexOf('community-block')).toBeLessThan(html.indexOf('global-block'))
  })

  it('refreshes the community once the override was saved, so the header follows', async () => {
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    const w = mount(Page)
    await w.get('[data-test="community-block"]').trigger('click')
    expect(refresh).toHaveBeenCalled()
  })

  // The header draws `activeCommunity.viewerIdentity ?? user.avatar`, and the community-bound
  // half wins the `??`. Without this the header would keep the pre-save initials until the user
  // left the community area entirely — the roster on this very page already shows the new name.
  it('refreshes the community after a GLOBAL save too, so the header cannot go stale', async () => {
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    const w = mount(Page)
    await w.get('[data-test="global-block"]').trigger('click')
    expect(refresh).toHaveBeenCalled()
  })

  it('has the community block restate what is inherited after a global save', async () => {
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    const w = mount(Page)
    await w.get('[data-test="global-block"]').trigger('click')
    expect(refreshInherited).toHaveBeenCalled()
  })

  it('leaves the inherited line alone when only the override was saved', async () => {
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    const w = mount(Page)
    await w.get('[data-test="community-block"]').trigger('click')
    expect(refreshInherited).not.toHaveBeenCalled()
  })

  it('offers the split only to a member of several communities', async () => {
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    const w = mount(Page)
    expect(w.get('[data-test="community-block"]').attributes('data-sole')).toBe('false')
    expect(w.get('[data-test="global-block"]').attributes('data-several')).toBe('true')
  })

  // Edits land in the community and nowhere else: leaving or joining another community later
  // cannot change what applies here.
  it('lets a member of one community edit this community alone', async () => {
    active.value = [{ id: '1', name: 'Team', slug: 'team' }]
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    const w = mount(Page)
    expect(w.get('[data-test="community-block"]').attributes('data-sole')).toBe('true')
    expect(w.find('[data-test="global-block"]').exists()).toBe(false)
  })

  it('offers the trophy stencil between the two blocks, where there is a trophy', async () => {
    community.value = { ...community.value, hasTrophy: true }
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    const w = mount(Page)

    expect(w.get('[data-test="trophy-block"]').attributes('data-slug')).toBe('team')
    const order = w.findAll('[data-test]').map((e) => e.attributes('data-test'))
    expect(order).toEqual(['community-block', 'trophy-block', 'global-block'])
  })

  it('offers none without a trophy, nor to a super-admin who is no member', async () => {
    const Page = (await import('@/pages/c/[slug]/profile.vue')).default
    expect(mount(Page).find('[data-test="trophy-block"]').exists()).toBe(false)

    community.value = { ...community.value, hasTrophy: true, viewerIdentity: null }
    expect(mount(Page).find('[data-test="trophy-block"]').exists()).toBe(false)
  })
})
