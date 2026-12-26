import { describe, expect, it } from 'vitest'
import {
  buildAnswerPrompt,
  buildDirectPrompt,
  buildDirectRepairPrompt,
} from '../../../../src/host/generation'

describe('buildAnswerPrompt', () => {
  it('covers anchored and direct follow-ups without assuming an anchor', () => {
    const prompt = buildAnswerPrompt(
      'answer-followup',
      '### 当前追问\n直接追问？',
    )

    expect(prompt).toContain('本次任务：追问回答。')
    expect(prompt).toContain('若提供锚点')
    expect(prompt).toContain('若为直接追问')
    expect(prompt).toContain('父回答内容')
    expect(prompt).not.toContain('带锚点的追问回答')
  })

  it('keeps the initial and reexplain task notes unchanged', () => {
    expect(buildAnswerPrompt('answer-initial', 'context')).toContain(
      '本次任务：首次回答。',
    )
    expect(buildAnswerPrompt('answer-reexplain', 'context')).toContain(
      '本次任务：重新解释。',
    )
  })
})

describe('buildDirectPrompt', () => {
  it('qualifies anchors in the summary contract as optional', () => {
    const prompt = buildDirectPrompt('summary-draft', 'context')

    expect(prompt).toContain(
      '摘要说明当前节点的回答如何回应父节点问题与锚点（若提供锚点）',
    )
    expect(prompt).toContain(
      '只依据父节点问题、锚点（若提供锚点）、当前问题与活动回答',
    )
  })

  it('uses the optional-anchor summary contract in repair prompts too', () => {
    const prompt = buildDirectRepairPrompt('summary-draft', 'context', '{}', [])

    expect(prompt).toContain('锚点（若提供锚点）')
  })

  it('keeps other direct task contracts unchanged', () => {
    expect(buildDirectPrompt('diagram', 'context')).toContain('五类图示')
    expect(buildDirectPrompt('retell-evaluate', 'context')).toContain(
      '判断用户讲解是否正确、完整',
    )
    expect(buildDirectPrompt('review-draft', 'context')).toContain(
      '生成一个复习问题草稿',
    )
  })
})
