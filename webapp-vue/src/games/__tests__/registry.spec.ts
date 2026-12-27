import { describe, expect, it } from 'vitest'
import { gameComponents } from '@/games/registry'
import CopyBlocksGame from '@/games/copyblocks/CopyBlocksGame.vue'

describe('registry', () => {
  it('registers copy-blocks to load on demand, keeping three.js out of other pages', () => {
    expect(gameComponents['copy-blocks']).toBeDefined()
    expect(gameComponents['copy-blocks']).not.toBe(CopyBlocksGame)
  })
})
