import { describe, expect, it } from 'vitest'
import {
  addCalendarDays,
  dateKeyInTimeZone,
  isDateKey,
  isReviewRating,
  isValidTimeZone,
  isUtcInstant,
  nextReviewSchedule,
  toUtcInstant,
} from '../../../src/shared'

const SHANGHAI = 'Asia/Shanghai'
const LOS_ANGELES = 'America/Los_Angeles'

describe('dateKeyInTimeZone', () => {
  it('computes the calendar day from the instant in the requested time zone', () => {
    const instant = '2026-03-08T07:30:00.000Z'

    expect(dateKeyInTimeZone(instant, LOS_ANGELES)).toBe('2026-03-07')
    expect(dateKeyInTimeZone(instant, SHANGHAI)).toBe('2026-03-08')
  })

  it('rolls the local day at the time zone midnight boundary', () => {
    const beforeMidnight = '2026-01-09T15:59:59.000Z'
    const atMidnight = '2026-01-09T16:00:00.000Z'

    expect(dateKeyInTimeZone(beforeMidnight, SHANGHAI)).toBe('2026-01-09')
    expect(dateKeyInTimeZone(atMidnight, SHANGHAI)).toBe('2026-01-10')
  })

  it('handles the daylight saving transition without shifting the calendar day', () => {
    expect(dateKeyInTimeZone('2026-03-08T09:30:00.000Z', LOS_ANGELES)).toBe(
      '2026-03-08',
    )
    expect(dateKeyInTimeZone('2026-11-01T08:30:00.000Z', LOS_ANGELES)).toBe(
      '2026-11-01',
    )
  })

  it('accepts Date, timestamp and string instants', () => {
    const instant = '2026-01-10T04:00:00.000Z'

    expect(dateKeyInTimeZone(new Date(instant), SHANGHAI)).toBe('2026-01-10')
    expect(dateKeyInTimeZone(Date.parse(instant), SHANGHAI)).toBe('2026-01-10')
    expect(dateKeyInTimeZone(instant, SHANGHAI)).toBe('2026-01-10')
  })

  it('rejects an invalid time zone', () => {
    expect(() =>
      dateKeyInTimeZone('2026-01-10T04:00:00.000Z', 'Mars/Olympus'),
    ).toThrow(RangeError)
  })

  it('rejects an unparseable instant', () => {
    expect(() => dateKeyInTimeZone('not-a-date', SHANGHAI)).toThrow(RangeError)
  })
})

describe('isValidTimeZone', () => {
  it('accepts IANA names including UTC', () => {
    expect(isValidTimeZone(SHANGHAI)).toBe(true)
    expect(isValidTimeZone(LOS_ANGELES)).toBe(true)
    expect(isValidTimeZone('UTC')).toBe(true)
  })

  it('rejects offsets, whitespace and unknown names', () => {
    expect(isValidTimeZone('+08:00')).toBe(false)
    expect(isValidTimeZone('UTC+8')).toBe(false)
    expect(isValidTimeZone(' Asia/Shanghai ')).toBe(false)
    expect(isValidTimeZone('')).toBe(false)
    expect(isValidTimeZone('Mars/Olympus')).toBe(false)
    expect(isValidTimeZone(8)).toBe(false)
  })
})

describe('isDateKey', () => {
  it('accepts real calendar days', () => {
    expect(isDateKey('2026-01-10')).toBe(true)
    expect(isDateKey('2024-02-29')).toBe(true)
  })

  it.each(['2026-02-30', '2025-02-29', '2026-13-01', '2026-00-10', '2026-1-1', '2026-01-10T00:00:00Z', '', 20260110])(
    'rejects %s',
    (value) => {
      expect(isDateKey(value)).toBe(false)
    },
  )
})

describe('isUtcInstant', () => {
  it('accepts UTC instants with optional milliseconds', () => {
    expect(isUtcInstant('2026-01-10T04:00:00Z')).toBe(true)
    expect(isUtcInstant('2026-01-10T04:00:00.123Z')).toBe(true)
  })

  it.each(['2026-01-10T04:00:00+08:00', '2026-01-10', '2026-02-30T00:00:00Z', '2026-01-10T24:00:00Z', '2026-01-10T04:00:60Z', '2026-01-10 04:00:00Z', '2026-01-10T04:00:00.1234Z'])(
    'rejects %s',
    (value) => {
      expect(isUtcInstant(value)).toBe(false)
    },
  )
})

describe('toUtcInstant', () => {
  it('normalizes Date, string and timestamp inputs', () => {
    const expected = '2026-01-10T04:00:00.000Z'

    expect(toUtcInstant(new Date(expected))).toBe(expected)
    expect(toUtcInstant(expected)).toBe(expected)
    expect(toUtcInstant(Date.parse(expected))).toBe(expected)
  })

  it('throws RangeError for unparseable input', () => {
    expect(() => toUtcInstant('not-a-date')).toThrow(RangeError)
    expect(() => toUtcInstant(new Date(Number.NaN))).toThrow(RangeError)
  })
})

describe('addCalendarDays', () => {
  it('crosses month ends and year ends by calendar components', () => {
    expect(addCalendarDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addCalendarDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addCalendarDays('2026-03-10', 0)).toBe('2026-03-10')
  })

  it('respects leap years', () => {
    expect(addCalendarDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addCalendarDays('2024-02-29', 1)).toBe('2024-03-01')
    expect(addCalendarDays('2025-02-28', 1)).toBe('2025-03-01')
    expect(addCalendarDays('2024-02-29', -1)).toBe('2024-02-28')
  })

  it('adds calendar days across a daylight saving transition', () => {
    expect(addCalendarDays('2026-03-07', 3)).toBe('2026-03-10')
    expect(addCalendarDays('2026-03-07', 7)).toBe('2026-03-14')
  })

  it('supports large positive and negative spans', () => {
    expect(addCalendarDays('2026-01-10', 180)).toBe('2026-07-09')
    expect(addCalendarDays('2027-02-11', 180)).toBe('2027-08-10')
  })

  it('rejects invalid dates, non-integer days and out-of-range years', () => {
    expect(() => addCalendarDays('2026-02-30', 1)).toThrow(RangeError)
    expect(() => addCalendarDays('2026-01-10', 1.5)).toThrow(RangeError)
    expect(() => addCalendarDays('2026-01-10', Number.NaN)).toThrow(RangeError)
    expect(() => addCalendarDays('9999-12-31', 1)).toThrow(RangeError)
    expect(() => addCalendarDays('0000-01-01', -1)).toThrow(RangeError)
  })
})

describe('isReviewRating', () => {
  it('accepts the three ratings and rejects others', () => {
    expect(isReviewRating('not_mastered')).toBe(true)
    expect(isReviewRating('partially_mastered')).toBe(true)
    expect(isReviewRating('mastered')).toBe(true)
    expect(isReviewRating('easy')).toBe(false)
    expect(isReviewRating(null)).toBe(false)
  })
})

describe('nextReviewSchedule', () => {
  it('resets to 1 day for not_mastered regardless of the previous interval', () => {
    expect(
      nextReviewSchedule({
        rating: 'not_mastered',
        reviewedOn: '2026-08-15',
        previousIntervalDays: 112,
      }),
    ).toEqual({ intervalDays: 1, dueOn: '2026-08-16' })
  })

  it('sets 3 days for partially_mastered regardless of the previous interval', () => {
    expect(
      nextReviewSchedule({
        rating: 'partially_mastered',
        reviewedOn: '2026-03-07',
        previousIntervalDays: 112,
      }),
    ).toEqual({ intervalDays: 3, dueOn: '2026-03-10' })
  })

  it('uses 7 days for the first mastered rating', () => {
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2026-01-10',
        previousIntervalDays: 1,
      }),
    ).toEqual({ intervalDays: 7, dueOn: '2026-01-17' })
  })

  it('doubles the previous interval on mastered ratings', () => {
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2026-01-17',
        previousIntervalDays: 7,
      }),
    ).toEqual({ intervalDays: 14, dueOn: '2026-01-31' })
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2026-01-31',
        previousIntervalDays: 14,
      }),
    ).toEqual({ intervalDays: 28, dueOn: '2026-02-28' })
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2026-02-28',
        previousIntervalDays: 28,
      }),
    ).toEqual({ intervalDays: 56, dueOn: '2026-04-25' })
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2026-04-25',
        previousIntervalDays: 56,
      }),
    ).toEqual({ intervalDays: 112, dueOn: '2026-08-15' })
  })

  it('caps the mastered interval at 180 days', () => {
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2026-08-15',
        previousIntervalDays: 112,
      }),
    ).toEqual({ intervalDays: 180, dueOn: '2027-02-11' })
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2027-02-11',
        previousIntervalDays: 180,
      }),
    ).toEqual({ intervalDays: 180, dueOn: '2027-08-10' })
  })

  it('keeps the mastered minimum at 7 days for a small previous interval', () => {
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2026-01-10',
        previousIntervalDays: 2,
      }),
    ).toEqual({ intervalDays: 7, dueOn: '2026-01-17' })
  })

  it('defaults the previous interval to 1 day when omitted', () => {
    expect(
      nextReviewSchedule({ rating: 'mastered', reviewedOn: '2026-01-10' }),
    ).toEqual({ intervalDays: 7, dueOn: '2026-01-17' })
  })

  it('adds due dates by calendar days across month ends and leap years', () => {
    expect(
      nextReviewSchedule({
        rating: 'partially_mastered',
        reviewedOn: '2024-02-28',
        previousIntervalDays: 1,
      }),
    ).toEqual({ intervalDays: 3, dueOn: '2024-03-02' })
    expect(
      nextReviewSchedule({
        rating: 'mastered',
        reviewedOn: '2026-12-31',
        previousIntervalDays: 7,
      }),
    ).toEqual({ intervalDays: 14, dueOn: '2027-01-14' })
  })

  it('accepts the documented positional argument orders', () => {
    const expected = { intervalDays: 14, dueOn: '2026-01-24' }

    expect(nextReviewSchedule('mastered', '2026-01-10', 7)).toEqual(expected)
    expect(nextReviewSchedule('mastered', 7, '2026-01-10')).toEqual(expected)
    expect(nextReviewSchedule('2026-01-10', 'mastered', 7)).toEqual(expected)
    expect(nextReviewSchedule('2026-01-10', 'mastered')).toEqual({
      intervalDays: 7,
      dueOn: '2026-01-17',
    })
  })

  it.each([
    ['unknown rating', { rating: 'easy', reviewedOn: '2026-01-10', previousIntervalDays: 1 }],
    ['invalid date', { rating: 'mastered', reviewedOn: '2026-02-30', previousIntervalDays: 1 }],
    ['zero interval', { rating: 'mastered', reviewedOn: '2026-01-10', previousIntervalDays: 0 }],
    ['negative interval', { rating: 'mastered', reviewedOn: '2026-01-10', previousIntervalDays: -1 }],
    ['fractional interval', { rating: 'mastered', reviewedOn: '2026-01-10', previousIntervalDays: 1.5 }],
    ['non-finite interval', { rating: 'mastered', reviewedOn: '2026-01-10', previousIntervalDays: Number.POSITIVE_INFINITY }],
  ])('rejects an %s', (_label, input) => {
    expect(() => nextReviewSchedule(input as never)).toThrow(RangeError)
  })
})
