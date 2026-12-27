import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { inField } from '@/trophy/field'

const vectors = JSON.parse(
  readFileSync('../shared/trophy-tag/field-vectors.json', 'utf8'),
) as Record<'inside' | 'outside', [number, number][]>

describe('inField', () => {
  it.each(vectors.inside)('holds %i, %i', (x, y) => expect(inField(x, y)).toBe(true))

  it.each(vectors.outside)('refuses %i, %i', (x, y) => expect(inField(x, y)).toBe(false))
})
