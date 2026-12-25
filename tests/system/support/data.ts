import type {
  Anchor,
  AnswerVersion,
  BlindTestRecord,
  DiagramRecord,
  InquiryTree,
  LearningData,
  LearningNode,
  ReviewQuestion,
  ReviewRecord,
  ReviewRating,
  SupplementRecord,
  Topic,
  UnderstandingState,
} from '../../../src/shared'
import type { DiagramSpec } from '../../../src/shared/diagram'

/** 固定测试时区与时刻。 */
export const SHANGHAI = 'Asia/Shanghai'
export const LOS_ANGELES = 'America/Los_Angeles'
export const NOW = '2026-01-10T04:00:00.000Z'
export const TODAY = '2026-01-10'

/** 空学习数据。 */
export function emptyData(): LearningData {
  return {
    topics: [],
    trees: [],
    nodes: [],
    reviewQuestions: [],
    reviewRecords: [],
    blindTests: [],
  }
}

/** 构造回答版本。未给出的概念与建议追问为空数组。 */
export function answer(
  id: string,
  markdown: string,
  extras: Partial<Omit<AnswerVersion, 'id' | 'markdown'>> = {},
): AnswerVersion {
  return {
    id,
    kind: 'initial',
    markdown,
    concepts: [],
    suggestedQuestions: [],
    diagrams: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...extras,
  }
}

/** 图示记录。 */
export function diagramRecord(
  id: string,
  spec: DiagramSpec,
  focus: DiagramRecord['focus'] = null,
  createdAt = '2026-01-02T00:00:00.000Z',
): DiagramRecord {
  return { id, focus, spec, createdAt }
}

/** 构造节点。默认归属 `tree-1`、根节点、已解答、活动回答为第一个回答。 */
export function makeNode(input: {
  id: string
  question: string
  treeId?: string
  parentId?: string | null
  anchor?: Anchor | null
  understanding?: UnderstandingState
  answers: AnswerVersion[]
  activeAnswerVersionId?: string
  supplements?: SupplementRecord[]
  retell?: LearningNode['retell']
  createdAt?: string
}): LearningNode {
  const answers = input.answers
  return {
    id: input.id,
    treeId: input.treeId ?? 'tree-1',
    parentId: input.parentId ?? null,
    anchor: input.anchor ?? null,
    question: input.question,
    understanding: input.understanding ?? 'answered',
    answers,
    activeAnswerVersionId: input.activeAnswerVersionId ?? answers[0]?.id ?? '',
    supplements: input.supplements ?? [],
    retell: input.retell ?? null,
    createdAt: input.createdAt ?? '2026-01-01T00:00:00.000Z',
  }
}

/** 构造追问树。 */
export function makeTree(
  id: string,
  rootNodeId: string,
  topicId: string | null = null,
  createdAt = '2026-01-01T00:00:00.000Z',
): InquiryTree {
  return { id, topicId, rootNodeId, createdAt }
}

/** 构造主题。 */
export function makeTopic(
  id: string,
  name: string,
  createdAt = '2026-01-01T00:00:00.000Z',
): Topic {
  return { id, name, createdAt }
}

/** 构造复习问题。默认无图示、初始间隔 1 天、2026-01-10 到期。 */
export function makeQuestion(input: {
  id: string
  sourceNodeId: string
  sourceAnswerVersionId: string
  question: string
  referenceAnswer?: string
  explanation?: string
  diagramIds?: string[]
  intervalDays?: number
  dueOn?: string
  lastRating?: ReviewRating | null
  lastReviewedAt?: string | null
  createdAt?: string
}): ReviewQuestion {
  return {
    id: input.id,
    sourceNodeId: input.sourceNodeId,
    sourceAnswerVersionId: input.sourceAnswerVersionId,
    question: input.question,
    referenceAnswer: input.referenceAnswer ?? '参考答案。',
    explanation: input.explanation ?? '',
    diagramIds: input.diagramIds ?? [],
    intervalDays: input.intervalDays ?? 1,
    dueOn: input.dueOn ?? TODAY,
    lastRating: input.lastRating ?? null,
    lastReviewedAt: input.lastReviewedAt ?? null,
    createdAt: input.createdAt ?? '2026-01-08T04:00:00.000Z',
  }
}

/** 构造复习记录。 */
export function makeRecord(input: {
  id: string
  reviewQuestionId: string
  rating: ReviewRating
  reviewedAt?: string
  reviewedOn: string
  previousDueOn?: string
  dueOn: string
  previousIntervalDays?: number
  intervalDays: number
}): ReviewRecord {
  return {
    id: input.id,
    reviewQuestionId: input.reviewQuestionId,
    rating: input.rating,
    reviewedAt: input.reviewedAt ?? `${input.reviewedOn}T04:00:00.000Z`,
    reviewedOn: input.reviewedOn,
    previousDueOn: input.previousDueOn ?? input.reviewedOn,
    dueOn: input.dueOn,
    previousIntervalDays: input.previousIntervalDays ?? 1,
    intervalDays: input.intervalDays,
  }
}

/** 构造盲测记录。 */
export function makeBlindTest(
  id: string,
  items: Array<{ questionId: string; correct: boolean }>,
  createdAt = '2026-01-09T05:00:00.000Z',
): BlindTestRecord {
  return { id, items, createdAt }
}

/** 按顺序把主题、追问树、节点、复习问题等组装为学习数据。 */
export function dataOf(parts: Partial<LearningData>): LearningData {
  return {
    topics: parts.topics ?? [],
    trees: parts.trees ?? [],
    nodes: parts.nodes ?? [],
    reviewQuestions: parts.reviewQuestions ?? [],
    reviewRecords: parts.reviewRecords ?? [],
    blindTests: parts.blindTests ?? [],
  }
}
