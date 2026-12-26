import { describe, expect, it } from 'vitest'
import {
  applyMutation,
  createEmptyLearningData,
  type LearningData,
  type LearningSnapshot,
  type Mutation,
  type MutationContext,
} from '../../../../src/shared'
import { reconcileMutation } from '../../../../src/client/controller/write-reconciliation'
import {
  FLOW_SPEC,
  SHANGHAI,
  TODAY,
  createRichData,
  deepFreeze,
  makeAnswerVersion,
  makeContext,
} from '../../support/fixtures'

const baseData = createRichData()

function makeApplyContext(): MutationContext {
  let nextId = 0
  return makeContext({ ids: () => `new-id-${(nextId += 1)}` })
}

function snapshot(data: LearningData, revision = 1): LearningSnapshot {
  return { revision, today: TODAY, timeZone: SHANGHAI, data }
}

function answer(markdown: string) {
  return { markdown, concepts: [], suggestedQuestions: [] }
}

const CASES: { name: string; mutation: () => Mutation }[] = [
  {
    name: 'create-root',
    mutation: () => ({
      type: 'create-root',
      question: '  新根问题  ',
      answer: answer('根回答。'),
    }),
  },
  {
    name: 'create-follow-up',
    mutation: () => ({
      type: 'create-follow-up',
      parentNodeId: 'node-1',
      anchor: { answerVersionId: 'answer-1', origin: 'selection', quote: '序列号' },
      question: '  追问问题  ',
      answer: answer('追问回答。'),
    }),
  },
  {
    name: 'append-answer',
    mutation: () => ({
      type: 'append-answer',
      nodeId: 'node-1',
      baseAnswerVersionId: 'answer-1',
      answer: answer('新的解释。'),
    }),
  },
  {
    name: 'set-understanding',
    mutation: () => ({
      type: 'set-understanding',
      nodeId: 'node-1',
      understanding: 'understood',
    }),
  },
  {
    name: 'append-summary',
    mutation: () => ({
      type: 'append-summary',
      nodeId: 'node-2',
      baseAnswerVersionId: 'answer-2',
      text: '  新的摘要  ',
    }),
  },
  {
    name: 'save-retell',
    mutation: () => ({
      type: 'save-retell',
      nodeId: 'node-1',
      answerVersionId: 'answer-1',
      explanation: '  我的复述  ',
      evaluation: {
        verdict: 'correct',
        basis: '说明完整。',
        issues: [],
        insufficientEvidence: false,
      },
    }),
  },
  {
    name: 'save-diagram',
    mutation: () => ({
      type: 'save-diagram',
      nodeId: 'node-1',
      answerVersionId: 'answer-1',
      focus: null,
      spec: structuredClone(FLOW_SPEC),
    }),
  },
  {
    name: 'create-review-question',
    mutation: () => ({
      type: 'create-review-question',
      nodeId: 'node-1',
      answerVersionId: 'answer-1',
      question: '  新的复习问题？  ',
      referenceAnswer: '  新的参考答案。  ',
      explanation: '',
    }),
  },
  {
    name: 'rate-review',
    mutation: () => ({
      type: 'rate-review',
      questionId: 'rq-1',
      rating: 'partially_mastered',
    }),
  },
  {
    name: 'save-blind-test',
    mutation: () => ({
      type: 'save-blind-test',
      items: [
        { questionId: 'rq-1', correct: true },
        { questionId: 'rq-2', correct: false },
        { questionId: 'rq-4', correct: true },
      ],
    }),
  },
  {
    name: 'create-topic',
    mutation: () => ({ type: 'create-topic', name: '  新分类  ' }),
  },
  {
    name: 'rename-topic',
    mutation: () => ({ type: 'rename-topic', topicId: 'topic-1', name: '  网络进阶  ' }),
  },
  {
    name: 'delete-topic',
    mutation: () => ({ type: 'delete-topic', topicId: 'topic-1' }),
  },
  {
    name: 'delete-tree',
    mutation: () => ({ type: 'delete-tree', treeId: 'tree-2' }),
  },
  {
    name: 'assign-tree-topic',
    mutation: () => ({ type: 'assign-tree-topic', treeId: 'tree-2', topicId: 'topic-1' }),
  },
]

describe('reconcileMutation', () => {
  it.each(CASES)('confirms the applied result for $name', ({ mutation }) => {
    const action = mutation()
    const baseline = deepFreeze(snapshot(baseData))
    const outcome = applyMutation(baseData, action, makeApplyContext())
    const after = deepFreeze(snapshot(outcome.data, 2))

    expect(reconcileMutation(baseline, after, action)).toEqual({
      applied: true,
      result: outcome.result,
    })
  })

  it.each(CASES)('reports not applied when the snapshot did not change for $name', ({ mutation }) => {
    const action = mutation()
    const baseline = deepFreeze(snapshot(baseData))

    expect(reconcileMutation(baseline, baseline, action)).toEqual({
      applied: false,
      result: {},
    })
  })

  it('accepts whitespace differences in a new root question', () => {
    const mutation: Mutation = {
      type: 'create-root',
      question: '  新根问题  ',
      answer: answer('根回答。'),
    }
    const outcome = applyMutation(baseData, mutation, makeApplyContext())
    const rootNode = outcome.data.nodes.find((node) => node.id === outcome.result.nodeId)
    expect(rootNode).toBeDefined()
    const after = snapshot({
      ...outcome.data,
      nodes: outcome.data.nodes.map((node) =>
        node.id === outcome.result.nodeId
          ? { ...node, question: `\n${node.question}\t` }
          : node,
      ),
    })

    expect(reconcileMutation(snapshot(baseData), after, mutation)).toMatchObject({
      applied: true,
      result: { nodeId: outcome.result.nodeId },
    })
  })

  it('requires every anchor field to match for create-follow-up', () => {
    const mutation: Mutation = {
      type: 'create-follow-up',
      parentNodeId: 'node-1',
      anchor: {
        answerVersionId: 'answer-1',
        origin: 'selection',
        quote: '序列号',
        contextBefore: '通过',
        contextAfter: '与确认应答',
      },
      question: '带上下文的追问？',
      answer: answer('追问回答。'),
    }
    const outcome = applyMutation(baseData, mutation, makeApplyContext())
    const nodeId = outcome.result.nodeId
    const matching = snapshot(outcome.data, 2)
    expect(reconcileMutation(snapshot(baseData), matching, mutation)).toEqual({
      applied: true,
      result: outcome.result,
    })

    const changedAnchor = snapshot(
      {
        ...outcome.data,
        nodes: outcome.data.nodes.map((node) =>
          node.id === nodeId && node.anchor !== null
            ? { ...node, anchor: { ...node.anchor, contextAfter: '不同的上下文' } }
            : node,
        ),
      },
      2,
    )
    expect(reconcileMutation(snapshot(baseData), changedAnchor, mutation)).toEqual({
      applied: false,
      result: {},
    })
  })

  it('does not treat an old matching reexplanation as newly applied', () => {
    const oldReexplanation = makeAnswerVersion({
      id: 'old-reexplanation',
      kind: 'reexplanation',
      markdown: '已经存在的解释。',
    })
    const baselineData: LearningData = {
      ...baseData,
      nodes: baseData.nodes.map((node) =>
        node.id === 'node-1'
          ? {
              ...node,
              answers: [...node.answers, oldReexplanation],
              activeAnswerVersionId: oldReexplanation.id,
            }
          : node,
      ),
    }
    const mutation: Mutation = {
      type: 'append-answer',
      nodeId: 'node-1',
      baseAnswerVersionId: 'old-reexplanation',
      answer: answer('已经存在的解释。'),
    }
    const baseline = snapshot(baselineData)

    expect(reconcileMutation(baseline, baseline, mutation)).toEqual({
      applied: false,
      result: {},
    })
  })

  it('does not confirm a delete-tree when the tree was already absent from the baseline', () => {
    const mutation: Mutation = { type: 'delete-tree', treeId: 'tree-2' }
    const baseline = snapshot({
      ...baseData,
      trees: baseData.trees.filter((tree) => tree.id !== 'tree-2'),
    })

    expect(reconcileMutation(baseline, baseline, mutation)).toEqual({
      applied: false,
      result: {},
    })
  })

  it('requires the saved blind test items to keep their exact order', () => {
    const mutation: Mutation = {
      type: 'save-blind-test',
      items: [
        { questionId: 'rq-1', correct: true },
        { questionId: 'rq-2', correct: false },
        { questionId: 'rq-4', correct: true },
      ],
    }
    const outcome = applyMutation(baseData, mutation, makeApplyContext())
    const blindTestId = outcome.result.blindTestId
    expect(blindTestId).toBeDefined()
    const reordered = snapshot(
      {
        ...outcome.data,
        blindTests: outcome.data.blindTests.map((record) =>
          record.id === blindTestId
            ? { ...record, items: [...record.items].reverse() }
            : record,
        ),
      },
      2,
    )

    expect(reconcileMutation(snapshot(baseData), reordered, mutation)).toEqual({
      applied: false,
      result: {},
    })
  })

  it('accepts an applied root creation when no baseline snapshot is available', () => {
    const mutation: Mutation = {
      type: 'create-root',
      question: '无基准的根问题',
      answer: answer('无基准回答。'),
    }
    const outcome = applyMutation(createEmptyLearningData(), mutation, makeApplyContext())

    expect(reconcileMutation(null, snapshot(outcome.data), mutation)).toEqual({
      applied: true,
      result: outcome.result,
    })
  })
})
