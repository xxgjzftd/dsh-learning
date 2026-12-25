import { expect } from 'vitest'
import {
  LearningDomainError,
  createEmptyLearningData,
  type AnswerDraft,
  type AnswerVersion,
  type ComparisonDiagramSpec,
  type ConceptMapDiagramSpec,
  type FlowDiagramSpec,
  type LearningData,
  type LearningNode,
  type MutationContext,
  type ReviewQuestion,
  type SequenceDiagramSpec,
  type StateMachineDiagramSpec,
} from '../../../src/shared'

export const NOW = '2026-01-10T04:00:00.000Z'
export const TODAY = '2026-01-10'
export const SHANGHAI = 'Asia/Shanghai'
export const LOS_ANGELES = 'America/Los_Angeles'
export const EARLIER_NOW = '2026-01-08T04:00:00.000Z'

/** 构造依次返回给定 ID 的 ID 来源。 */
export function createIds(...ids: string[]): () => string {
  const queue = [...ids]
  return () => {
    const next = queue.shift()
    if (next === undefined) {
      throw new Error('ID 队列已耗尽。')
    }
    return next
  }
}

/** 构造固定时刻、固定时区与固定 ID 序列的归约上下文。 */
export function makeContext(overrides: Partial<MutationContext> = {}): MutationContext {
  return {
    timeZone: SHANGHAI,
    now: NOW,
    today: TODAY,
    ids: createIds('generated-id'),
    ...overrides,
  }
}

/** 递归冻结对象，用于确认归约不修改任何输入层级。 */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const nested of Object.values(value as Record<string, unknown>)) {
      deepFreeze(nested)
    }
  }
  return value
}

/** 断言调用抛出指定错误码的领域错误并返回该错误。 */
export function expectDomainError(run: () => unknown, code: string): LearningDomainError {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(LearningDomainError)
    const domainError = error as LearningDomainError
    expect(domainError.code).toBe(code)
    return domainError
  }
  throw new Error(`预期抛出 ${code} 领域错误，但调用成功返回。`)
}

export function makeDraft(overrides: Partial<AnswerDraft> = {}): AnswerDraft {
  return {
    markdown: '序列号用于标识字节流，确认应答用于确认接收。',
    concepts: ['序列号', '确认应答'],
    suggestedQuestions: ['序列号如何回绕？'],
    ...overrides,
  }
}

export function makeAnswerVersion(overrides: Partial<AnswerVersion> = {}): AnswerVersion {
  return {
    id: 'answer-generic',
    kind: 'initial',
    markdown: '默认回答正文。',
    concepts: [],
    suggestedQuestions: [],
    diagrams: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function makeNode(overrides: Partial<LearningNode> = {}): LearningNode {
  return {
    id: 'node-generic',
    treeId: 'tree-generic',
    parentId: null,
    anchor: null,
    question: '默认问题？',
    understanding: 'answered',
    answers: [makeAnswerVersion()],
    activeAnswerVersionId: 'answer-generic',
    supplements: [],
    retell: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function makeReviewQuestion(overrides: Partial<ReviewQuestion> = {}): ReviewQuestion {
  return {
    id: 'rq-generic',
    sourceNodeId: 'node-generic',
    sourceAnswerVersionId: 'answer-generic',
    question: '默认复习问题？',
    referenceAnswer: '默认参考答案。',
    explanation: '',
    diagramIds: [],
    intervalDays: 1,
    dueOn: '2026-01-10',
    lastRating: null,
    lastReviewedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export const COMPARISON_SPEC: ComparisonDiagramSpec = {
  kind: 'comparison',
  title: '三种握手对比',
  description: '对比 TCP 与 UDP 的连接建立方式。',
  sourceQuotes: ['三次握手建立连接'],
  columns: ['协议', '是否连接'],
  rows: [
    { label: 'TCP', cells: ['三次握手', '面向连接'] },
    { label: 'UDP', cells: ['无握手', '无连接'] },
  ],
}

export const FLOW_SPEC: FlowDiagramSpec = {
  kind: 'flow',
  title: '确认应答流程',
  description: '发送方与接收方交换数据与确认。',
  sourceQuotes: ['确认应答'],
  startId: 'send',
  nodes: [
    { id: 'send', label: '发送数据' },
    { id: 'ack', label: '接收确认' },
  ],
  edges: [{ id: 'edge-1', from: 'send', to: 'ack', label: '确认应答' }],
}

export const STATE_MACHINE_SPEC: StateMachineDiagramSpec = {
  kind: 'state_machine',
  title: '握手状态迁移',
  description: '连接从建立到关闭的状态变化。',
  sourceQuotes: ['三次握手建立连接'],
  initialStateId: 'closed',
  finalStateIds: ['established'],
  states: [
    { id: 'closed', label: '关闭' },
    { id: 'established', label: '已建立连接' },
  ],
  transitions: [{ id: 't-1', from: 'closed', to: 'established', label: '三次握手' }],
}

export const SEQUENCE_SPEC: SequenceDiagramSpec = {
  kind: 'sequence',
  title: '三次握手时序',
  description: '客户端与服务端交换报文。',
  sourceQuotes: ['三次握手建立连接'],
  participants: [
    { id: 'client', label: '客户端' },
    { id: 'server', label: '服务端' },
  ],
  messages: [
    { id: 'm-1', from: 'client', to: 'server', label: 'SYN' },
    { id: 'm-2', from: 'server', to: 'client', label: 'SYN 与 ACK' },
  ],
}

export const CONCEPT_MAP_SPEC: ConceptMapDiagramSpec = {
  kind: 'concept_map',
  title: '可靠传输概念',
  description: '序列号与确认应答共同保证可靠传输。',
  sourceQuotes: ['序列号', '确认应答'],
  nodes: [
    { id: 'seq', label: '序列号' },
    { id: 'ack', label: '确认应答' },
  ],
  relations: [{ id: 'r-1', from: 'seq', to: 'ack', label: '触发' }],
}

/**
 * 固定学习数据夹具。
 *
 * tree-1 含 node-1 根节点与 node-2、node-3、node-4 三个后代。tree-2 含 node-5。
 * 未解节点为 node-3、node-4、node-5。2026-01-10 到期的复习问题为 rq-1、rq-2、rq-4。
 */
export function createRichData(): LearningData {
  return {
    topics: [{ id: 'topic-1', name: '网络基础', createdAt: '2026-01-01T00:00:00.000Z' }],
    trees: [
      {
        id: 'tree-1',
        topicId: 'topic-1',
        rootNodeId: 'node-1',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'tree-2',
        topicId: null,
        rootNodeId: 'node-5',
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ],
    nodes: [
      {
        id: 'node-1',
        treeId: 'tree-1',
        parentId: null,
        anchor: null,
        question: 'TCP 如何保证可靠传输？',
        understanding: 'answered',
        answers: [
          {
            id: 'answer-1',
            kind: 'initial',
            markdown: 'TCP 通过序列号与确认应答保证可靠传输。三次握手建立连接。',
            concepts: ['序列号', '确认应答'],
            suggestedQuestions: ['序列号如何回绕？'],
            diagrams: [],
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        activeAnswerVersionId: 'answer-1',
        supplements: [],
        retell: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'node-2',
        treeId: 'tree-1',
        parentId: 'node-1',
        anchor: {
          answerVersionId: 'answer-1',
          origin: 'selection',
          quote: '序列号',
          contextBefore: '通过',
          contextAfter: '与确认应答',
        },
        question: '序列号如何回绕？',
        understanding: 'understood',
        answers: [
          {
            id: 'answer-2',
            kind: 'initial',
            markdown: '序列号是 32 位字段，按 2^32 取模回绕。',
            concepts: ['序列号'],
            suggestedQuestions: [],
            diagrams: [],
            createdAt: '2026-01-02T00:00:00.000Z',
          },
        ],
        activeAnswerVersionId: 'answer-2',
        supplements: [
          {
            id: 'supp-1',
            sourceNodeId: 'node-4',
            sourceAnswerVersionId: 'answer-4',
            text: '窗口大小决定吞吐量。',
            createdAt: '2026-01-05T00:00:00.000Z',
          },
        ],
        retell: null,
        createdAt: '2026-01-02T00:00:00.000Z',
      },
      {
        id: 'node-3',
        treeId: 'tree-1',
        parentId: 'node-1',
        anchor: {
          answerVersionId: 'answer-1',
          origin: 'concept',
          quote: '确认应答',
        },
        question: '确认应答有什么用？',
        understanding: 'not_understood',
        answers: [
          {
            id: 'answer-3',
            kind: 'initial',
            markdown: '确认应答表明接收方已收到数据，确认号是 32 位。',
            concepts: ['确认应答'],
            suggestedQuestions: [],
            diagrams: [
              {
                id: 'diagram-1',
                focus: null,
                spec: structuredClone(FLOW_SPEC),
                createdAt: '2026-01-03T00:00:00.000Z',
              },
            ],
            createdAt: '2026-01-03T00:00:00.000Z',
          },
        ],
        activeAnswerVersionId: 'answer-3',
        supplements: [],
        retell: null,
        createdAt: '2026-01-03T00:00:00.000Z',
      },
      {
        id: 'node-4',
        treeId: 'tree-1',
        parentId: 'node-2',
        anchor: {
          answerVersionId: 'answer-2',
          origin: 'selection',
          quote: '32 位字段',
        },
        question: '为什么序号是 32 位？',
        understanding: 'not_understood',
        answers: [
          {
            id: 'answer-4',
            kind: 'initial',
            markdown: '32 位字段提供约 4 GB 的序号空间。',
            concepts: ['序号空间'],
            suggestedQuestions: [],
            diagrams: [],
            createdAt: '2026-01-04T00:00:00.000Z',
          },
        ],
        activeAnswerVersionId: 'answer-4',
        supplements: [],
        retell: {
          id: 'retell-1',
          answerVersionId: 'answer-4',
          explanation: '因为字段宽度固定。',
          verdict: 'partially_correct',
          basis: '提到了宽度但没有说明空间。',
          issues: [{ kind: 'omission', detail: '没有说明 2^32 的原因。' }],
          insufficientEvidence: false,
          createdAt: '2026-01-05T00:00:00.000Z',
        },
        createdAt: '2026-01-04T00:00:00.000Z',
      },
      {
        id: 'node-5',
        treeId: 'tree-2',
        parentId: null,
        anchor: null,
        question: 'B+ 树为什么适合范围查询？',
        understanding: 'deferred',
        answers: [
          {
            id: 'answer-5',
            kind: 'initial',
            markdown: 'B+ 树的叶子节点按顺序相连。范围查询只需扫描叶子链表。',
            concepts: ['叶子节点'],
            suggestedQuestions: [],
            diagrams: [],
            createdAt: '2026-01-02T00:00:00.000Z',
          },
        ],
        activeAnswerVersionId: 'answer-5',
        supplements: [],
        retell: null,
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ],
    reviewQuestions: [
      {
        id: 'rq-1',
        sourceNodeId: 'node-1',
        sourceAnswerVersionId: 'answer-1',
        question: 'TCP 如何保证可靠传输？',
        referenceAnswer: '序列号与确认应答。',
        explanation: '两者配合完成可靠传输。',
        diagramIds: [],
        intervalDays: 1,
        dueOn: '2026-01-09',
        lastRating: null,
        lastReviewedAt: null,
        createdAt: '2026-01-07T04:00:00.000Z',
      },
      {
        id: 'rq-2',
        sourceNodeId: 'node-3',
        sourceAnswerVersionId: 'answer-3',
        question: '确认应答有什么用？',
        referenceAnswer: '表明接收方已收到数据。',
        explanation: '确认号是 32 位。',
        diagramIds: ['diagram-1'],
        intervalDays: 1,
        dueOn: '2026-01-10',
        lastRating: 'not_mastered',
        lastReviewedAt: '2026-01-09T04:00:00.000Z',
        createdAt: '2026-01-08T04:00:00.000Z',
      },
      {
        id: 'rq-3',
        sourceNodeId: 'node-4',
        sourceAnswerVersionId: 'answer-4',
        question: '序号空间有多大？',
        referenceAnswer: '约 4 GB。',
        explanation: '32 位字段可表示约 4 GB 的序号空间。',
        diagramIds: [],
        intervalDays: 14,
        dueOn: '2026-01-22',
        lastRating: 'mastered',
        lastReviewedAt: '2026-01-08T04:00:00.000Z',
        createdAt: '2026-01-01T04:00:00.000Z',
      },
      {
        id: 'rq-4',
        sourceNodeId: 'node-5',
        sourceAnswerVersionId: 'answer-5',
        question: 'B+ 树为什么适合范围查询？',
        referenceAnswer: '叶子节点按顺序相连。',
        explanation: '只需扫描叶子链表。',
        diagramIds: [],
        intervalDays: 1,
        dueOn: '2026-01-10',
        lastRating: null,
        lastReviewedAt: null,
        createdAt: '2026-01-09T04:00:00.000Z',
      },
    ],
    reviewRecords: [
      {
        id: 'rr-1',
        reviewQuestionId: 'rq-2',
        rating: 'not_mastered',
        reviewedAt: '2026-01-09T04:00:00.000Z',
        reviewedOn: '2026-01-09',
        previousDueOn: '2026-01-09',
        dueOn: '2026-01-10',
        previousIntervalDays: 1,
        intervalDays: 1,
      },
      {
        id: 'rr-2',
        reviewQuestionId: 'rq-3',
        rating: 'mastered',
        reviewedAt: '2026-01-01T04:00:00.000Z',
        reviewedOn: '2026-01-01',
        previousDueOn: '2026-01-01',
        dueOn: '2026-01-08',
        previousIntervalDays: 1,
        intervalDays: 7,
      },
      {
        id: 'rr-3',
        reviewQuestionId: 'rq-3',
        rating: 'mastered',
        reviewedAt: '2026-01-08T04:00:00.000Z',
        reviewedOn: '2026-01-08',
        previousDueOn: '2026-01-08',
        dueOn: '2026-01-22',
        previousIntervalDays: 7,
        intervalDays: 14,
      },
    ],
    blindTests: [
      {
        id: 'bt-1',
        items: [
          { questionId: 'rq-1', correct: true },
          { questionId: 'rq-2', correct: false },
          { questionId: 'rq-3', correct: true },
        ],
        createdAt: '2026-01-09T05:00:00.000Z',
      },
      {
        id: 'bt-2',
        items: [
          { questionId: 'rq-1', correct: false },
          { questionId: 'rq-2', correct: true },
          { questionId: 'rq-4', correct: false },
        ],
        createdAt: '2026-01-10T01:00:00.000Z',
      },
    ],
  }
}

export function createEmptyData(): LearningData {
  return createEmptyLearningData()
}
