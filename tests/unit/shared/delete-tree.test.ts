import { describe, expect, it } from 'vitest'
import {
  DATA_BUDGET_BYTES,
  applyMutation,
  canonicalJsonStringify,
  measureLearningDataBytes,
  validateLearningData,
  type LearningData,
  type Mutation,
  type MutationContext,
} from '../../../src/shared'
import {
  createIds,
  createRichData,
  deepFreeze,
  expectDomainError,
  makeContext,
  makeReviewQuestion,
} from '../support/fixtures'

function apply(
  data: LearningData,
  mutation: Mutation,
  ids: string[] = [],
  overrides: Partial<MutationContext> = {},
) {
  return applyMutation(data, mutation, makeContext({ ids: createIds(...ids), ...overrides }))
}

function dataWithCascadeFixtures(): LearningData {
  const data = createRichData()
  data.reviewQuestions[3] = {
    ...data.reviewQuestions[3]!,
    dueOn: '2026-01-11',
    lastRating: 'not_mastered',
    lastReviewedAt: '2026-01-10T04:00:00.000Z',
  }
  data.reviewRecords.push({
    id: 'rr-4',
    reviewQuestionId: 'rq-4',
    rating: 'not_mastered',
    reviewedAt: '2026-01-10T04:00:00.000Z',
    reviewedOn: '2026-01-10',
    previousDueOn: '2026-01-10',
    dueOn: '2026-01-11',
    previousIntervalDays: 1,
    intervalDays: 1,
  })
  data.reviewQuestions.push(
    makeReviewQuestion({
      id: 'rq-5',
      sourceNodeId: 'node-5',
      sourceAnswerVersionId: 'answer-5',
      question: '树二问题五？',
      referenceAnswer: '答案五。',
      dueOn: '2026-01-10',
      createdAt: '2026-01-09T04:00:00.000Z',
    }),
    makeReviewQuestion({
      id: 'rq-6',
      sourceNodeId: 'node-5',
      sourceAnswerVersionId: 'answer-5',
      question: '树二问题六？',
      referenceAnswer: '答案六。',
      dueOn: '2026-01-10',
      createdAt: '2026-01-09T05:00:00.000Z',
    }),
  )
  data.blindTests.push({
    id: 'bt-3',
    items: [
      { questionId: 'rq-4', correct: true },
      { questionId: 'rq-5', correct: false },
      { questionId: 'rq-6', correct: true },
    ],
    createdAt: '2026-01-10T05:00:00.000Z',
  })
  return data
}

describe('applyMutation delete-tree', () => {
  it('cascades the tree, its nodes and review data, removing partial blind tests and keeping unrelated records', () => {
    const original = dataWithCascadeFixtures()
    expect(validateLearningData(original)).toEqual({ ok: true, issues: [] })
    const frozen = deepFreeze(original)
    const before = canonicalJsonStringify(frozen)

    const outcome = apply(frozen, { type: 'delete-tree', treeId: 'tree-1' })

    expect(canonicalJsonStringify(frozen)).toBe(before)
    expect(outcome.result).toEqual({ treeId: 'tree-1' })
    expect(outcome.data.topics).toEqual(original.topics)
    expect(outcome.data.trees.map((tree) => tree.id)).toEqual(['tree-2'])
    expect(outcome.data.nodes.map((node) => node.id)).toEqual(['node-5'])
    expect(outcome.data.reviewQuestions.map((question) => question.id)).toEqual([
      'rq-4',
      'rq-5',
      'rq-6',
    ])
    expect(outcome.data.reviewRecords.map((record) => record.id)).toEqual(['rr-4'])
    expect(outcome.data.blindTests.map((blindTest) => blindTest.id)).toEqual(['bt-3'])
    expect(outcome.data.blindTests[0]?.items.map((item) => item.questionId)).toEqual([
      'rq-4',
      'rq-5',
      'rq-6',
    ])
    expect(validateLearningData(outcome.data)).toEqual({ ok: true, issues: [] })
  })

  it('rejects an unknown tree with the existing NOT_FOUND error', () => {
    const error = expectDomainError(
      () => apply(createRichData(), { type: 'delete-tree', treeId: 'tree-missing' }),
      'NOT_FOUND',
    )

    expect(error.message).toBe('未找到对应的学习脉络。')
    expect(error.details).toEqual({ treeId: 'tree-missing' })
  })

  it('rejects a deletion when the remaining data still exceeds the 8 MiB budget', () => {
    const data = createRichData()
    data.reviewQuestions[3]!.explanation = 'a'.repeat(DATA_BUDGET_BYTES + 1)

    const error = expectDomainError(
      () => apply(data, { type: 'delete-tree', treeId: 'tree-1' }),
      'PAYLOAD_TOO_LARGE',
    )

    expect(error.message).toContain('超过')
  })

  it('succeeds when the deleted tree contains the data that exceeded the 8 MiB budget', () => {
    const data = createRichData()
    data.nodes[1]!.question = 'a'.repeat(DATA_BUDGET_BYTES + 1024)
    expect(measureLearningDataBytes(data)).toBeGreaterThan(DATA_BUDGET_BYTES)

    const outcome = apply(data, { type: 'delete-tree', treeId: 'tree-1' })

    expect(outcome.data.nodes.map((node) => node.id)).toEqual(['node-5'])
    expect(measureLearningDataBytes(outcome.data)).toBeLessThan(DATA_BUDGET_BYTES)
    expect(validateLearningData(outcome.data)).toEqual({ ok: true, issues: [] })
  })
})
