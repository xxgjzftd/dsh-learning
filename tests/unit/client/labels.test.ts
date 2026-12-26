import { describe, expect, it } from 'vitest'
import {
  REVIEW_RATINGS,
  UNDERSTANDING_STATES,
} from '../../../src/shared'
import type { LearningProblem } from '../../../src/client/contracts'
import {
  MUTATION_LABELS,
  ORIGIN_LABELS,
  RATING_HINTS,
  RATING_ORDER,
  UNDERSTANDING_ORDER,
  importErrorGuidance,
} from '../../../src/client/views/labels'

function problem(overrides: Partial<LearningProblem>): LearningProblem {
  return { message: '导入失败。', retryable: true, ...overrides }
}

describe('importErrorGuidance', () => {
  it('reports an unknown outcome before the network error guidance', () => {
    const guidance = importErrorGuidance(problem({ code: 'NETWORK', unknownOutcome: true }))

    expect(guidance).toContain('导入结果未知')
    expect(guidance).toContain('查询确认')
    expect(guidance).toContain('同一请求标识')
    expect(guidance).not.toContain('保持不变')
  })

  it('reports an unknown outcome before the storage failure guidance', () => {
    const guidance = importErrorGuidance(
      problem({ code: 'STORAGE_UNAVAILABLE', unknownOutcome: true }),
    )

    expect(guidance).toContain('导入结果未知')
    expect(guidance).not.toContain('保持不变')
  })

  it('states that data is unchanged for a confirmed pre-write storage failure', () => {
    const guidance = importErrorGuidance(
      problem({ code: 'STORAGE_FAILED', unknownOutcome: false }),
    )

    expect(guidance).toContain('当前学习数据保持不变')
    expect(guidance).not.toContain('导入结果未知')
  })
})

describe('learning label constants', () => {
  it('reuses the shared state and rating order', () => {
    expect(UNDERSTANDING_ORDER).toEqual(UNDERSTANDING_STATES)
    expect(RATING_ORDER).toEqual(REVIEW_RATINGS)
  })

  it('keeps rating hint copy stable', () => {
    expect(RATING_HINTS).toEqual({
      not_mastered: '1 天后再次到期',
      partially_mastered: '3 天后再次到期',
      mastered: '至少 7 天后再次到期，间隔逐次加倍，最长 180 天',
    })
  })

  it('labels direct follow-ups and tree deletion', () => {
    expect(ORIGIN_LABELS.direct).toBe('直接追问')
    expect(MUTATION_LABELS['delete-tree']).toBe('删除学习脉络')
  })
})
