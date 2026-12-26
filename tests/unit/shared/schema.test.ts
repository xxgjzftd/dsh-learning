import { describe, expect, it } from 'vitest'
import {
  answerDraftSchema,
  blindTestItemsSchema,
  commitRequestSchema,
  generateRequestSchema,
  importRequestSchema,
  learningSnapshotSchema,
  mutationSchema,
  retellEvaluationSchema,
  topicSchema,
  toValidationIssues,
} from '../../../src/shared'
import {
  COMPARISON_SPEC,
  createRichData,
  makeDraft,
  makeReviewQuestion,
} from '../support/fixtures'

describe('answerDraftSchema', () => {
  it('accepts a valid draft with up to three concepts and suggested questions', () => {
    expect(
      answerDraftSchema.safeParse({
        markdown: 'TCP 通过序列号与确认应答保证可靠传输。',
        concepts: ['序列号', '确认应答'],
        suggestedQuestions: ['序列号如何回绕？', '确认应答有什么用？'],
      }).success,
    ).toBe(true)
    expect(
      answerDraftSchema.safeParse({
        markdown: '没有概念也可以。',
        concepts: [],
        suggestedQuestions: [],
      }).success,
    ).toBe(true)
  })

  it('rejects empty markdown and markup-only markdown', () => {
    expect(
      answerDraftSchema.safeParse({ markdown: '   ', concepts: [], suggestedQuestions: [] }).success,
    ).toBe(false)
    expect(
      answerDraftSchema.safeParse({
        markdown: '<div>只有原始 HTML</div>',
        concepts: [],
        suggestedQuestions: [],
      }).success,
    ).toBe(false)
    expect(
      answerDraftSchema.safeParse({
        markdown: '[ref]: https://example.com',
        concepts: [],
        suggestedQuestions: [],
      }).success,
    ).toBe(false)
  })

  it('rejects an invalid link or a bare URL in the answer', () => {
    expect(
      answerDraftSchema.safeParse({
        markdown: '参考 [脚本](javascript:alert(1))。',
        concepts: [],
        suggestedQuestions: [],
      }).success,
    ).toBe(false)
    expect(
      answerDraftSchema.safeParse({
        markdown: '访问 https://example.com 获取资料。',
        concepts: [],
        suggestedQuestions: [],
      }).success,
    ).toBe(false)
  })

  it('requires concepts to appear in the visible projection rather than link targets', () => {
    expect(
      answerDraftSchema.safeParse({
        markdown: '查看 [序列号](https://example.com/sequence)。',
        concepts: ['序列号'],
        suggestedQuestions: [],
      }).success,
    ).toBe(true)
    expect(
      answerDraftSchema.safeParse({
        markdown: '查看 [序列号](https://example.com/sequence)。',
        concepts: ['example'],
        suggestedQuestions: [],
      }).success,
    ).toBe(false)
  })

  it('rejects duplicate concepts and suggested questions after trimming', () => {
    expect(
      answerDraftSchema.safeParse({
        markdown: 'TCP 通过序列号保证可靠传输。',
        concepts: ['序列号', ' 序列号 '],
        suggestedQuestions: [],
      }).success,
    ).toBe(false)
    expect(
      answerDraftSchema.safeParse({
        markdown: 'TCP 通过序列号保证可靠传输。',
        concepts: ['序列号'],
        suggestedQuestions: ['问题？', ' 问题？ '],
      }).success,
    ).toBe(false)
  })

  it('rejects more than three concepts or suggested questions', () => {
    expect(
      answerDraftSchema.safeParse({
        markdown: 'TCP 通过序列号与确认应答保证可靠传输。三次握手建立连接。',
        concepts: ['TCP', '序列号', '确认应答', '可靠传输'],
        suggestedQuestions: [],
      }).success,
    ).toBe(false)
    expect(
      answerDraftSchema.safeParse({
        markdown: '正文。',
        concepts: [],
        suggestedQuestions: ['一？', '二？', '三？', '四？'],
      }).success,
    ).toBe(false)
  })

  it('rejects empty concepts, empty suggested questions and extra fields', () => {
    expect(
      answerDraftSchema.safeParse({
        markdown: '正文。',
        concepts: ['   '],
        suggestedQuestions: [],
      }).success,
    ).toBe(false)
    expect(
      answerDraftSchema.safeParse({
        markdown: '正文。',
        concepts: [],
        suggestedQuestions: ['   '],
      }).success,
    ).toBe(false)
    expect(
      answerDraftSchema.safeParse({
        markdown: '正文。',
        concepts: [],
        suggestedQuestions: [],
        extra: true,
      }).success,
    ).toBe(false)
  })
})

describe('retellEvaluationSchema', () => {
  it('accepts correct without issues and non-correct with at least one issue', () => {
    expect(
      retellEvaluationSchema.safeParse({
        verdict: 'correct',
        basis: '讲解覆盖了关键点。',
        issues: [],
        insufficientEvidence: false,
      }).success,
    ).toBe(true)
    expect(
      retellEvaluationSchema.safeParse({
        verdict: 'partially_correct',
        basis: '覆盖了部分关键点。',
        issues: [{ kind: 'omission', detail: '遗漏了确认号。' }],
        insufficientEvidence: false,
      }).success,
    ).toBe(true)
  })

  it.each(['partially_correct', 'incorrect'])(
    'rejects a %s verdict without issues',
    (verdict) => {
      expect(
        retellEvaluationSchema.safeParse({
          verdict,
          basis: '依据。',
          issues: [],
          insufficientEvidence: false,
        }).success,
      ).toBe(false)
    },
  )

  it('rejects empty basis text, empty issue detail and unknown issue kinds', () => {
    expect(
      retellEvaluationSchema.safeParse({
        verdict: 'correct',
        basis: '   ',
        issues: [],
        insufficientEvidence: false,
      }).success,
    ).toBe(false)
    expect(
      retellEvaluationSchema.safeParse({
        verdict: 'incorrect',
        basis: '依据。',
        issues: [{ kind: 'error', detail: '   ' }],
        insufficientEvidence: false,
      }).success,
    ).toBe(false)
    expect(
      retellEvaluationSchema.safeParse({
        verdict: 'incorrect',
        basis: '依据。',
        issues: [{ kind: 'mistake', detail: '错误。' }],
        insufficientEvidence: false,
      }).success,
    ).toBe(false)
  })
})

describe('blindTestItemsSchema', () => {
  const item = (questionId: string) => ({ questionId, correct: true })

  it('accepts 3 to 5 distinct items', () => {
    expect(blindTestItemsSchema.safeParse([item('rq-1'), item('rq-2'), item('rq-3')]).success).toBe(
      true,
    )
    expect(
      blindTestItemsSchema.safeParse([
        item('rq-1'),
        item('rq-2'),
        item('rq-3'),
        item('rq-4'),
        item('rq-5'),
      ]).success,
    ).toBe(true)
  })

  it('rejects fewer than 3 or more than 5 items', () => {
    expect(blindTestItemsSchema.safeParse([item('rq-1'), item('rq-2')]).success).toBe(false)
    expect(
      blindTestItemsSchema.safeParse([
        item('rq-1'),
        item('rq-2'),
        item('rq-3'),
        item('rq-4'),
        item('rq-5'),
        item('rq-6'),
      ]).success,
    ).toBe(false)
  })

  it('rejects duplicate question IDs and non-boolean correctness', () => {
    expect(
      blindTestItemsSchema.safeParse([item('rq-1'), item('rq-1'), item('rq-3')]).success,
    ).toBe(false)
    expect(
      blindTestItemsSchema.safeParse([
        { questionId: 'rq-1', correct: 'yes' },
        item('rq-2'),
        item('rq-3'),
      ]).success,
    ).toBe(false)
  })
})

describe('importRequestSchema', () => {
  it('converts query-string revision and confirm values', () => {
    expect(
      importRequestSchema.parse({
        expectedRevision: '3',
        requestId: 'req-1',
        confirm: 'true',
        timeZone: 'Asia/Shanghai',
      }),
    ).toEqual({
      expectedRevision: 3,
      requestId: 'req-1',
      confirm: true,
      timeZone: 'Asia/Shanghai',
    })
  })

  it('accepts already-typed numeric revision and boolean confirm values', () => {
    expect(
      importRequestSchema.safeParse({
        expectedRevision: 0,
        requestId: 'req-1',
        confirm: true,
        timeZone: 'UTC',
      }).success,
    ).toBe(true)
  })

  it.each([
    ['missing confirm', { expectedRevision: '1', requestId: 'req-1', timeZone: 'UTC' }],
    ['false confirm', { expectedRevision: '1', requestId: 'req-1', confirm: 'false', timeZone: 'UTC' }],
    ['negative revision', { expectedRevision: '-1', requestId: 'req-1', confirm: 'true', timeZone: 'UTC' }],
    ['non-integer revision', { expectedRevision: '1.5', requestId: 'req-1', confirm: 'true', timeZone: 'UTC' }],
    ['empty requestId', { expectedRevision: '1', requestId: '  ', confirm: 'true', timeZone: 'UTC' }],
    ['invalid time zone', { expectedRevision: '1', requestId: 'req-1', confirm: 'true', timeZone: 'Mars/Olympus' }],
    ['extra field', { expectedRevision: '1', requestId: 'req-1', confirm: 'true', timeZone: 'UTC', extra: true }],
  ])('rejects %s', (_label, input) => {
    expect(importRequestSchema.safeParse(input).success).toBe(false)
  })
})

describe('commitRequestSchema', () => {
  const mutation = { type: 'create-topic', name: '主题' } as const

  it('accepts a valid commit request', () => {
    expect(
      commitRequestSchema.safeParse({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: 'Asia/Shanghai',
        mutation,
      }).success,
    ).toBe(true)
  })

  it('rejects a negative revision, empty request ID and invalid time zone', () => {
    expect(
      commitRequestSchema.safeParse({
        expectedRevision: -1,
        requestId: 'req-1',
        timeZone: 'Asia/Shanghai',
        mutation,
      }).success,
    ).toBe(false)
    expect(
      commitRequestSchema.safeParse({
        expectedRevision: 0,
        requestId: '   ',
        timeZone: 'Asia/Shanghai',
        mutation,
      }).success,
    ).toBe(false)
    expect(
      commitRequestSchema.safeParse({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: '+08:00',
        mutation,
      }).success,
    ).toBe(false)
  })

  it('rejects an invalid or mismatched mutation and extra top-level fields', () => {
    expect(
      commitRequestSchema.safeParse({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: 'Asia/Shanghai',
        mutation: { type: 'create-root', question: '问题？' },
      }).success,
    ).toBe(false)
    expect(
      commitRequestSchema.safeParse({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: 'Asia/Shanghai',
        mutation: { type: 'unknown' },
      }).success,
    ).toBe(false)
    expect(
      commitRequestSchema.safeParse({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: 'Asia/Shanghai',
        mutation,
        extra: true,
      }).success,
    ).toBe(false)
  })
})

describe('generateRequestSchema', () => {
  const answerDraft = makeDraft()

  it.each([
    ['answer-initial', { question: '问题？' }],
    [
      'answer-followup',
      {
        parentNodeId: 'node-1',
        anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '序列号' },
        question: '追问？',
      },
    ],
    ['answer-reexplain', { nodeId: 'node-1', baseAnswerVersionId: 'answer-1' }],
    ['diagram', { nodeId: 'node-1', answerVersionId: 'answer-1' }],
    ['retell-evaluate', { nodeId: 'node-1', answerVersionId: 'answer-1', explanation: '讲解。' }],
    ['summary-draft', { nodeId: 'node-2', baseAnswerVersionId: 'answer-2' }],
    ['review-draft', { nodeId: 'node-1', sourceAnswerVersionId: 'answer-1' }],
  ])('accepts a valid %s request', (task, input) => {
    expect(
      generateRequestSchema.safeParse({ expectedRevision: 0, task, input }).success,
    ).toBe(true)
  })

  it('rejects a task paired with the wrong input shape', () => {
    expect(
      generateRequestSchema.safeParse({
        expectedRevision: 0,
        task: 'answer-initial',
        input: { nodeId: 'node-1' },
      }).success,
    ).toBe(false)
    expect(
      generateRequestSchema.safeParse({
        expectedRevision: 0,
        task: 'diagram',
        input: { question: '问题？' },
      }).success,
    ).toBe(false)
    expect(
      generateRequestSchema.safeParse({
        expectedRevision: 0,
        task: 'retell-evaluate',
        input: { nodeId: 'node-1', answerVersionId: 'answer-1', explanation: '   ' },
      }).success,
    ).toBe(false)
  })

  it('rejects a negative expected revision and extra input fields', () => {
    expect(
      generateRequestSchema.safeParse({
        expectedRevision: -1,
        task: 'answer-initial',
        input: { question: '问题？' },
      }).success,
    ).toBe(false)
    expect(
      generateRequestSchema.safeParse({
        expectedRevision: 0,
        task: 'answer-initial',
        input: { question: '问题？', extra: true },
      }).success,
    ).toBe(false)
  })

  it('accepts the answer draft shape as the answer result', () => {
    expect(answerDraftSchema.safeParse(answerDraft).success).toBe(true)
  })
})

describe('learningSnapshotSchema', () => {
  it('accepts a snapshot with data, today and timeZone', () => {
    expect(
      learningSnapshotSchema.safeParse({
        revision: 2,
        data: createRichData(),
        today: '2026-01-10',
        timeZone: 'Asia/Shanghai',
      }).success,
    ).toBe(true)
  })

  it('rejects an invalid date, invalid time zone, negative revision and extra field', () => {
    const base = {
      revision: 0,
      data: { topics: [], trees: [], nodes: [], reviewQuestions: [], reviewRecords: [], blindTests: [] },
      today: '2026-01-10',
      timeZone: 'UTC',
    }

    expect(learningSnapshotSchema.safeParse({ ...base, today: '2026-02-30' }).success).toBe(false)
    expect(learningSnapshotSchema.safeParse({ ...base, timeZone: 'Nope/Nope' }).success).toBe(false)
    expect(learningSnapshotSchema.safeParse({ ...base, revision: -1 }).success).toBe(false)
    expect(learningSnapshotSchema.safeParse({ ...base, extra: true }).success).toBe(false)
  })
})

describe('mutationSchema', () => {
  it('accepts all fifteen mutation types', () => {
    const base = { answer: makeDraft() }
    const mutations = [
      { type: 'create-root', question: '问题？', ...base },
      {
        type: 'create-follow-up',
        parentNodeId: 'node-1',
        anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '序列号' },
        question: '追问？',
        ...base,
      },
      { type: 'append-answer', nodeId: 'node-1', baseAnswerVersionId: 'answer-1', ...base },
      { type: 'set-understanding', nodeId: 'node-1', understanding: 'understood' },
      { type: 'append-summary', nodeId: 'node-2', baseAnswerVersionId: 'answer-2', text: '摘要' },
      {
        type: 'save-retell',
        nodeId: 'node-1',
        answerVersionId: 'answer-1',
        explanation: '讲解。',
        evaluation: {
          verdict: 'correct',
          basis: '依据。',
          issues: [],
          insufficientEvidence: false,
        },
      },
      { type: 'save-diagram', nodeId: 'node-1', answerVersionId: 'answer-1', spec: COMPARISON_SPEC },
      {
        type: 'create-review-question',
        nodeId: 'node-1',
        answerVersionId: 'answer-1',
        question: '问题？',
        referenceAnswer: '答案。',
        explanation: '',
      },
      { type: 'rate-review', questionId: 'rq-1', rating: 'mastered' },
      {
        type: 'save-blind-test',
        items: [
          { questionId: 'rq-1', correct: true },
          { questionId: 'rq-2', correct: false },
          { questionId: 'rq-3', correct: true },
        ],
      },
      { type: 'create-topic', name: '主题' },
      { type: 'rename-topic', topicId: 'topic-1', name: '名称' },
      { type: 'delete-topic', topicId: 'topic-1' },
      { type: 'delete-tree', treeId: 'tree-1' },
      { type: 'assign-tree-topic', treeId: 'tree-1', topicId: null },
    ]

    for (const mutation of mutations) {
      expect(mutationSchema.safeParse(mutation).success).toBe(true)
    }
  })

  it('rejects invalid mutation payloads', () => {
    for (const mutation of [
      { type: 'create-topic', name: '   ' },
      { type: 'rate-review', questionId: 'rq-1', rating: 'easy' },
      { type: 'assign-tree-topic', treeId: 'tree-1' },
      { type: 'delete-tree', treeId: '   ' },
      { type: 'append-answer', nodeId: 'node-1', baseAnswerVersionId: 'answer-1' },
      { type: 'save-blind-test', items: [] },
      { type: 'unknown' },
    ]) {
      expect(mutationSchema.safeParse(mutation).success).toBe(false)
    }
  })

  it('uses the 分类名称 label for empty topic names', () => {
    const results = [
      topicSchema.safeParse({
        id: 'topic-1',
        name: '   ',
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
      mutationSchema.safeParse({ type: 'create-topic', name: '   ' }),
      mutationSchema.safeParse({ type: 'rename-topic', topicId: 'topic-1', name: '   ' }),
    ]

    for (const result of results) {
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.message)).toContain('分类名称不能为空。')
      }
    }
  })

  it('has a fixture question matching the question schema', () => {
    expect(makeReviewQuestion().question.trim().length).toBeGreaterThan(0)
  })
})

describe('toValidationIssues', () => {
  it('prefixes issue paths with the given base path', () => {
    const parsed = commitRequestSchema.safeParse({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: 'Mars/Olympus',
      mutation: { type: 'create-topic', name: '主题' },
    })

    expect(parsed.success).toBe(false)
    if (parsed.success) {
      return
    }
    const issues = toValidationIssues(parsed.error, 'request')

    expect(issues).toEqual([
      {
        path: 'request.timeZone',
        message: expect.stringContaining('IANA'),
      },
    ])
  })

  it('localizes built-in Zod messages into Chinese', () => {
    const parsed = answerDraftSchema.safeParse({
      markdown: '正文。',
      concepts: ['概念'],
      suggestedQuestions: [],
    })

    expect(parsed.success).toBe(false)
    if (parsed.success) {
      return
    }
    const issues = toValidationIssues(parsed.error)

    expect(issues[0]?.path).toBe('concepts[0]')
    expect(issues[0]?.message).toBe('概念「概念」未出现在回答可见文本中。')
  })
})
