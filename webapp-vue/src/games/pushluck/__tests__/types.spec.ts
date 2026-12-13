import { describe, expect, it } from 'vitest'
import {
  asPushLuckOutcome,
  asPushLuckPayload,
  asPushLuckRoll,
  asPushLuckSolution,
  asPushLuckStep,
} from '@/games/pushluck/types'

describe('asPushLuckPayload', () => {
  it('reads the exact shape', () => {
    expect(asPushLuckPayload({ stepPercent: 3, cashOut: true })).toEqual({
      stepPercent: 3,
      cashOut: true,
    })
  })

  it('drops junk', () => {
    expect(asPushLuckPayload({ stepPercent: 3 })).toBeNull()
    expect(asPushLuckPayload({ cashOut: true })).toBeNull()
    expect(asPushLuckPayload({ stepPercent: 1.5, cashOut: true })).toBeNull()
    expect(asPushLuckPayload(null)).toBeNull()
  })
})

describe('asPushLuckRoll', () => {
  it('reads the exact shape', () => {
    expect(asPushLuckRoll({ blown: false, reached: true })).toEqual({ blown: false, reached: true })
  })

  it('drops junk', () => {
    expect(asPushLuckRoll({ blown: false })).toBeNull()
    expect(asPushLuckRoll({ blown: 0, reached: true })).toBeNull()
  })
})

describe('asPushLuckOutcome', () => {
  it('reads the exact shape', () => {
    expect(asPushLuckOutcome({ clicks: 12, blown: true })).toEqual({ clicks: 12, blown: true })
  })

  it('drops junk', () => {
    expect(asPushLuckOutcome({ clicks: 12 })).toBeNull()
    expect(asPushLuckOutcome({ clicks: 1.5, blown: true })).toBeNull()
    expect(asPushLuckOutcome(undefined)).toBeNull()
  })
})

describe('asPushLuckSolution', () => {
  it('reads the exact shape', () => {
    expect(asPushLuckSolution({ target: 7 })).toEqual({ target: 7 })
  })

  it('drops junk', () => {
    expect(asPushLuckSolution({})).toBeNull()
    expect(asPushLuckSolution({ target: 7.5 })).toBeNull()
    expect(asPushLuckSolution(null)).toBeNull()
  })
})

describe('asPushLuckStep', () => {
  it('reads a roll within 0..99', () => {
    expect(asPushLuckStep({ roll: 0 })).toEqual({ roll: 0 })
    expect(asPushLuckStep({ roll: 99 })).toEqual({ roll: 99 })
  })

  it('drops junk and rolls out of range', () => {
    expect(asPushLuckStep({})).toBeNull()
    expect(asPushLuckStep({ roll: 100 })).toBeNull()
    expect(asPushLuckStep({ roll: -1 })).toBeNull()
    expect(asPushLuckStep({ roll: 1.5 })).toBeNull()
  })
})
