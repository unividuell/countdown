/**
 * What the server sends for „Drückeberger“, narrowed by hand. `payload`, `outcome` and every stored
 * step arrive as `unknown` by contract, and a stale round may be junk.
 */

/** A click from stage `s` bursts iff the roll is `< s × stepPercent`. */
export interface PushLuckPayload {
  stepPercent: number
  cashOut: boolean
}

/** The server's answer to one click. */
export interface PushLuckRoll {
  burst: boolean
  reached: boolean
}

/** `clicks` counts every roll, the bursting one included. */
export interface PushLuckOutcome {
  clicks: number
  burst: boolean
}

/** Phase one only; `null` in phase two. */
export interface PushLuckSolution {
  target: number
}

/** One stored step: the roll behind a click, `0..99`. */
export interface PushLuckStep {
  roll: number
}

function isWhole(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

export function asPushLuckPayload(value: unknown): PushLuckPayload | null {
  const raw = asObject(value)
  if (!raw || !isWhole(raw.stepPercent) || typeof raw.cashOut !== 'boolean') return null

  return { stepPercent: raw.stepPercent, cashOut: raw.cashOut }
}

export function asPushLuckRoll(value: unknown): PushLuckRoll | null {
  const raw = asObject(value)
  if (!raw || typeof raw.burst !== 'boolean' || typeof raw.reached !== 'boolean') return null

  return { burst: raw.burst, reached: raw.reached }
}

export function asPushLuckOutcome(value: unknown): PushLuckOutcome | null {
  const raw = asObject(value)
  if (!raw || !isWhole(raw.clicks) || typeof raw.burst !== 'boolean') return null

  return { clicks: raw.clicks, burst: raw.burst }
}

export function asPushLuckSolution(value: unknown): PushLuckSolution | null {
  const raw = asObject(value)
  if (!raw || !isWhole(raw.target)) return null

  return { target: raw.target }
}

export function asPushLuckStep(value: unknown): PushLuckStep | null {
  const raw = asObject(value)
  if (!raw || !isWhole(raw.roll) || raw.roll < 0 || raw.roll > 99) return null

  return { roll: raw.roll }
}
