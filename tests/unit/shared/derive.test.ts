import { describe, expect, it } from 'vitest'
import {
  UNDERSTANDING_STATES,
  UNRESOLVED_UNDERSTANDING_STATES,
  createEmptyLearningData,
  deriveBlindTestResult,
  deriveDueQuestions,
  deriveGlobalSummary,
  deriveLatestBlindTest,
  deriveReviewQueue,
  deriveTreeSummary,
  deriveUnresolvedNodes,
  getNodeTrail,
  groupReviewRecordsByQuestion,
  sortBlindTestsNewestFirst,
  type LearningData,
  type ReviewQuestion,
} from '../../../src/shared'
import {
  TODAY,
  createRichData,
  makeAnswerVersion,
  makeNode,
  makeReviewQuestion,
} from '../support/fixtures'

function withReviewQuestions(questions: ReviewQuestion[]): LearningData {
  return { ...createRichData(), reviewQuestions: questions }
}

const SORTED_QUESTIONS: ReviewQuestion[] = [
  makeReviewQuestion({
    id: 'rq-4',
    dueOn: '2026-01-11',
    createdAt: '2026-01-01T00:00:00.000Z',
  }),
  makeReviewQuestion({
    id: 'rq-0002',
    dueOn: '2026-01-10',
    createdAt: '2026-01-09T04:00:00.000Z',
  }),
  makeReviewQuestion({
    id: 'rq-0006',
    dueOn: '2026-01-10',
    createdAt: '2026-01-08T04:00:00.000Z',
  }),
  makeReviewQuestion({
    id: 'rq-1',
    dueOn: '2026-01-08',
    createdAt: '2026-01-09T00:00:00.000Z',
  }),
  makeReviewQuestion({
    id: 'rq-0005',
    dueOn: '2026-01-10',
    createdAt: '2026-01-08T04:00:00.000Z',
  }),
  makeReviewQuestion({
    id: 'rq-3',
    dueOn: '2026-01-09',
    createdAt: '2026-01-09T00:00:00.000Z',
  }),
]

describe('deriveTreeSummary', () => {
  it('counts nodes, unresolved nodes, review questions and due questions per tree', () => {
    const summaries = deriveTreeSummary(createRichData(), TODAY)

    expect(summaries).toEqual([
      {
        treeId: 'tree-1',
        rootNodeId: 'node-1',
        rootQuestion: 'TCP 如何保证可靠传输？',
        nodeCount: 4,
        unresolvedCount: 2,
        reviewQuestionCount: 3,
        dueCount: 2,
      },
      {
        treeId: 'tree-2',
        rootNodeId: 'node-5',
        rootQuestion: 'B+ 树为什么适合范围查询？',
        nodeCount: 1,
        unresolvedCount: 1,
        reviewQuestionCount: 1,
        dueCount: 1,
      },
    ])
  })

  it('keeps the order of data.trees', () => {
    const data = createRichData()
    const reversed: LearningData = { ...data, trees: [...data.trees].reverse() }

    expect(deriveTreeSummary(reversed, TODAY).map((summary) => summary.treeId)).toEqual([
      'tree-2',
      'tree-1',
    ])
  })

  it('moves due counts with today including the boundary day', () => {
    const before = deriveTreeSummary(createRichData(), '2026-01-08')
    const onBoundary = deriveTreeSummary(createRichData(), '2026-01-09')
    const future = deriveTreeSummary(createRichData(), '2026-01-22')

    expect(before[0]?.dueCount).toBe(0)
    expect(onBoundary[0]?.dueCount).toBe(1)
    expect(future[0]?.dueCount).toBe(3)
    expect(future[1]?.dueCount).toBe(1)
  })

  it('returns no summaries for empty data', () => {
    expect(deriveTreeSummary(createEmptyLearningData(), TODAY)).toEqual([])
  })
})

describe('deriveGlobalSummary', () => {
  it('counts nodes and questions globally rather than by tree', () => {
    expect(deriveGlobalSummary(createRichData(), TODAY)).toEqual({
      treeCount: 2,
      nodeCount: 5,
      unresolvedCount: 3,
      reviewQuestionCount: 4,
      dueCount: 3,
    })
  })

  it('does not change counts when a tree is reassigned to another topic', () => {
    const data = createRichData()
    const reassigned: LearningData = {
      ...data,
      trees: data.trees.map((tree) => ({ ...tree, topicId: 'topic-1' })),
    }

    expect(deriveGlobalSummary(reassigned, TODAY)).toEqual(
      deriveGlobalSummary(data, TODAY),
    )
  })

  it('includes questions due exactly today and excludes later ones', () => {
    expect(deriveGlobalSummary(createRichData(), '2026-01-09').dueCount).toBe(1)
    expect(deriveGlobalSummary(createRichData(), '2026-01-21').dueCount).toBe(3)
    expect(deriveGlobalSummary(createRichData(), '2026-01-22').dueCount).toBe(4)
  })

  it('returns zero counts for empty data', () => {
    expect(deriveGlobalSummary(createEmptyLearningData(), TODAY)).toEqual({
      treeCount: 0,
      nodeCount: 0,
      unresolvedCount: 0,
      reviewQuestionCount: 0,
      dueCount: 0,
    })
  })
})

describe('deriveUnresolvedNodes', () => {
  it('returns not_understood and deferred nodes by createdAt descending then id ascending', () => {
    const data = createRichData()
    data.nodes.push(
      makeNode({
        id: 'node-0',
        treeId: 'tree-1',
        understanding: 'deferred',
        question: '同刻的未解问题？',
        answers: [makeAnswerVersion({ id: 'answer-x' })],
        activeAnswerVersionId: 'answer-x',
        createdAt: '2026-01-04T00:00:00.000Z',
      }),
    )

    expect(deriveUnresolvedNodes(data).map((node) => node.id)).toEqual([
      'node-0',
      'node-4',
      'node-3',
      'node-5',
    ])
  })

  it('excludes answered and understood nodes', () => {
    const ids = deriveUnresolvedNodes(createRichData()).map((node) => node.id)

    expect(ids).not.toContain('node-1')
    expect(ids).not.toContain('node-2')
  })

  it('does not reorder the source node array', () => {
    const data = createRichData()
    const before = data.nodes.map((node) => node.id)

    deriveUnresolvedNodes(data)

    expect(data.nodes.map((node) => node.id)).toEqual(before)
  })

  it('uses the shared unresolved state constant for every understanding state', () => {
    expect(UNRESOLVED_UNDERSTANDING_STATES).toEqual(['not_understood', 'deferred'])
    const knownStates = new Set<string>(UNDERSTANDING_STATES)
    for (const state of UNRESOLVED_UNDERSTANDING_STATES) {
      expect(knownStates.has(state)).toBe(true)
    }

    const data = createRichData()
    data.nodes.forEach((node, index) => {
      node.understanding = UNDERSTANDING_STATES[index % UNDERSTANDING_STATES.length]!
    })
    const unresolved = new Set<string>(['not_understood', 'deferred'])
    const expectedIds = data.nodes
      .filter((node) => unresolved.has(node.understanding))
      .map((node) => node.id)
      .sort()

    expect(deriveUnresolvedNodes(data).map((node) => node.id).sort()).toEqual(expectedIds)
    expect(expectedIds.length).toBeGreaterThan(0)
    expect(expectedIds.length).toBeLessThan(data.nodes.length)
  })
})

describe('deriveDueQuestions', () => {
  it('sorts due questions by dueOn, createdAt and id ascending', () => {
    const data = withReviewQuestions(SORTED_QUESTIONS)

    expect(deriveDueQuestions(data, '2026-01-10').map((question) => question.id)).toEqual([
      'rq-1',
      'rq-3',
      'rq-0005',
      'rq-0006',
      'rq-0002',
    ])
  })

  it('returns an empty list when no question is due', () => {
    expect(deriveDueQuestions(createRichData(), '2026-01-01')).toEqual([])
  })

  it('does not reorder the source question array', () => {
    const data = withReviewQuestions(SORTED_QUESTIONS)
    const before = data.reviewQuestions.map((question) => question.id)

    deriveDueQuestions(data, '2026-01-10')

    expect(data.reviewQuestions.map((question) => question.id)).toEqual(before)
  })
})

describe('deriveReviewQueue', () => {
  it('returns every question sorted by dueOn, createdAt and id', () => {
    const data = withReviewQuestions(SORTED_QUESTIONS)

    expect(deriveReviewQueue(data).map((question) => question.id)).toEqual([
      'rq-1',
      'rq-3',
      'rq-0005',
      'rq-0006',
      'rq-0002',
      'rq-4',
    ])
  })

  it('returns a new array and leaves the source order unchanged', () => {
    const data = withReviewQuestions(SORTED_QUESTIONS)
    const before = data.reviewQuestions.map((question) => question.id)
    const queue = deriveReviewQueue(data)

    expect(queue).not.toBe(data.reviewQuestions)
    expect(data.reviewQuestions.map((question) => question.id)).toEqual(before)
  })
})

describe('groupReviewRecordsByQuestion', () => {
  it('includes every question and keeps records in append order', () => {
    const groups = groupReviewRecordsByQuestion(createRichData())

    expect(groups.get('rq-2')?.map((record) => record.id)).toEqual(['rr-1'])
    expect(groups.get('rq-3')?.map((record) => record.id)).toEqual(['rr-2', 'rr-3'])
    expect(groups.get('rq-1')).toEqual([])
    expect(groups.get('rq-4')).toEqual([])
  })

  it('groups records of an unknown question for orphan detection', () => {
    const data = createRichData()
    data.reviewRecords.push({
      id: 'rr-orphan',
      reviewQuestionId: 'rq-orphan',
      rating: 'mastered',
      reviewedAt: '2026-01-10T04:00:00.000Z',
      reviewedOn: '2026-01-10',
      previousDueOn: '2026-01-10',
      dueOn: '2026-01-17',
      previousIntervalDays: 1,
      intervalDays: 7,
    })

    const groups = groupReviewRecordsByQuestion(data)

    expect(groups.get('rq-orphan')?.map((record) => record.id)).toEqual(['rr-orphan'])
  })
})

describe('deriveBlindTestResult', () => {
  it('derives counts and incorrect question ids from items', () => {
    expect(deriveBlindTestResult(createRichData().blindTests[0]!)).toEqual({
      blindTestId: 'bt-1',
      createdAt: '2026-01-09T05:00:00.000Z',
      totalCount: 3,
      correctCount: 2,
      incorrectCount: 1,
      incorrectQuestionIds: ['rq-2'],
    })
  })

  it('keeps incorrect question ids in item order', () => {
    expect(deriveBlindTestResult(createRichData().blindTests[1]!)).toEqual({
      blindTestId: 'bt-2',
      createdAt: '2026-01-10T01:00:00.000Z',
      totalCount: 3,
      correctCount: 1,
      incorrectCount: 2,
      incorrectQuestionIds: ['rq-1', 'rq-4'],
    })
  })
})

describe('deriveLatestBlindTest', () => {
  it('uses the newest blind test record by completion time as the latest result', () => {
    expect(deriveLatestBlindTest(createRichData())?.blindTestId).toBe('bt-2')
  })

  it('does not depend on the stored array order', () => {
    const data = createRichData()
    data.blindTests.reverse()

    expect(deriveLatestBlindTest(data)?.blindTestId).toBe('bt-2')
    expect(deriveLatestBlindTest(data)?.correctCount).toBe(1)
  })

  it('returns null when no blind test exists', () => {
    expect(deriveLatestBlindTest(createEmptyLearningData())).toBeNull()
  })
})

describe('sortBlindTestsNewestFirst', () => {
  it('orders by completion time and breaks ties by the later appended record', () => {
    const data = createRichData()
    data.blindTests[0]!.createdAt = data.blindTests[1]!.createdAt

    expect(sortBlindTestsNewestFirst(data.blindTests).map((record) => record.id)).toEqual([
      'bt-2',
      'bt-1',
    ])
    expect(
      sortBlindTestsNewestFirst([...data.blindTests].reverse()).map((record) => record.id),
    ).toEqual(['bt-1', 'bt-2'])
  })
})

describe('getNodeTrail', () => {
  it('returns the path from the root to the given node', () => {
    expect(
      getNodeTrail(createRichData(), 'node-4').map((node) => node.id),
    ).toEqual(['node-1', 'node-2', 'node-4'])
  })
})
