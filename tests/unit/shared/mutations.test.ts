import { describe, expect, it } from 'vitest'
import {
  DATA_BUDGET_BYTES,
  applyMutation,
  canonicalJsonStringify,
  createEmptyLearningData,
  validateLearningData,
  type DiagramSpec,
  type LearningData,
  type Mutation,
  type MutationContext,
  type RetellEvaluation,
} from '../../../src/shared'
import {
  FLOW_SPEC,
  NOW,
  TODAY,
  createIds,
  createRichData,
  deepFreeze,
  expectDomainError,
  makeContext,
  makeDraft,
} from '../support/fixtures'

function apply(
  data: LearningData,
  mutation: Mutation,
  ids: string[] = ['generated-id'],
  overrides: Partial<MutationContext> = {},
) {
  return applyMutation(data, mutation, makeContext({ ids: createIds(...ids), ...overrides }))
}

function retellEvaluation(overrides: Partial<RetellEvaluation> = {}): RetellEvaluation {
  return {
    verdict: 'correct',
    basis: '讲解覆盖了关键点。',
    issues: [],
    insufficientEvidence: false,
    ...overrides,
  }
}

describe('applyMutation create-root', () => {
  it('creates a tree, root node and initial answer version', () => {
    const data = createEmptyLearningData()
    const draft = makeDraft({
      markdown: 'TCP 通过序列号与确认应答保证可靠传输。',
      concepts: [' 序列号 ', '确认应答 '],
      suggestedQuestions: [' 序列号如何回绕？ '],
    })

    const outcome = apply(
      data,
      { type: 'create-root', question: '  TCP 如何保证可靠传输？  ', answer: draft },
      ['tree-new', 'node-new', 'answer-new'],
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-new',
      nodeId: 'node-new',
      answerVersionId: 'answer-new',
    })
    expect(outcome.data.trees).toEqual([
      { id: 'tree-new', topicId: null, rootNodeId: 'node-new', createdAt: NOW },
    ])
    expect(outcome.data.nodes).toEqual([
      {
        id: 'node-new',
        treeId: 'tree-new',
        parentId: null,
        anchor: null,
        question: 'TCP 如何保证可靠传输？',
        understanding: 'answered',
        answers: [
          {
            id: 'answer-new',
            kind: 'initial',
            markdown: draft.markdown,
            concepts: ['序列号', '确认应答'],
            suggestedQuestions: ['序列号如何回绕？'],
            diagrams: [],
            createdAt: NOW,
          },
        ],
        activeAnswerVersionId: 'answer-new',
        supplements: [],
        retell: null,
        createdAt: NOW,
      },
    ])
    expect(outcome.data.reviewQuestions).toEqual([])
    expect(outcome.data.reviewRecords).toEqual([])
    expect(outcome.data.blindTests).toEqual([])
  })

  it('does not modify the empty input data', () => {
    const data = deepFreeze(createEmptyLearningData())
    const before = canonicalJsonStringify(data)

    apply(data, { type: 'create-root', question: '问题？', answer: makeDraft() }, [
      'tree-new',
      'node-new',
      'answer-new',
    ])

    expect(canonicalJsonStringify(data)).toBe(before)
  })

  it('rejects an empty question with BAD_REQUEST', () => {
    const error = expectDomainError(
      () => apply(createEmptyLearningData(), { type: 'create-root', question: '   ', answer: makeDraft() }),
      'BAD_REQUEST',
    )

    expect(error.retryable).toBe(false)
    expect(error.details?.issues?.length).toBeGreaterThan(0)
  })

  it('rejects an answer with an invalid link or a concept absent from the text', () => {
    expectDomainError(
      () =>
        apply(createEmptyLearningData(), {
          type: 'create-root',
          question: '问题？',
          answer: makeDraft({ markdown: '参考 [脚本](javascript:alert(1))。' }),
        }),
      'BAD_REQUEST',
    )
    expectDomainError(
      () =>
        apply(createEmptyLearningData(), {
          type: 'create-root',
          question: '问题？',
          answer: makeDraft({ concepts: ['不在正文'] }),
        }),
      'BAD_REQUEST',
    )
  })

  it('rejects an unknown extra mutation field', () => {
    const mutation = {
      type: 'create-root',
      question: '问题？',
      answer: makeDraft(),
      unexpected: true,
    } as unknown as Mutation

    expectDomainError(() => apply(createEmptyLearningData(), mutation), 'BAD_REQUEST')
  })

  it('rejects data over the 8 MiB budget after reduction with PAYLOAD_TOO_LARGE', () => {
    const error = expectDomainError(
      () =>
        apply(
          createEmptyLearningData(),
          {
            type: 'create-root',
            question: 'a'.repeat(DATA_BUDGET_BYTES + 1),
            answer: makeDraft(),
          },
          ['tree-new', 'node-new', 'answer-new'],
        ),
      'PAYLOAD_TOO_LARGE',
    )

    expect(error.message).toContain(String(DATA_BUDGET_BYTES))
  })
})

describe('applyMutation create-follow-up', () => {
  it('creates a child node with a selection anchor and trims its question', () => {
    const data = createRichData()
    const anchor = {
      answerVersionId: 'answer-1',
      origin: 'selection' as const,
      quote: '序列号',
      contextBefore: '通过',
      contextAfter: '与确认应答',
    }

    const outcome = apply(
      data,
      {
        type: 'create-follow-up',
        parentNodeId: 'node-1',
        anchor,
        question: '  序列号如何回绕？  ',
        answer: makeDraft(),
      },
      ['node-new', 'answer-new'],
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-new',
      answerVersionId: 'answer-new',
    })
    expect(outcome.data.nodes).toHaveLength(6)
    expect(outcome.data.nodes[5]).toMatchObject({
      id: 'node-new',
      treeId: 'tree-1',
      parentId: 'node-1',
      anchor,
      question: '序列号如何回绕？',
      understanding: 'answered',
      activeAnswerVersionId: 'answer-new',
      createdAt: NOW,
    })
    expect(outcome.data.nodes[5]?.answers[0]).toMatchObject({
      id: 'answer-new',
      kind: 'initial',
      createdAt: NOW,
    })
    expect(outcome.data.trees).toHaveLength(2)
    expect(outcome.data.nodes.slice(0, 5)).toEqual(data.nodes)
  })

  it('accepts a concept anchor naming a concept of the active answer', () => {
    const outcome = apply(createRichData(), {
      type: 'create-follow-up',
      parentNodeId: 'node-1',
      anchor: { answerVersionId: 'answer-1', origin: 'concept', quote: '确认应答' },
      question: '确认应答有什么用？',
      answer: makeDraft(),
    }, ['node-new', 'answer-new'])

    expect(outcome.data.nodes[5]?.anchor?.origin).toBe('concept')
  })

  it('rejects a missing parent node', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-follow-up',
          parentNodeId: 'node-missing',
          anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '序列号' },
          question: '问题？',
          answer: makeDraft(),
        }),
      'NOT_FOUND',
    )
  })

  it('rejects an anchor that does not reference the active answer version', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-follow-up',
          parentNodeId: 'node-1',
          anchor: { answerVersionId: 'answer-2', origin: 'selection', quote: '序列号' },
          question: '问题？',
          answer: makeDraft(),
        }),
      'PRECONDITION_FAILED',
    )
  })

  it('rejects a selection quote absent from the active answer', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-follow-up',
          parentNodeId: 'node-1',
          anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '不存在的文字' },
          question: '问题？',
          answer: makeDraft(),
        }),
      'PRECONDITION_FAILED',
    )
  })

  it('rejects a concept anchor that is not one of the active answer concepts', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-follow-up',
          parentNodeId: 'node-1',
          anchor: { answerVersionId: 'answer-1', origin: 'concept', quote: '可靠传输' },
          question: '问题？',
          answer: makeDraft(),
        }),
      'PRECONDITION_FAILED',
    )
  })

  it('rejects an empty anchor quote as BAD_REQUEST', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-follow-up',
          parentNodeId: 'node-1',
          anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '   ' },
          question: '问题？',
          answer: makeDraft(),
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation append-answer', () => {
  it('appends a reexplanation version, makes it active and resets understanding', () => {
    const data = createRichData()
    const originalNode = data.nodes[2]!

    const outcome = apply(
      data,
      {
        type: 'append-answer',
        nodeId: 'node-3',
        baseAnswerVersionId: 'answer-3',
        answer: makeDraft({
          markdown: '重新解释：确认应答是 32 位的确认号。',
          concepts: ['确认应答'],
          suggestedQuestions: [],
        }),
      },
      ['answer-new'],
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-3',
      answerVersionId: 'answer-new',
    })
    const node = outcome.data.nodes[2]!
    expect(node.understanding).toBe('answered')
    expect(node.activeAnswerVersionId).toBe('answer-new')
    expect(node.answers).toHaveLength(2)
    expect(node.answers[0]).toEqual(originalNode.answers[0])
    expect(node.answers[1]).toEqual({
      id: 'answer-new',
      kind: 'reexplanation',
      markdown: '重新解释：确认应答是 32 位的确认号。',
      concepts: ['确认应答'],
      suggestedQuestions: [],
      diagrams: [],
      createdAt: NOW,
    })
    expect(node.anchor).toEqual(originalNode.anchor)
    expect(node.retell).toBeNull()
    expect(data.nodes[2]?.answers).toHaveLength(1)
  })

  it('rejects a base answer version that is no longer active', () => {
    const first = apply(
      createRichData(),
      {
        type: 'append-answer',
        nodeId: 'node-3',
        baseAnswerVersionId: 'answer-3',
        answer: makeDraft(),
      },
      ['answer-new'],
    )

    expectDomainError(
      () =>
        apply(first.data, {
          type: 'append-answer',
          nodeId: 'node-3',
          baseAnswerVersionId: 'answer-3',
          answer: makeDraft(),
        }),
      'PRECONDITION_FAILED',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'append-answer',
          nodeId: 'node-1',
          baseAnswerVersionId: 'answer-3',
          answer: makeDraft(),
        }),
      'PRECONDITION_FAILED',
    )
  })

  it('rejects a missing node and invalid answer content', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'append-answer',
          nodeId: 'node-missing',
          baseAnswerVersionId: 'answer-1',
          answer: makeDraft(),
        }),
      'NOT_FOUND',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'append-answer',
          nodeId: 'node-1',
          baseAnswerVersionId: 'answer-1',
          answer: makeDraft({ markdown: '   ' }),
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation set-understanding', () => {
  it('updates only the understanding state', () => {
    const data = createRichData()
    const outcome = apply(data, {
      type: 'set-understanding',
      nodeId: 'node-3',
      understanding: 'understood',
    })

    expect(outcome.result).toEqual({ treeId: 'tree-1', nodeId: 'node-3' })
    expect(outcome.data.nodes[2]).toEqual({ ...data.nodes[2], understanding: 'understood' })
    expect(outcome.data.nodes[0]).toEqual(data.nodes[0])
  })

  it('rejects a missing node and an invalid state', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'set-understanding',
          nodeId: 'node-missing',
          understanding: 'deferred',
        }),
      'NOT_FOUND',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'set-understanding',
          nodeId: 'node-1',
          understanding: 'mastered' as never,
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation append-summary', () => {
  it('appends a supplement to the parent node bound to the active answer version', () => {
    const data = createRichData()
    const outcome = apply(
      data,
      {
        type: 'append-summary',
        nodeId: 'node-2',
        baseAnswerVersionId: 'answer-2',
        text: '  窗口大小决定吞吐量。  ',
      },
      ['supp-new'],
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-1',
      supplementId: 'supp-new',
    })
    expect(outcome.data.nodes[0]?.supplements).toEqual([
      {
        id: 'supp-new',
        sourceNodeId: 'node-2',
        sourceAnswerVersionId: 'answer-2',
        text: '窗口大小决定吞吐量。',
        createdAt: NOW,
      },
    ])
    expect(outcome.data.nodes[0]?.answers).toEqual(data.nodes[0]?.answers)
    expect(outcome.data.nodes[1]).toEqual(data.nodes[1])
    expect(data.nodes[0]?.supplements).toEqual([])
  })

  it('rejects a root node and a node that is not understood', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'append-summary',
          nodeId: 'node-1',
          baseAnswerVersionId: 'answer-1',
          text: '摘要',
        }),
      'PRECONDITION_FAILED',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'append-summary',
          nodeId: 'node-4',
          baseAnswerVersionId: 'answer-4',
          text: '摘要',
        }),
      'PRECONDITION_FAILED',
    )
  })

  it('rejects a stale base answer, missing node and empty text', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'append-summary',
          nodeId: 'node-2',
          baseAnswerVersionId: 'answer-1',
          text: '摘要',
        }),
      'PRECONDITION_FAILED',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'append-summary',
          nodeId: 'node-missing',
          baseAnswerVersionId: 'answer-2',
          text: '摘要',
        }),
      'NOT_FOUND',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'append-summary',
          nodeId: 'node-2',
          baseAnswerVersionId: 'answer-2',
          text: '   ',
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation save-retell', () => {
  it('replaces the latest retell record and trims its text fields', () => {
    const data = createRichData()
    const outcome = apply(
      data,
      {
        type: 'save-retell',
        nodeId: 'node-4',
        answerVersionId: 'answer-4',
        explanation: '  我的讲解  ',
        evaluation: {
          verdict: 'incorrect',
          basis: '  没有提到序号空间。  ',
          issues: [
            { kind: 'error', detail: '  错误点  ' },
            { kind: 'omission', detail: '  遗漏点  ' },
          ],
          insufficientEvidence: false,
        },
      },
      ['retell-new'],
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-4',
      retellId: 'retell-new',
    })
    expect(outcome.data.nodes[3]?.retell).toEqual({
      id: 'retell-new',
      answerVersionId: 'answer-4',
      explanation: '我的讲解',
      verdict: 'incorrect',
      basis: '没有提到序号空间。',
      issues: [
        { kind: 'error', detail: '错误点' },
        { kind: 'omission', detail: '遗漏点' },
      ],
      insufficientEvidence: false,
      createdAt: NOW,
    })
    expect(outcome.data.nodes[3]?.understanding).toBe(data.nodes[3]?.understanding)
    expect(outcome.data.nodes[3]?.answers).toEqual(data.nodes[3]?.answers)
  })

  it('accepts a correct verdict with no issues', () => {
    const outcome = apply(
      createRichData(),
      {
        type: 'save-retell',
        nodeId: 'node-3',
        answerVersionId: 'answer-3',
        explanation: '讲解正确。',
        evaluation: retellEvaluation(),
      },
      ['retell-new'],
    )

    expect(outcome.data.nodes[2]?.retell).toMatchObject({
      id: 'retell-new',
      verdict: 'correct',
      issues: [],
    })
  })

  it('rejects a stale answer version and a missing node', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-retell',
          nodeId: 'node-4',
          answerVersionId: 'answer-1',
          explanation: '讲解。',
          evaluation: retellEvaluation(),
        }),
      'PRECONDITION_FAILED',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-retell',
          nodeId: 'node-missing',
          answerVersionId: 'answer-1',
          explanation: '讲解。',
          evaluation: retellEvaluation(),
        }),
      'NOT_FOUND',
    )
  })

  it('rejects an incorrect verdict without issues and empty text fields', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-retell',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          explanation: '讲解。',
          evaluation: retellEvaluation({ verdict: 'partially_correct' }),
        }),
      'BAD_REQUEST',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-retell',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          explanation: '   ',
          evaluation: retellEvaluation(),
        }),
      'BAD_REQUEST',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-retell',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          explanation: '讲解。',
          evaluation: retellEvaluation({ basis: '   ' }),
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation save-diagram', () => {
  it('appends a validated diagram to the active answer version', () => {
    const data = createRichData()
    const outcome = apply(
      data,
      {
        type: 'save-diagram',
        nodeId: 'node-3',
        answerVersionId: 'answer-3',
        spec: FLOW_SPEC,
      },
      ['diagram-new'],
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-3',
      answerVersionId: 'answer-3',
      diagramId: 'diagram-new',
    })
    const diagrams = outcome.data.nodes[2]?.answers[0]?.diagrams ?? []
    expect(diagrams).toHaveLength(2)
    expect(diagrams[0]?.id).toBe('diagram-1')
    expect(diagrams[1]).toEqual({
      id: 'diagram-new',
      focus: null,
      spec: FLOW_SPEC,
      createdAt: NOW,
    })
    expect(outcome.data.nodes[2]?.answers[0]?.markdown).toBe(data.nodes[2]?.answers[0]?.markdown)
    expect(data.nodes[2]?.answers[0]?.diagrams).toHaveLength(1)
  })

  it('stores a focus quote and its context', () => {
    const outcome = apply(
      createRichData(),
      {
        type: 'save-diagram',
        nodeId: 'node-3',
        answerVersionId: 'answer-3',
        focus: { quote: '确认应答', contextBefore: '通过', contextAfter: '保证' },
        spec: FLOW_SPEC,
      },
      ['diagram-new'],
    )

    expect(outcome.data.nodes[2]?.answers[0]?.diagrams[1]?.focus).toEqual({
      quote: '确认应答',
      contextBefore: '通过',
      contextAfter: '保证',
    })
  })

  it('rejects a diagram whose number or source quote violates its context', () => {
    const badNumber: DiagramSpec = { ...FLOW_SPEC, title: '等待 7 秒' }
    const badQuote: DiagramSpec = { ...FLOW_SPEC, sourceQuotes: ['不存在的引文'] }

    const numberError = expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-diagram',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          spec: badNumber,
        }),
      'BAD_REQUEST',
    )
    const quoteError = expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-diagram',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          spec: badQuote,
        }),
      'BAD_REQUEST',
    )

    expect(numberError.details?.issues?.[0]?.path).toContain('spec.title')
    expect(quoteError.details?.issues?.[0]?.path).toContain('spec.sourceQuotes[0]')
  })

  it('rejects a focus quote absent from the answer and a stale answer version', () => {
    const focusError = expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-diagram',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          focus: { quote: '不存在的焦点' },
          spec: FLOW_SPEC,
        }),
      'BAD_REQUEST',
    )
    expect(focusError.details?.issues?.[0]?.path).toBe('focus.quote')

    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-diagram',
          nodeId: 'node-3',
          answerVersionId: 'answer-1',
          spec: FLOW_SPEC,
        }),
      'PRECONDITION_FAILED',
    )
  })

  it('rejects a missing node and an unknown diagram kind', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-diagram',
          nodeId: 'node-missing',
          answerVersionId: 'answer-3',
          spec: FLOW_SPEC,
        }),
      'NOT_FOUND',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-diagram',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          spec: { ...FLOW_SPEC, kind: 'mindmap' } as unknown as DiagramSpec,
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation create-review-question', () => {
  it('creates a due-tomorrow question that freezes the source version and diagram set', () => {
    const outcome = apply(
      createRichData(),
      {
        type: 'create-review-question',
        nodeId: 'node-3',
        answerVersionId: 'answer-3',
        question: '  确认应答是什么？  ',
        referenceAnswer: '  接收方确认已收到数据。  ',
        explanation: '  确认号是 32 位。  ',
      },
      ['rq-new'],
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-3',
      answerVersionId: 'answer-3',
      reviewQuestionId: 'rq-new',
      dueOn: '2026-01-11',
    })
    expect(outcome.data.reviewQuestions[4]).toEqual({
      id: 'rq-new',
      sourceNodeId: 'node-3',
      sourceAnswerVersionId: 'answer-3',
      question: '确认应答是什么？',
      referenceAnswer: '接收方确认已收到数据。',
      explanation: '确认号是 32 位。',
      diagramIds: ['diagram-1'],
      intervalDays: 1,
      dueOn: '2026-01-11',
      lastRating: null,
      lastReviewedAt: null,
      createdAt: NOW,
    })
    expect(outcome.data.reviewQuestions.slice(0, 4)).toEqual(
      createRichData().reviewQuestions,
    )
  })

  it('keeps the frozen diagram set and source version after later changes', () => {
    const created = apply(
      createRichData(),
      {
        type: 'create-review-question',
        nodeId: 'node-3',
        answerVersionId: 'answer-3',
        question: '问题？',
        referenceAnswer: '参考答案。',
        explanation: '',
      },
      ['rq-new'],
    )
    const reexplained = apply(
      created.data,
      {
        type: 'append-answer',
        nodeId: 'node-3',
        baseAnswerVersionId: 'answer-3',
        answer: makeDraft({
          markdown: '重新解释：确认应答表明接收方已收到数据，确认号是 32 位。',
          concepts: ['确认应答'],
          suggestedQuestions: [],
        }),
      },
      ['answer-new'],
    )
    const redrawn = apply(
      reexplained.data,
      {
        type: 'save-diagram',
        nodeId: 'node-3',
        answerVersionId: 'answer-new',
        spec: FLOW_SPEC,
      },
      ['diagram-new'],
    )

    const frozen = redrawn.data.reviewQuestions[4]!
    expect(frozen.sourceAnswerVersionId).toBe('answer-3')
    expect(frozen.diagramIds).toEqual(['diagram-1'])
    expect(redrawn.data.nodes[2]?.answers[1]?.diagrams.map((diagram) => diagram.id)).toEqual([
      'diagram-new',
    ])
  })

  it('accepts an empty explanation and computes dueOn from the context today', () => {
    const outcome = apply(
      createRichData(),
      {
        type: 'create-review-question',
        nodeId: 'node-1',
        answerVersionId: 'answer-1',
        question: '复习问题？',
        referenceAnswer: '参考答案。',
        explanation: '',
      },
      ['rq-new'],
      { today: '2026-12-31' },
    )

    expect(outcome.data.reviewQuestions[4]?.explanation).toBe('')
    expect(outcome.data.reviewQuestions[4]?.dueOn).toBe('2027-01-01')
    expect(outcome.result.dueOn).toBe('2027-01-01')
  })

  it('rejects a stale answer version and a missing node', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-review-question',
          nodeId: 'node-3',
          answerVersionId: 'answer-1',
          question: '问题？',
          referenceAnswer: '参考答案。',
          explanation: '',
        }),
      'PRECONDITION_FAILED',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-review-question',
          nodeId: 'node-missing',
          answerVersionId: 'answer-3',
          question: '问题？',
          referenceAnswer: '参考答案。',
          explanation: '',
        }),
      'NOT_FOUND',
    )
  })

  it('rejects an empty question or reference answer', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-review-question',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          question: '   ',
          referenceAnswer: '参考答案。',
          explanation: '',
        }),
      'BAD_REQUEST',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'create-review-question',
          nodeId: 'node-3',
          answerVersionId: 'answer-3',
          question: '问题？',
          referenceAnswer: '   ',
          explanation: '',
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation rate-review', () => {
  it('appends a review record, updates the question schedule and keeps old records', () => {
    const data = createRichData()
    const outcome = apply(
      data,
      { type: 'rate-review', questionId: 'rq-2', rating: 'mastered' },
      ['rr-new'],
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-3',
      reviewQuestionId: 'rq-2',
      reviewRecordId: 'rr-new',
      dueOn: '2026-01-17',
    })
    expect(outcome.data.reviewRecords).toHaveLength(4)
    expect(outcome.data.reviewRecords[3]).toEqual({
      id: 'rr-new',
      reviewQuestionId: 'rq-2',
      rating: 'mastered',
      reviewedAt: NOW,
      reviewedOn: TODAY,
      previousDueOn: '2026-01-10',
      dueOn: '2026-01-17',
      previousIntervalDays: 1,
      intervalDays: 7,
    })
    expect(outcome.data.reviewQuestions[1]).toMatchObject({
      id: 'rq-2',
      intervalDays: 7,
      dueOn: '2026-01-17',
      lastRating: 'mastered',
      lastReviewedAt: NOW,
    })
    expect(outcome.data.reviewRecords.slice(0, 3)).toEqual(data.reviewRecords)
    expect(outcome.data.nodes[2]?.understanding).toBe(data.nodes[2]?.understanding)
  })

  it('applies 3 days for partially_mastered and resets to 1 day for not_mastered', () => {
    const partially = apply(createRichData(), {
      type: 'rate-review',
      questionId: 'rq-1',
      rating: 'partially_mastered',
    }, ['rr-new'])
    expect(partially.data.reviewQuestions[0]).toMatchObject({
      intervalDays: 3,
      dueOn: '2026-01-13',
      lastRating: 'partially_mastered',
    })

    const reset = apply(
      createRichData(),
      { type: 'rate-review', questionId: 'rq-3', rating: 'not_mastered' },
      ['rr-new'],
      { today: '2026-01-22' },
    )
    expect(reset.data.reviewRecords[3]).toMatchObject({
      previousIntervalDays: 14,
      intervalDays: 1,
      previousDueOn: '2026-01-22',
      dueOn: '2026-01-23',
    })
    expect(reset.data.reviewQuestions[2]).toMatchObject({
      intervalDays: 1,
      dueOn: '2026-01-23',
      lastRating: 'not_mastered',
    })
  })

  it('rejects a question that is not due with NOT_DUE', () => {
    const error = expectDomainError(
      () => apply(createRichData(), { type: 'rate-review', questionId: 'rq-3', rating: 'mastered' }),
      'NOT_DUE',
    )

    expect(error.retryable).toBe(false)
  })

  it('rejects a missing question and an invalid rating', () => {
    expectDomainError(
      () => apply(createRichData(), { type: 'rate-review', questionId: 'rq-missing', rating: 'mastered' }),
      'NOT_FOUND',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'rate-review',
          questionId: 'rq-2',
          rating: 'easy' as never,
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation save-blind-test', () => {
  it('appends a completed blind test with its items in order', () => {
    const data = createRichData()
    const outcome = apply(
      data,
      {
        type: 'save-blind-test',
        items: [
          { questionId: 'rq-1', correct: true },
          { questionId: 'rq-2', correct: false },
          { questionId: 'rq-3', correct: true },
        ],
      },
      ['bt-new'],
    )

    expect(outcome.result).toEqual({ blindTestId: 'bt-new' })
    expect(outcome.data.blindTests).toHaveLength(3)
    expect(outcome.data.blindTests[2]).toEqual({
      id: 'bt-new',
      items: [
        { questionId: 'rq-1', correct: true },
        { questionId: 'rq-2', correct: false },
        { questionId: 'rq-3', correct: true },
      ],
      createdAt: NOW,
    })
    expect(outcome.data.blindTests.slice(0, 2)).toEqual(data.blindTests)
    expect(outcome.data.reviewQuestions).toEqual(data.reviewQuestions)
    expect(outcome.data.reviewRecords).toEqual(data.reviewRecords)
    expect(outcome.data.nodes).toEqual(data.nodes)
  })

  it('rejects a blind test referencing a missing question', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-blind-test',
          items: [
            { questionId: 'rq-1', correct: true },
            { questionId: 'rq-missing', correct: false },
            { questionId: 'rq-3', correct: true },
          ],
        }),
      'NOT_FOUND',
    )
  })

  it('rejects fewer than 3 items, more than 5 items and duplicate questions', () => {
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-blind-test',
          items: [
            { questionId: 'rq-1', correct: true },
            { questionId: 'rq-2', correct: false },
          ],
        }),
      'BAD_REQUEST',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-blind-test',
          items: Array.from({ length: 6 }, (_unused, index) => ({
            questionId: `rq-${index + 1}`,
            correct: true,
          })),
        }),
      'BAD_REQUEST',
    )
    expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'save-blind-test',
          items: [
            { questionId: 'rq-1', correct: true },
            { questionId: 'rq-1', correct: false },
            { questionId: 'rq-1', correct: true },
          ],
        }),
      'BAD_REQUEST',
    )
  })
})

describe('applyMutation topics', () => {
  it('creates a trimmed topic', () => {
    const data = createRichData()
    const outcome = apply(data, { type: 'create-topic', name: '  新主题  ' }, ['topic-new'])

    expect(outcome.result).toEqual({ topicId: 'topic-new' })
    expect(outcome.data.topics[1]).toEqual({
      id: 'topic-new',
      name: '新主题',
      createdAt: NOW,
    })
    expect(outcome.data.topics[0]).toEqual(data.topics[0])
  })

  it('rejects an empty topic name', () => {
    const error = expectDomainError(
      () => apply(createRichData(), { type: 'create-topic', name: '   ' }),
      'BAD_REQUEST',
    )

    expect(error.details?.issues?.map((issue) => issue.message)).toContain('分类名称不能为空。')
  })

  it('renames a topic while keeping its creation time', () => {
    const outcome = apply(createRichData(), {
      type: 'rename-topic',
      topicId: 'topic-1',
      name: '  网络协议  ',
    })

    expect(outcome.result).toEqual({ topicId: 'topic-1' })
    expect(outcome.data.topics[0]).toEqual({
      id: 'topic-1',
      name: '网络协议',
      createdAt: '2026-01-01T00:00:00.000Z',
    })
    expect(outcome.data.trees).toEqual(createRichData().trees)
  })

  it('rejects renaming a missing topic or using an empty name', () => {
    const missing = expectDomainError(
      () => apply(createRichData(), { type: 'rename-topic', topicId: 'topic-missing', name: '名称' }),
      'NOT_FOUND',
    )
    const empty = expectDomainError(
      () => apply(createRichData(), { type: 'rename-topic', topicId: 'topic-1', name: '  ' }),
      'BAD_REQUEST',
    )

    expect(missing.message).toBe('未找到对应的分类。')
    expect(empty.details?.issues?.map((issue) => issue.message)).toContain('分类名称不能为空。')
  })

  it('deletes a topic and clears only the matching tree assignments', () => {
    const data = createRichData()
    const outcome = apply(data, { type: 'delete-topic', topicId: 'topic-1' })

    expect(outcome.result).toEqual({ topicId: 'topic-1' })
    expect(outcome.data.topics).toEqual([])
    expect(outcome.data.trees.map((tree) => tree.topicId)).toEqual([null, null])
    expect(outcome.data.trees[1]).toEqual(data.trees[1])
    expect(outcome.data.nodes).toEqual(data.nodes)
    expect(outcome.data.reviewQuestions).toEqual(data.reviewQuestions)
    expect(outcome.data.reviewRecords).toEqual(data.reviewRecords)
    expect(outcome.data.blindTests).toEqual(data.blindTests)
  })

  it('rejects deleting a missing topic', () => {
    const error = expectDomainError(
      () => apply(createRichData(), { type: 'delete-topic', topicId: 'topic-missing' }),
      'NOT_FOUND',
    )

    expect(error.message).toBe('未找到对应的分类。')
  })

  it('assigns a tree to a topic and clears the assignment with null', () => {
    const assigned = apply(createRichData(), {
      type: 'assign-tree-topic',
      treeId: 'tree-2',
      topicId: 'topic-1',
    })
    expect(assigned.result).toEqual({ treeId: 'tree-2', topicId: 'topic-1' })
    expect(assigned.data.trees[1]?.topicId).toBe('topic-1')
    expect(assigned.data.trees[0]?.topicId).toBe('topic-1')

    const cleared = apply(assigned.data, {
      type: 'assign-tree-topic',
      treeId: 'tree-1',
      topicId: null,
    })
    expect(cleared.result).toEqual({ treeId: 'tree-1', topicId: null })
    expect(cleared.data.trees.map((tree) => tree.topicId)).toEqual([null, 'topic-1'])
  })

  it('rejects assigning a missing tree or a missing topic', () => {
    const missingTree = expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'assign-tree-topic',
          treeId: 'tree-missing',
          topicId: 'topic-1',
        }),
      'NOT_FOUND',
    )
    const missingTopic = expectDomainError(
      () =>
        apply(createRichData(), {
          type: 'assign-tree-topic',
          treeId: 'tree-2',
          topicId: 'topic-missing',
        }),
      'NOT_FOUND',
    )

    expect(missingTree.message).toBe('未找到对应的学习脉络。')
    expect(missingTopic.message).toBe('未找到对应的分类。')
  })
})

describe('applyMutation context validation', () => {
  const mutation: Mutation = { type: 'create-topic', name: '主题' }

  it('rejects an invalid time zone, today and now as BAD_REQUEST', () => {
    expectDomainError(
      () => applyMutation(createEmptyLearningData(), mutation, makeContext({ timeZone: 'Mars/Olympus' })),
      'BAD_REQUEST',
    )
    expectDomainError(
      () => applyMutation(createEmptyLearningData(), mutation, makeContext({ today: '2026-02-30' })),
      'BAD_REQUEST',
    )
    expectDomainError(
      () => applyMutation(createEmptyLearningData(), mutation, makeContext({ now: 'not-a-date' })),
      'BAD_REQUEST',
    )
  })

  it('rejects a non-function ID source as BAD_REQUEST', () => {
    expectDomainError(
      () =>
        applyMutation(createEmptyLearningData(), mutation, {
          ...makeContext(),
          ids: 'not-a-function' as never,
        }),
      'BAD_REQUEST',
    )
  })

  it('rejects an empty ID returned by the ID source as INTERNAL', () => {
    expectDomainError(
      () =>
        applyMutation(
          createEmptyLearningData(),
          mutation,
          makeContext({ ids: () => '   ' }),
        ),
      'INTERNAL',
    )
  })
})

describe('applyMutation full success chain', () => {
  it('applies the fourteen non-delete mutation types in sequence and keeps the data valid', () => {
    const rootDraft = makeDraft({
      markdown: '根回答，包含概念甲。',
      concepts: ['概念甲'],
      suggestedQuestions: ['追问？'],
    })
    const childDraft = makeDraft({
      markdown: '追问回答。',
      concepts: [],
      suggestedQuestions: [],
    })
    const reexplainedDraft = makeDraft({
      markdown: '重新解释的回答。',
      concepts: [],
      suggestedQuestions: [],
    })
    const chainSpec: DiagramSpec = {
      kind: 'flow',
      title: '追问流程',
      description: '解释追问的回答。',
      sourceQuotes: ['重新解释的回答'],
      startId: 'n1',
      nodes: [
        { id: 'n1', label: '起点' },
        { id: 'n2', label: '终点' },
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2', label: '下一步' }],
    }

    let data = createEmptyLearningData()
    data = apply(
      data,
      { type: 'create-root', question: '根问题？', answer: rootDraft },
      ['tree-c', 'node-root', 'answer-root'],
    ).data
    data = apply(
      data,
      {
        type: 'create-follow-up',
        parentNodeId: 'node-root',
        anchor: { answerVersionId: 'answer-root', origin: 'selection', quote: '概念甲' },
        question: '追问？',
        answer: childDraft,
      },
      ['node-child', 'answer-child'],
    ).data
    data = apply(
      data,
      {
        type: 'append-answer',
        nodeId: 'node-child',
        baseAnswerVersionId: 'answer-child',
        answer: reexplainedDraft,
      },
      ['answer-child-2'],
    ).data
    data = apply(data, {
      type: 'set-understanding',
      nodeId: 'node-child',
      understanding: 'understood',
    }).data
    data = apply(
      data,
      {
        type: 'append-summary',
        nodeId: 'node-child',
        baseAnswerVersionId: 'answer-child-2',
        text: '摘要内容。',
      },
      ['supp-1'],
    ).data
    data = apply(
      data,
      {
        type: 'save-retell',
        nodeId: 'node-child',
        answerVersionId: 'answer-child-2',
        explanation: '我的讲解。',
        evaluation: retellEvaluation(),
      },
      ['retell-1'],
    ).data
    data = apply(
      data,
      {
        type: 'save-diagram',
        nodeId: 'node-child',
        answerVersionId: 'answer-child-2',
        spec: chainSpec,
      },
      ['diagram-1'],
    ).data
    data = apply(
      data,
      {
        type: 'create-review-question',
        nodeId: 'node-child',
        answerVersionId: 'answer-child-2',
        question: '复习问题一？',
        referenceAnswer: '参考答案一。',
        explanation: '',
      },
      ['rq-1'],
    ).data
    data = apply(
      data,
      {
        type: 'create-review-question',
        nodeId: 'node-root',
        answerVersionId: 'answer-root',
        question: '复习问题二？',
        referenceAnswer: '参考答案二。',
        explanation: '',
      },
      ['rq-2'],
    ).data
    data = apply(
      data,
      {
        type: 'create-review-question',
        nodeId: 'node-root',
        answerVersionId: 'answer-root',
        question: '复习问题三？',
        referenceAnswer: '参考答案三。',
        explanation: '',
      },
      ['rq-3'],
    ).data
    data = apply(
      data,
      { type: 'rate-review', questionId: 'rq-1', rating: 'mastered' },
      ['rr-1'],
      { today: '2026-01-11', now: '2026-01-11T04:00:00.000Z' },
    ).data
    data = apply(
      data,
      {
        type: 'save-blind-test',
        items: [
          { questionId: 'rq-1', correct: true },
          { questionId: 'rq-2', correct: false },
          { questionId: 'rq-3', correct: true },
        ],
      },
      ['bt-1'],
    ).data
    data = apply(data, { type: 'create-topic', name: '主题甲' }, ['topic-1']).data
    data = apply(
      data,
      { type: 'rename-topic', topicId: 'topic-1', name: '主题乙' },
      [],
    ).data
    data = apply(
      data,
      { type: 'assign-tree-topic', treeId: 'tree-c', topicId: 'topic-1' },
      [],
    ).data
    data = apply(data, { type: 'delete-topic', topicId: 'topic-1' }, []).data

    expect(validateLearningData(data)).toEqual({ ok: true, issues: [] })
    expect(data.topics).toEqual([])
    expect(data.trees).toEqual([
      { id: 'tree-c', topicId: null, rootNodeId: 'node-root', createdAt: NOW },
    ])
    expect(data.nodes).toHaveLength(2)
    expect(data.nodes[1]).toMatchObject({
      id: 'node-child',
      parentId: 'node-root',
      understanding: 'understood',
      activeAnswerVersionId: 'answer-child-2',
      retell: { id: 'retell-1' },
    })
    expect(data.nodes[1]?.answers[0]?.diagrams).toEqual([])
    expect(data.nodes[1]?.answers[1]?.diagrams.map((diagram) => diagram.id)).toEqual([
      'diagram-1',
    ])
    expect(data.nodes[0]?.supplements).toEqual([
      {
        id: 'supp-1',
        sourceNodeId: 'node-child',
        sourceAnswerVersionId: 'answer-child-2',
        text: '摘要内容。',
        createdAt: NOW,
      },
    ])
    expect(data.reviewQuestions).toHaveLength(3)
    expect(data.reviewQuestions[0]).toMatchObject({
      id: 'rq-1',
      diagramIds: ['diagram-1'],
      intervalDays: 7,
      dueOn: '2026-01-18',
      lastRating: 'mastered',
      lastReviewedAt: '2026-01-11T04:00:00.000Z',
    })
    expect(data.reviewRecords).toHaveLength(1)
    expect(data.reviewRecords[0]).toMatchObject({
      id: 'rr-1',
      reviewQuestionId: 'rq-1',
      reviewedOn: '2026-01-11',
      previousDueOn: '2026-01-11',
      dueOn: '2026-01-18',
      previousIntervalDays: 1,
      intervalDays: 7,
    })
    expect(data.blindTests).toHaveLength(1)
    expect(data.blindTests[0]?.items).toHaveLength(3)
  })
})

describe('applyMutation immutability', () => {
  const cases: {
    name: string
    mutation: Mutation
    ids: string[]
    today?: string
  }[] = [
    { name: 'create-root', mutation: { type: 'create-root', question: '问题？', answer: makeDraft() }, ids: ['tree-a', 'node-a', 'answer-a'] },
    {
      name: 'create-follow-up',
      mutation: {
        type: 'create-follow-up',
        parentNodeId: 'node-1',
        anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '序列号' },
        question: '追问？',
        answer: makeDraft(),
      },
      ids: ['node-a', 'answer-a'],
    },
    { name: 'append-answer', mutation: { type: 'append-answer', nodeId: 'node-1', baseAnswerVersionId: 'answer-1', answer: makeDraft() }, ids: ['answer-a'] },
    { name: 'set-understanding', mutation: { type: 'set-understanding', nodeId: 'node-1', understanding: 'deferred' }, ids: [] },
    { name: 'append-summary', mutation: { type: 'append-summary', nodeId: 'node-2', baseAnswerVersionId: 'answer-2', text: '摘要' }, ids: ['supp-a'] },
    {
      name: 'save-retell',
      mutation: {
        type: 'save-retell',
        nodeId: 'node-1',
        answerVersionId: 'answer-1',
        explanation: '讲解。',
        evaluation: retellEvaluation(),
      },
      ids: ['retell-a'],
    },
    { name: 'save-diagram', mutation: { type: 'save-diagram', nodeId: 'node-3', answerVersionId: 'answer-3', spec: FLOW_SPEC }, ids: ['diagram-a'] },
    {
      name: 'create-review-question',
      mutation: {
        type: 'create-review-question',
        nodeId: 'node-1',
        answerVersionId: 'answer-1',
        question: '问题？',
        referenceAnswer: '答案。',
        explanation: '',
      },
      ids: ['rq-a'],
    },
    { name: 'rate-review', mutation: { type: 'rate-review', questionId: 'rq-2', rating: 'partially_mastered' }, ids: ['rr-a'] },
    {
      name: 'save-blind-test',
      mutation: {
        type: 'save-blind-test',
        items: [
          { questionId: 'rq-1', correct: true },
          { questionId: 'rq-2', correct: false },
          { questionId: 'rq-3', correct: true },
        ],
      },
      ids: ['bt-a'],
    },
    { name: 'create-topic', mutation: { type: 'create-topic', name: '主题' }, ids: ['topic-a'] },
    { name: 'rename-topic', mutation: { type: 'rename-topic', topicId: 'topic-1', name: '名称' }, ids: [] },
    { name: 'delete-topic', mutation: { type: 'delete-topic', topicId: 'topic-1' }, ids: [] },
    { name: 'delete-tree', mutation: { type: 'delete-tree', treeId: 'tree-1' }, ids: [] },
    { name: 'assign-tree-topic', mutation: { type: 'assign-tree-topic', treeId: 'tree-2', topicId: 'topic-1' }, ids: [] },
  ]

  it.each(cases.map((entry) => [entry.name, entry] as const))(
    'does not mutate frozen input for %s',
    (_name, entry) => {
      const frozen = deepFreeze(createRichData())
      const before = canonicalJsonStringify(frozen)

      const outcome = applyMutation(
        frozen,
        entry.mutation,
        makeContext({ ids: createIds(...entry.ids) }),
      )

      expect(canonicalJsonStringify(frozen)).toBe(before)
      expect(outcome.data).not.toBe(frozen)
    },
  )

  it('does not mutate frozen empty data for create-root', () => {
    const frozen = deepFreeze(createEmptyLearningData())

    const outcome = applyMutation(
      frozen,
      { type: 'create-root', question: '问题？', answer: makeDraft() },
      makeContext({ ids: createIds('tree-a', 'node-a', 'answer-a') }),
    )

    expect(frozen.trees).toEqual([])
    expect(frozen.nodes).toEqual([])
    expect(outcome.data.trees).toHaveLength(1)
  })

})
