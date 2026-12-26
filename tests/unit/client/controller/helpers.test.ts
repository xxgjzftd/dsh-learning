import { describe, expect, it } from 'vitest'
import { LearningApiError } from '../../../../src/client/api'
import {
  createInitialLearningState,
  type LearningClientState,
} from '../../../../src/client/contracts'
import {
  cloneAnchor,
  defaultRequestId,
  findNodeInState,
  findTreeInState,
  localDayKey,
  sameAnchor,
  toProblem,
  triggerBrowserDownload,
} from '../../../../src/client/controller/helpers'
import { createRichData, SHANGHAI, TODAY } from '../../support/fixtures'

function loadedState(): LearningClientState {
  return {
    ...createInitialLearningState(),
    snapshot: {
      revision: 1,
      today: TODAY,
      timeZone: SHANGHAI,
      data: createRichData(),
    },
  }
}

describe('controller helpers', () => {
  it('generates UUID v4 request ids', () => {
    const first = defaultRequestId()
    const second = defaultRequestId()
    expect(first).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
    expect(second).not.toBe(first)
  })

  it('derives the local day key and falls back to UTC for an invalid zone', () => {
    const instant = new Date('2026-01-10T16:30:00.000Z')
    expect(localDayKey(instant, SHANGHAI)).toBe('2026-01-11')
    expect(localDayKey(instant, 'UTC')).toBe('2026-01-10')
    expect(localDayKey(instant, 'Not/AZone')).toBe('2026-01-10')
  })

  it('copies only defined anchor context and compares all anchor fields', () => {
    const anchor = {
      answerVersionId: 'answer-1',
      origin: 'selection' as const,
      quote: '序列号',
      contextBefore: '通过',
    }
    const copy = cloneAnchor(anchor)
    expect(copy).toEqual(anchor)
    expect(copy).not.toBe(anchor)
    expect('contextAfter' in copy).toBe(false)
    expect(sameAnchor(anchor, { ...anchor })).toBe(true)
    expect(sameAnchor(anchor, { ...anchor, contextAfter: '与确认应答' })).toBe(false)
    expect(sameAnchor(anchor, { ...anchor, contextBefore: '不同' })).toBe(false)
    expect(sameAnchor(anchor, { ...anchor, quote: '确认应答' })).toBe(false)
    expect(
      sameAnchor(anchor, {
        ...anchor,
        answerVersionId: 'answer-2',
        origin: 'concept',
      }),
    ).toBe(false)
  })

  it('reads nodes and trees from the current snapshot only', () => {
    expect(findNodeInState(loadedState(), 'node-1')?.question).toContain('TCP')
    expect(findNodeInState(loadedState(), 'missing')).toBeNull()
    expect(findNodeInState(loadedState(), null)).toBeNull()
    expect(findNodeInState(loadedState(), undefined)).toBeNull()
    expect(findTreeInState(loadedState(), 'tree-1')?.rootNodeId).toBe('node-1')
    expect(findTreeInState(loadedState(), 'missing')).toBeNull()
    expect(findTreeInState(loadedState(), null)).toBeNull()
  })

  it('maps API failures to readable problems and tracks unknown write outcomes', () => {
    expect(
      toProblem(new LearningApiError('network', '网络失败。', { retryable: true }), 'read'),
    ).toEqual({ message: '网络失败。', code: 'NETWORK', retryable: true })
    expect(
      toProblem(new LearningApiError('network', '写请求失败。', { retryable: true }), 'write'),
    ).toEqual({
      message: '写请求失败。',
      code: 'NETWORK',
      retryable: true,
      unknownOutcome: true,
    })
    expect(
      toProblem(new LearningApiError('protocol', '响应损坏。'), 'import'),
    ).toEqual({
      message: '响应损坏。',
      code: 'INVALID_RESPONSE',
      retryable: true,
      unknownOutcome: true,
    })
    expect(
      toProblem(
        new LearningApiError('api', '版本冲突。', {
          code: 'REVISION_CONFLICT',
          retryable: false,
          details: { currentRevision: 7 },
        }),
        'write',
      ),
    ).toEqual({
      message: '版本冲突。',
      code: 'REVISION_CONFLICT',
      retryable: false,
      currentRevision: 7,
    })
    expect(
      toProblem(
        new LearningApiError('api', '服务不可用。', {
          code: 'STORAGE_UNAVAILABLE',
          retryable: true,
          details: { outcome: 'unknown' },
        }),
        'import',
      ),
    ).toMatchObject({ code: 'STORAGE_UNAVAILABLE', retryable: true, unknownOutcome: true })
    expect(toProblem(new Error('boom'), 'generate')).toEqual({
      message: '操作失败，请重试。',
      code: 'INTERNAL',
      retryable: true,
    })
  })

  it('does not require DOM APIs for browser download in a non-browser environment', () => {
    expect(() => triggerBrowserDownload(new Blob(['zip']), 'learning.zip')).not.toThrow()
  })
})
