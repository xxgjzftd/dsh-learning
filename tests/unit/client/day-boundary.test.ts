import { afterEach, describe, expect, it, vi } from 'vitest'
import { dateKeyInTimeZone } from '../../../src/shared/pure'
import { millisUntilNextLocalMidnight } from '../../../src/client/day-boundary'

const LOS_ANGELES = 'America/Los_Angeles'
const HOUR_MS = 60 * 60 * 1000

afterEach(() => {
  vi.useRealTimers()
})

describe('millisUntilNextLocalMidnight', () => {
  it('computes a 23-hour day across the Los Angeles spring-forward boundary', () => {
    vi.useFakeTimers()
    const start = new Date('2026-03-08T08:00:00.000Z')
    const nextMidnight = new Date('2026-03-09T07:00:00.000Z')
    const gap = nextMidnight.getTime() - start.getTime()
    vi.setSystemTime(start)

    const delay = millisUntilNextLocalMidnight(new Date(), LOS_ANGELES)

    expect(gap).toBe(23 * HOUR_MS)
    expect(delay).toBe(gap + 500)
    vi.advanceTimersByTime(gap - 1)
    expect(dateKeyInTimeZone(new Date(), LOS_ANGELES)).toBe('2026-03-08')
    vi.advanceTimersByTime(1)
    expect(dateKeyInTimeZone(new Date(), LOS_ANGELES)).toBe('2026-03-09')
  })

  it('computes a 25-hour day across the Los Angeles fall-back boundary', () => {
    vi.useFakeTimers()
    const start = new Date('2026-11-01T07:00:00.000Z')
    const nextMidnight = new Date('2026-11-02T08:00:00.000Z')
    const gap = nextMidnight.getTime() - start.getTime()
    vi.setSystemTime(start)

    const delay = millisUntilNextLocalMidnight(new Date(), LOS_ANGELES)

    expect(gap).toBe(25 * HOUR_MS)
    expect(delay).toBe(gap + 500)
    vi.advanceTimersByTime(gap - 1)
    expect(dateKeyInTimeZone(new Date(), LOS_ANGELES)).toBe('2026-11-01')
    vi.advanceTimersByTime(1)
    expect(dateKeyInTimeZone(new Date(), LOS_ANGELES)).toBe('2026-11-02')
  })

  it('accounts for the spring-forward transition when starting before it', () => {
    vi.useFakeTimers()
    const start = new Date('2026-03-08T09:00:00.000Z')
    const nextMidnight = new Date('2026-03-09T07:00:00.000Z')
    const gap = nextMidnight.getTime() - start.getTime()
    vi.setSystemTime(start)

    const delay = millisUntilNextLocalMidnight(new Date(), LOS_ANGELES)

    expect(gap).toBe(22 * HOUR_MS)
    expect(delay).toBe(gap + 500)
    vi.advanceTimersByTime(gap - 1)
    expect(dateKeyInTimeZone(new Date(), LOS_ANGELES)).toBe('2026-03-08')
    vi.advanceTimersByTime(1)
    expect(dateKeyInTimeZone(new Date(), LOS_ANGELES)).toBe('2026-03-09')
  })

  it('keeps the 24-hour boundary in a time zone without daylight saving', () => {
    vi.useFakeTimers()
    const start = new Date('2026-01-10T04:00:00.000Z')
    const nextMidnight = new Date('2026-01-10T16:00:00.000Z')
    const gap = nextMidnight.getTime() - start.getTime()
    vi.setSystemTime(start)

    const delay = millisUntilNextLocalMidnight(new Date(), 'Asia/Shanghai')

    expect(gap).toBe(12 * HOUR_MS)
    expect(delay).toBe(gap + 500)
    vi.advanceTimersByTime(gap - 1)
    expect(dateKeyInTimeZone(new Date(), 'Asia/Shanghai')).toBe('2026-01-10')
    vi.advanceTimersByTime(1)
    expect(dateKeyInTimeZone(new Date(), 'Asia/Shanghai')).toBe('2026-01-11')
  })
})
