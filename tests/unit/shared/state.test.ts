import { describe, expect, it } from 'vitest'
import {
  canonicalJsonStringify,
  createEmptyLearningData,
  createEmptyLearningState,
} from '../../../src/shared'

describe('createEmptyLearningData', () => {
  it('returns fresh empty collections on every call', () => {
    const first = createEmptyLearningData()
    const second = createEmptyLearningData()

    expect(first).toEqual({
      topics: [],
      trees: [],
      nodes: [],
      reviewQuestions: [],
      reviewRecords: [],
      blindTests: [],
    })
    expect(first).not.toBe(second)
    expect(first.topics).not.toBe(second.topics)
    first.topics.push({ id: 'topic-1', name: '主题', createdAt: '2026-01-01T00:00:00.000Z' })
    expect(second.topics).toEqual([])
  })
})

describe('createEmptyLearningState', () => {
  it('starts at revision 0 with empty data and no receipts', () => {
    const state = createEmptyLearningState()

    expect(state).toEqual({
      revision: 0,
      data: createEmptyLearningData(),
      recentRequests: [],
    })
  })

  it('returns independent state on every call', () => {
    const first = createEmptyLearningState()
    const second = createEmptyLearningState()

    expect(first).not.toBe(second)
    expect(first.data).not.toBe(second.data)
    expect(first.recentRequests).not.toBe(second.recentRequests)
    first.recentRequests.push({
      requestId: 'req-1',
      requestHash: 'hash',
      result: {},
      revision: 0,
    })
    expect(second.recentRequests).toEqual([])
  })
})

describe('canonicalJsonStringify', () => {
  it('sorts object keys recursively while preserving array order', () => {
    expect(
      canonicalJsonStringify({
        b: 1,
        a: { d: 2, c: 3 },
        list: [{ z: 1, a: 2 }, 'b', 'a'],
      }),
    ).toBe('{"a":{"c":3,"d":2},"b":1,"list":[{"a":2,"z":1},"b","a"]}')
  })

  it('produces the same text regardless of key insertion order', () => {
    const first = { name: '主题', id: 'topic-1', nested: { y: 1, x: 2 } }
    const second = { nested: { x: 2, y: 1 }, id: 'topic-1', name: '主题' }

    expect(canonicalJsonStringify(first)).toBe(canonicalJsonStringify(second))
  })

  it('omits undefined and function properties in objects', () => {
    expect(
      canonicalJsonStringify({
        keep: 1,
        dropped: undefined,
        callback: () => 1,
        nested: { keep: true, dropped: undefined },
      }),
    ).toBe('{"keep":1,"nested":{"keep":true}}')
  })

  it('writes undefined array items as null', () => {
    expect(canonicalJsonStringify([1, undefined, null, 'x'])).toBe('[1,null,null,"x"]')
  })

  it('serializes non-finite numbers as null and negative zero as zero', () => {
    expect(
      canonicalJsonStringify({
        notANumber: Number.NaN,
        infinite: Number.POSITIVE_INFINITY,
        negativeZero: -0,
      }),
    ).toBe('{"infinite":null,"negativeZero":0,"notANumber":null}')
  })

  it('escapes strings like JSON', () => {
    expect(canonicalJsonStringify({ quote: 'a"b', line: 'a\nb' })).toBe(
      '{"line":"a\\nb","quote":"a\\"b"}',
    )
  })

  it('returns null for unsupported top-level values', () => {
    expect(canonicalJsonStringify(undefined)).toBe('null')
    expect(canonicalJsonStringify(() => 1)).toBe('null')
    expect(canonicalJsonStringify(null)).toBe('null')
  })

  it('keeps primitives as JSON text', () => {
    expect(canonicalJsonStringify('text')).toBe('"text"')
    expect(canonicalJsonStringify(42)).toBe('42')
    expect(canonicalJsonStringify(true)).toBe('true')
  })
})
