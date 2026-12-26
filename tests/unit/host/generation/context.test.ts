import { describe, expect, it } from 'vitest'
import {
  LearningDomainError,
  canonicalJsonStringify,
  type GenerateRequest,
  type LearningData,
} from '../../../../src/shared'
import { resolveGenerationContext } from '../../../../src/host/generation'
import { createRichData } from '../../support/fixtures'

function request<T extends GenerateRequest['task']>(
  task: T,
  input: Extract<GenerateRequest, { task: T }>['input'],
): GenerateRequest {
  return { expectedRevision: 1, task, input } as GenerateRequest
}

function errorOf(run: () => unknown): unknown {
  try {
    run()
  } catch (error) {
    return error
  }
  throw new Error('预期抛出错误。')
}

function expectCode(run: () => unknown, code: string): LearningDomainError {
  const error = errorOf(run)
  expect(error).toBeInstanceOf(LearningDomainError)
  expect((error as LearningDomainError).code).toBe(code)
  return error as LearningDomainError
}

function dataWithSecondAnswer(): LearningData {
  const data = createRichData()
  const node = data.nodes[0]!
  node.answers.push({
    id: 'answer-6',
    kind: 'reexplanation',
    markdown: '重新解释：TCP 通过重传保证可靠传输。',
    concepts: ['重传'],
    suggestedQuestions: [],
    diagrams: [],
    createdAt: '2026-01-06T00:00:00.000Z',
  })
  node.activeAnswerVersionId = 'answer-6'
  return data
}

function dataWithReexplainedNode2(): LearningData {
  const data = createRichData()
  const node = data.nodes[1]!
  node.answers.push({
    id: 'answer-7',
    kind: 'reexplanation',
    markdown: '重新解释：序列号按 2^32 取模回绕。',
    concepts: ['序列号'],
    suggestedQuestions: [],
    diagrams: [],
    createdAt: '2026-01-07T00:00:00.000Z',
  })
  node.activeAnswerVersionId = 'answer-7'
  return data
}

function dataWithDirectAnchor(): LearningData {
  const data = createRichData()
  data.nodes[1]!.anchor = {
    answerVersionId: 'answer-1',
    origin: 'direct',
    quote: '',
  }
  return data
}

describe('resolveGenerationContext answer-initial', () => {
  it('includes only the root question and trims it', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('answer-initial', { question: '  新问题？  ' }),
    )

    expect(context.task).toBe('answer-initial')
    expect(context.promptContext).toBe('### 当前问题\n新问题？')
    expect(context.diagram).toBeUndefined()
  })
})

describe('resolveGenerationContext answer-followup', () => {
  it('includes the root-to-parent question chain, parent answer, anchor and question', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('answer-followup', {
        parentNodeId: 'node-2',
        anchor: { answerVersionId: 'answer-2', origin: 'selection', quote: '32 位字段' },
        question: '  为什么是 32 位？  ',
      }),
    )

    expect(context.task).toBe('answer-followup')
    expect(context.promptContext).toContain(
      '### 问题链（根问题至父节点）\n1. TCP 如何保证可靠传输？\n2. 序列号如何回绕？',
    )
    expect(context.promptContext).toContain(
      '### 锚点所在父回答版本\n序列号是 32 位字段，按 2^32 取模回绕。',
    )
    expect(context.promptContext).toContain('### 锚点\n32 位字段')
    expect(context.promptContext).toContain('### 当前追问\n为什么是 32 位？')
    expect(context.promptContext).not.toContain('确认应答有什么用？')
    expect(context.promptContext).not.toContain('B+ 树')
    expect(context.promptContext).not.toContain('为什么序号是 32 位？')
  })

  it('accepts a concept anchor naming a parent answer concept', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('answer-followup', {
        parentNodeId: 'node-1',
        anchor: { answerVersionId: 'answer-1', origin: 'concept', quote: '确认应答' },
        question: '确认应答有什么用？',
      }),
    )

    expect(context.promptContext).toContain(
      '### 问题链（根问题至父节点）\n1. TCP 如何保证可靠传输？',
    )
    expect(context.promptContext).toContain('### 锚点\n确认应答')
  })

  it('rejects a missing parent, stale anchor answer version and mismatched quote', () => {
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('answer-followup', {
            parentNodeId: 'node-missing',
            anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '序列号' },
            question: '问题？',
          }),
        ),
      'NOT_FOUND',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          dataWithSecondAnswer(),
          request('answer-followup', {
            parentNodeId: 'node-1',
            anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '序列号' },
            question: '问题？',
          }),
        ),
      'PRECONDITION_FAILED',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('answer-followup', {
            parentNodeId: 'node-1',
            anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '不存在的文字' },
            question: '问题？',
          }),
        ),
      'PRECONDITION_FAILED',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('answer-followup', {
            parentNodeId: 'node-1',
            anchor: { answerVersionId: 'answer-1', origin: 'concept', quote: '可靠传输' },
            question: '问题？',
          }),
        ),
      'PRECONDITION_FAILED',
    )
  })

  it('rejects an empty anchor quote as BAD_REQUEST', () => {
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('answer-followup', {
            parentNodeId: 'node-1',
            anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '   ' },
            question: '问题？',
          }),
        ),
      'BAD_REQUEST',
    )
  })

  it('rejects a parent answer version that is no longer active', () => {
    expectCode(
      () =>
        resolveGenerationContext(
          dataWithSecondAnswer(),
          request('answer-followup', {
            parentNodeId: 'node-1',
            anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '序列号' },
            question: '问题？',
          }),
        ),
      'PRECONDITION_FAILED',
    )
  })

  it('renders a direct follow-up without anchor sections or an empty quote', () => {
    const context = resolveGenerationContext(
      dataWithDirectAnchor(),
      request('answer-followup', {
        parentNodeId: 'node-1',
        anchor: { answerVersionId: 'answer-1', origin: 'direct', quote: '' },
        question: '直接追问？',
      }),
    )

    expect(context.promptContext).toBe(
      [
        '### 问题链（根问题至父节点）\n1. TCP 如何保证可靠传输？',
        '### 父回答版本\nTCP 通过序列号与确认应答保证可靠传输。三次握手建立连接。',
        '### 当前追问\n直接追问？',
      ].join('\n\n'),
    )
    expect(context.promptContext).not.toContain('锚点')
    expect(context.promptContext).not.toContain('锚点引文不能为空')
  })

  it('still rejects a direct follow-up whose source answer version is no longer active', () => {
    const error = expectCode(
      () =>
        resolveGenerationContext(
          dataWithSecondAnswer(),
          request('answer-followup', {
            parentNodeId: 'node-1',
            anchor: { answerVersionId: 'answer-1', origin: 'direct', quote: '' },
            question: '直接追问？',
          }),
        ),
      'PRECONDITION_FAILED',
    )

    expect(error.message).toBe('锚点必须引用父节点当前的活动回答，请刷新后重试。')
  })

  it('rejects a cyclic question chain with the 学习脉络 error message', () => {
    const data = createRichData()
    data.nodes[0]!.parentId = 'node-2'

    const error = expectCode(
      () =>
        resolveGenerationContext(
          data,
          request('answer-followup', {
            parentNodeId: 'node-2',
            anchor: { answerVersionId: 'answer-2', origin: 'selection', quote: '32 位字段' },
            question: '问题？',
          }),
        ),
      'PRECONDITION_FAILED',
    )

    expect(error.message).toBe('学习脉络的问题链无效，请刷新后重试。')
  })
})

describe('resolveGenerationContext answer-reexplain', () => {
  it('includes the current question, node source and active answer only', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('answer-reexplain', { nodeId: 'node-2', baseAnswerVersionId: 'answer-2' }),
    )

    expect(context.promptContext).toContain('### 当前问题\n序列号如何回绕？')
    expect(context.promptContext).toContain(
      '### 节点来源\n- 父节点问题：TCP 如何保证可靠传输？\n- 锚点：序列号',
    )
    expect(context.promptContext).toContain(
      '### 活动回答\n序列号是 32 位字段，按 2^32 取模回绕。',
    )
    expect(context.promptContext).not.toContain('TCP 通过序列号与确认应答保证可靠传输')
    expect(context.promptContext).not.toContain('为什么序号是 32 位？')
  })

  it('marks a root node as having no source', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('answer-reexplain', { nodeId: 'node-1', baseAnswerVersionId: 'answer-1' }),
    )

    expect(context.promptContext).toContain('### 节点来源\n（根节点，无来源）')
    expect(context.promptContext).not.toContain('### 锚点')
  })

  it('rejects a missing node, missing answer and stale answer', () => {
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('answer-reexplain', { nodeId: 'node-missing', baseAnswerVersionId: 'answer-1' }),
        ),
      'NOT_FOUND',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('answer-reexplain', { nodeId: 'node-1', baseAnswerVersionId: 'answer-missing' }),
        ),
      'NOT_FOUND',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          dataWithSecondAnswer(),
          request('answer-reexplain', { nodeId: 'node-1', baseAnswerVersionId: 'answer-1' }),
        ),
      'PRECONDITION_FAILED',
    )
  })
})

describe('resolveGenerationContext diagram', () => {
  it('includes the question, target answer and selected focus', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('diagram', {
        nodeId: 'node-3',
        answerVersionId: 'answer-3',
        focus: { quote: '确认应答' },
      }),
    )

    expect(context.task).toBe('diagram')
    expect(context.promptContext).toContain('### 当前问题\n确认应答有什么用？')
    expect(context.promptContext).toContain(
      '### 目标回答\n确认应答表明接收方已收到数据，确认号是 32 位。',
    )
    expect(context.promptContext).toContain('### 图示焦点（所选句）\n确认应答')
    expect(context.diagram).toEqual({
      question: '确认应答有什么用？',
      answerMarkdown: '确认应答表明接收方已收到数据，确认号是 32 位。',
      focusQuote: '确认应答',
    })
  })

  it('omits the focus section when no focus is selected', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('diagram', { nodeId: 'node-3', answerVersionId: 'answer-3' }),
    )

    expect(context.promptContext).not.toContain('图示焦点')
    expect(context.diagram).toEqual({
      question: '确认应答有什么用？',
      answerMarkdown: '确认应答表明接收方已收到数据，确认号是 32 位。',
    })
    expect('focusQuote' in (context.diagram ?? {})).toBe(false)
  })

  it('rejects a focus quote absent from the answer and a stale answer version', () => {
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('diagram', {
            nodeId: 'node-3',
            answerVersionId: 'answer-3',
            focus: { quote: '不存在的焦点' },
          }),
        ),
      'PRECONDITION_FAILED',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          dataWithSecondAnswer(),
          request('diagram', { nodeId: 'node-1', answerVersionId: 'answer-1' }),
        ),
      'PRECONDITION_FAILED',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('diagram', { nodeId: 'node-missing', answerVersionId: 'answer-1' }),
        ),
      'NOT_FOUND',
    )
  })
})

describe('resolveGenerationContext retell-evaluate', () => {
  it('includes the question, node source, target answer and user explanation', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('retell-evaluate', {
        nodeId: 'node-4',
        answerVersionId: 'answer-4',
        explanation: '我的讲解。',
      }),
    )

    expect(context.promptContext).toContain('### 当前问题\n为什么序号是 32 位？')
    expect(context.promptContext).toContain(
      '### 节点来源\n- 父节点问题：序列号如何回绕？\n- 锚点：32 位字段',
    )
    expect(context.promptContext).toContain(
      '### 目标回答\n32 位字段提供约 4 GB 的序号空间。',
    )
    expect(context.promptContext).toContain('### 用户讲解\n我的讲解。')
    expect(context.promptContext).not.toContain('TCP 通过序列号与确认应答保证可靠传输')
    expect(context.promptContext).not.toContain('确认应答有什么用？')
  })

  it('rejects a missing target answer version', () => {
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('retell-evaluate', {
            nodeId: 'node-4',
            answerVersionId: 'answer-missing',
            explanation: '讲解。',
          }),
        ),
      'NOT_FOUND',
    )
  })
})

describe('resolveGenerationContext summary-draft', () => {
  it('includes parent question, anchor, current question and current answer', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('summary-draft', { nodeId: 'node-2', baseAnswerVersionId: 'answer-2' }),
    )

    expect(context.promptContext).toBe(
      [
        '### 父节点问题\nTCP 如何保证可靠传输？',
        '### 锚点\n序列号',
        '### 当前问题\n序列号如何回绕？',
        '### 活动回答\n序列号是 32 位字段，按 2^32 取模回绕。',
      ].join('\n\n'),
    )
  })

  it('rejects a root node, an un-understood node and a stale base answer', () => {
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('summary-draft', { nodeId: 'node-1', baseAnswerVersionId: 'answer-1' }),
        ),
      'PRECONDITION_FAILED',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('summary-draft', { nodeId: 'node-4', baseAnswerVersionId: 'answer-4' }),
        ),
      'PRECONDITION_FAILED',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          dataWithReexplainedNode2(),
          request('summary-draft', { nodeId: 'node-2', baseAnswerVersionId: 'answer-2' }),
        ),
      'PRECONDITION_FAILED',
    )
  })

  it('omits the anchor section for a direct node', () => {
    const context = resolveGenerationContext(
      dataWithDirectAnchor(),
      request('summary-draft', { nodeId: 'node-2', baseAnswerVersionId: 'answer-2' }),
    )

    expect(context.promptContext).toBe(
      [
        '### 父节点问题\nTCP 如何保证可靠传输？',
        '### 当前问题\n序列号如何回绕？',
        '### 活动回答\n序列号是 32 位字段，按 2^32 取模回绕。',
      ].join('\n\n'),
    )
    expect(context.promptContext).not.toContain('锚点')
  })
})

describe('resolveGenerationContext review-draft', () => {
  it('includes question, node source and target answer', () => {
    const context = resolveGenerationContext(
      createRichData(),
      request('review-draft', { nodeId: 'node-3', sourceAnswerVersionId: 'answer-3' }),
    )

    expect(context.promptContext).toContain('### 当前问题\n确认应答有什么用？')
    expect(context.promptContext).toContain(
      '### 节点来源\n- 父节点问题：TCP 如何保证可靠传输？\n- 锚点：确认应答',
    )
    expect(context.promptContext).toContain(
      '### 目标回答\n确认应答表明接收方已收到数据，确认号是 32 位。',
    )
    expect(context.promptContext).not.toContain('为什么序号是 32 位？')
    expect(context.promptContext).not.toContain('B+ 树')
  })

  it('rejects a missing node and a stale source answer version', () => {
    expectCode(
      () =>
        resolveGenerationContext(
          createRichData(),
          request('review-draft', { nodeId: 'node-missing', sourceAnswerVersionId: 'answer-1' }),
        ),
      'NOT_FOUND',
    )
    expectCode(
      () =>
        resolveGenerationContext(
          dataWithSecondAnswer(),
          request('review-draft', { nodeId: 'node-1', sourceAnswerVersionId: 'answer-1' }),
        ),
      'PRECONDITION_FAILED',
    )
  })
})

describe('resolveGenerationContext purity', () => {
  it('does not modify the input data', () => {
    const data = createRichData()
    const before = canonicalJsonStringify(data)

    resolveGenerationContext(
      data,
      request('retell-evaluate', {
        nodeId: 'node-4',
        answerVersionId: 'answer-4',
        explanation: '讲解。',
      }),
    )
    resolveGenerationContext(
      data,
      request('diagram', { nodeId: 'node-3', answerVersionId: 'answer-3' }),
    )

    expect(canonicalJsonStringify(data)).toBe(before)
  })
})

describe('resolveGenerationContext direct node sources', () => {
  it('uses direct source wording for reexplain, retell and review draft', () => {
    const data = dataWithDirectAnchor()
    const contexts = [
      resolveGenerationContext(
        data,
        request('answer-reexplain', { nodeId: 'node-2', baseAnswerVersionId: 'answer-2' }),
      ),
      resolveGenerationContext(
        data,
        request('retell-evaluate', {
          nodeId: 'node-2',
          answerVersionId: 'answer-2',
          explanation: '讲解。',
        }),
      ),
      resolveGenerationContext(
        data,
        request('review-draft', { nodeId: 'node-2', sourceAnswerVersionId: 'answer-2' }),
      ),
    ]

    for (const context of contexts) {
      expect(context.promptContext).toContain(
        '### 节点来源\n- 父节点问题：TCP 如何保证可靠传输？\n- 来源：直接追问自父节点的回答',
      )
      expect(context.promptContext).not.toContain('- 锚点：')
    }
  })
})
