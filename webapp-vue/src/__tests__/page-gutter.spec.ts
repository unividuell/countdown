import { describe, expect, it } from 'vitest'

/**
 * `<main>` in `App.vue` owns the side gutter (`p-4`), the same 16px the header and footer keep. A
 * page's centred column sets its width and vertical rhythm only; a `px-*` of its own doubles the
 * gutter and puts the content out of line with the header. Read from source, as happy-dom lays
 * nothing out.
 */
const sources = {
  ...import.meta.glob<string>('/src/pages/**/*.vue', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob<string>(['/src/images/ImagePool.vue', '/src/audio/AudioPool.vue'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
}

describe('page columns', () => {
  it('reads every page', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20)
  })

  it.each(Object.entries(sources))('%s leaves the side gutter to <main>', (_, source) => {
    const columns = [...source.matchAll(/class="(mx-auto (?:sm:)?max-w-[^"]*)"/g)].map((m) => m[1]!)
    for (const column of columns) expect(column).not.toMatch(/(^|\s)px-\d/)
  })

  // The shell (`c/[slug].vue`) caps the column, from `sm` on. A second cap in a page makes its cards
  // narrower than the next page's, and below `sm` stops their bleed short of the edge.
  it.each(
    Object.entries(sources).filter(
      ([path, source]) =>
        path.startsWith('/src/pages/c/') &&
        /<(SectionCard|RoundSurface|\w+ProfileBlock)/.test(source),
    ),
  )('%s leaves the width of its cards to the shell', (_, source) => {
    expect(source).not.toMatch(/class="mx-auto (sm:)?max-w-/)
  })

  it("gives the profile outside a community the shell's column", () => {
    const column = 'mx-auto sm:max-w-xl'

    expect(sources['/src/pages/c/[slug].vue']).toContain(column)
    expect(sources['/src/pages/profile.vue']).toContain(column)
  })
})
