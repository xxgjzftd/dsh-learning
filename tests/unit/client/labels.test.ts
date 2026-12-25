import { describe, expect, it } from 'vitest'
import type { LearningProblem } from '../../../src/client/contracts'
import { importErrorGuidance } from '../../../src/client/views/labels'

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
