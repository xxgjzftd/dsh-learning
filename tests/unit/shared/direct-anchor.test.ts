import { describe, expect, it } from 'vitest'
import {
  applyMutation,
  generateRequestSchema,
  mutationSchema,
  toValidationIssues,
  validateLearningData,
  type Anchor,
  type GenerateRequest,
  type LearningData,
  type Mutation,
} from '../../../src/shared'
import {
  createIds,
  createRichData,
  expectDomainError,
  makeContext,
  makeDraft,
} from '../support/fixtures'

const DIRECT_ANCHOR: Anchor = {
  answerVersionId: 'answer-1',
  origin: 'direct',
  quote: '',
}

function mutationIssues(value: unknown) {
  const parsed = mutationSchema.safeParse(value)
  return parsed.success ? null : toValidationIssues(parsed.error)
}

function requestIssues(value: unknown) {
  const parsed = generateRequestSchema.safeParse(value)
  return parsed.success ? null : toValidationIssues(parsed.error)
}

function directFollowUpMutation(anchor: Anchor): Mutation {
  return {
    type: 'create-follow-up',
    parentNodeId: 'node-1',
    anchor,
    question: '直接追问？',
    answer: makeDraft(),
  }
}

function directFollowUpRequest(anchor: Anchor): GenerateRequest {
  return {
    expectedRevision: 0,
    task: 'answer-followup',
    input: { parentNodeId: 'node-1', anchor, question: '直接追问？' },
  }
}

function directAnchorData(anchor: Anchor = DIRECT_ANCHOR): LearningData {
  const data = createRichData()
  data.nodes[1]!.anchor = anchor
  return data
}

function dataWithOldActiveAnswer(): LearningData {
  const data = createRichData()
  data.nodes[0]!.answers.push({
    ...data.nodes[0]!.answers[0]!,
    id: 'answer-6',
    kind: 'reexplanation',
    createdAt: '2026-01-06T00:00:00.000Z',
  })
  data.nodes[0]!.activeAnswerVersionId = 'answer-6'
  return data
}

describe('direct anchor schema', () => {
  it('accepts direct anchors only with an empty quote', () => {
    expect(DIRECT_ANCHOR.quote).toBe('')
    expect(mutationIssues(directFollowUpMutation(DIRECT_ANCHOR))).toBeNull()
    expect(requestIssues(directFollowUpRequest(DIRECT_ANCHOR))).toBeNull()
  })

  it.each(['序列号', '　 ', ' '])(
    'rejects a direct anchor with a non-empty or whitespace quote: %j',
    (quote) => {
      const anchor: Anchor = { ...DIRECT_ANCHOR, quote }

      expect(mutationIssues(directFollowUpMutation(anchor))).toEqual([
        { path: 'anchor.quote', message: '直接追问不带引文。' },
      ])
      expect(requestIssues(directFollowUpRequest(anchor))).toEqual([
        { path: 'input.anchor.quote', message: '直接追问不带引文。' },
      ])
      expect(validateLearningData(directAnchorData(anchor)).issues).toEqual([
        { path: 'nodes[1].anchor.quote', message: '直接追问不带引文。' },
      ])
    },
  )

  it.each([
    {
      name: 'contextBefore',
      context: { contextBefore: '前文' },
      expected: [
        { path: 'anchor.contextBefore', message: '直接追问不保存上下文。' },
      ],
    },
    {
      name: 'contextAfter',
      context: { contextAfter: '后文' },
      expected: [
        { path: 'anchor.contextAfter', message: '直接追问不保存上下文。' },
      ],
    },
    {
      name: 'both context fields',
      context: { contextBefore: '', contextAfter: '' },
      expected: [
        { path: 'anchor.contextBefore', message: '直接追问不保存上下文。' },
        { path: 'anchor.contextAfter', message: '直接追问不保存上下文。' },
      ],
    },
  ])('rejects direct anchors that carry $name', ({ context, expected }) => {
    const anchor = { ...DIRECT_ANCHOR, ...context }

    expect(mutationIssues(directFollowUpMutation(anchor))).toEqual(expected)
  })

  it.each(['selection', 'concept'] as const)(
    'keeps %s anchors rejecting an empty quote with the original message and path',
    (origin) => {
      const anchor: Anchor = {
        answerVersionId: 'answer-1',
        origin,
        quote: '   ',
      }

      expect(mutationIssues(directFollowUpMutation(anchor))).toEqual([
        { path: 'anchor.quote', message: '引文不能为空。' },
      ])
    },
  )
})

describe('direct anchor validation', () => {
  it('accepts a direct anchor on a non-root node', () => {
    expect(validateLearningData(directAnchorData())).toEqual({
      ok: true,
      issues: [],
    })
  })

  it('keeps accepting a direct anchor that references the parent answer version it was created against', () => {
    const data = dataWithOldActiveAnswer()
    data.nodes[1]!.anchor = DIRECT_ANCHOR

    expect(validateLearningData(data)).toEqual({ ok: true, issues: [] })
  })

  it('rejects direct anchors whose answer version is missing or belongs to another node', () => {
    const missing = directAnchorData({
      ...DIRECT_ANCHOR,
      answerVersionId: 'answer-missing',
    })
    const otherNode = directAnchorData({
      ...DIRECT_ANCHOR,
      answerVersionId: 'answer-5',
    })

    expect(validateLearningData(missing).issues).toEqual([
      {
        path: 'nodes[1].anchor.answerVersionId',
        message: '锚点引用的回答版本不存在。',
      },
    ])
    expect(validateLearningData(otherNode).issues).toEqual([
      {
        path: 'nodes[1].anchor.answerVersionId',
        message: '锚点必须引用父节点的一个回答版本。',
      },
    ])
  })

  it('applies direct-anchor schema restrictions to stored data', () => {
    expect(
      validateLearningData(
        directAnchorData({ ...DIRECT_ANCHOR, contextAfter: '后文' }),
      ).issues,
    ).toEqual([
      { path: 'nodes[1].anchor.contextAfter', message: '直接追问不保存上下文。' },
    ])
  })
})

describe('direct anchor mutations', () => {
  it('creates a child node with the direct anchor and no quote validation', () => {
    const data = createRichData()
    const outcome = applyMutation(
      data,
      directFollowUpMutation(DIRECT_ANCHOR),
      makeContext({ ids: createIds('node-direct', 'answer-direct') }),
    )

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-direct',
      answerVersionId: 'answer-direct',
    })
    expect(outcome.data.nodes[5]).toMatchObject({
      id: 'node-direct',
      treeId: 'tree-1',
      parentId: 'node-1',
      anchor: DIRECT_ANCHOR,
      question: '直接追问？',
    })
    expect(validateLearningData(outcome.data)).toEqual({
      ok: true,
      issues: [],
    })
    expect(data.nodes).toHaveLength(5)
  })

  it('rejects a direct anchor that points to an old or non-active parent answer', () => {
    const data = dataWithOldActiveAnswer()
    const error = expectDomainError(
      () =>
        applyMutation(
          data,
          directFollowUpMutation({ ...DIRECT_ANCHOR, answerVersionId: 'answer-1' }),
          makeContext({ ids: createIds('node-new', 'answer-new') }),
        ),
      'PRECONDITION_FAILED',
    )

    expect(error.message).toBe('锚点必须引用父节点当前的活动回答，请刷新后重试。')
  })

  it('rejects a direct anchor carrying a quote as BAD_REQUEST before creating any IDs', () => {
    const error = expectDomainError(
      () =>
        applyMutation(
          createRichData(),
          directFollowUpMutation({ ...DIRECT_ANCHOR, quote: '序列号' }),
          makeContext({ ids: createIds('node-new', 'answer-new') }),
        ),
      'BAD_REQUEST',
    )

    expect(error.message).toBe('变更内容无效。')
    expect(error.details?.issues).toEqual([
      { path: 'anchor.quote', message: '直接追问不带引文。' },
    ])
  })
})
