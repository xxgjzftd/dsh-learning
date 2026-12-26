import type {
  ANCHOR_ORIGINS,
  ANSWER_KINDS,
  RETELL_ISSUE_KINDS,
  RETELL_VERDICTS,
  REVIEW_RATINGS,
  UNDERSTANDING_STATES,
} from "./constants";
import type { DiagramSpec } from "./diagram";

/**
 * 共享领域实体、输入输出与校验结果类型。
 *
 * 本模块只含类型声明，可被 Client、Host 与测试直接引用。持久化字段、可空字段与数组顺序
 * 与数据模型一致。
 */

/** 本地日历日，格式为 `YYYY-MM-DD`。 */
export type DateKey = string;

/** UTC 时刻，ISO 8601 格式，以 `Z` 结尾。 */
export type UtcInstant = string;

/** 节点理解状态。 */
export type UnderstandingState = (typeof UNDERSTANDING_STATES)[number];

/** 回答版本类型。 */
export type AnswerKind = (typeof ANSWER_KINDS)[number];

/** 锚点来源。 */
export type AnchorOrigin = (typeof ANCHOR_ORIGINS)[number];

/** 复述评判结论。 */
export type RetellVerdict = (typeof RETELL_VERDICTS)[number];

/** 复述问题或遗漏类型。 */
export type RetellIssueKind = (typeof RETELL_ISSUE_KINDS)[number];

/** 复习评分。 */
export type ReviewRating = (typeof REVIEW_RATINGS)[number];

/** 校验问题。`path` 为数据中的字段路径，`message` 为可读中文说明。 */
export interface ValidationIssue {
  path: string;
  message: string;
}

/** 校验结果。`ok` 等价于 `issues` 为空。 */
export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
}

/** 分类。 */
export interface Topic {
  id: string;
  /** 去除首尾空白后非空。 */
  name: string;
  createdAt: UtcInstant;
}

/** 学习脉络。 */
export interface InquiryTree {
  id: string;
  /** 为空表示未分类。 */
  topicId: string | null;
  /** 本条学习脉络唯一根节点的 ID。 */
  rootNodeId: string;
  createdAt: UtcInstant;
}

/** 锚点。保存输入原文，不保存 DOM 偏移。 */
export interface Anchor {
  /** 父节点的回答版本 ID，创建时必须是父节点的活动回答。 */
  answerVersionId: string;
  origin: AnchorOrigin;
  /** 输入原文。selection/concept 去除首尾空白后非空；direct 为空字符串。 */
  quote: string;
  /** selection/concept 可带上下文；direct 不保存上下文。 */
  contextBefore?: string;
  contextAfter?: string;
}

/** 复述评判的问题或遗漏。 */
interface RetellIssue {
  kind: RetellIssueKind;
  detail: string;
}

/** 复述评判结果。 */
export interface RetellEvaluation {
  verdict: RetellVerdict;
  basis: string;
  issues: RetellIssue[];
  insufficientEvidence: boolean;
}

/** 节点的最近一次复述记录。 */
export interface RetellRecord extends RetellEvaluation {
  id: string;
  answerVersionId: string;
  explanation: string;
  createdAt: UtcInstant;
}

/** 摘要回写记录，存于父节点的 `supplements`。 */
export interface SupplementRecord {
  id: string;
  /** 直接子节点 ID。 */
  sourceNodeId: string;
  /** 确认时来源节点的活动回答版本 ID。 */
  sourceAnswerVersionId: string;
  text: string;
  createdAt: UtcInstant;
}

/** 图示焦点。为空表示整段回答。 */
export interface DiagramFocus {
  /** 输入原文。规范化后必须出现在目标回答中。 */
  quote: string;
  contextBefore?: string;
  contextAfter?: string;
}

/** 归属于回答版本的图示记录。 */
export interface DiagramRecord {
  id: string;
  /** 为空表示整段回答。 */
  focus: DiagramFocus | null;
  spec: DiagramSpec;
  createdAt: UtcInstant;
}

/** 回答生成草稿，也是回答版本的可变内容。 */
export interface AnswerDraft {
  /** 非空 Markdown。 */
  markdown: string;
  /** 最多 3 条，去除首尾空白后非空、不重复，且出现在回答可见文本中。 */
  concepts: string[];
  /** 最多 3 条，去除首尾空白后非空、不重复。 */
  suggestedQuestions: string[];
}

/** 回答版本。创建后不可变。 */
export interface AnswerVersion extends AnswerDraft {
  id: string;
  kind: AnswerKind;
  /** 只保存属于该版本的图示。 */
  diagrams: DiagramRecord[];
  createdAt: UtcInstant;
}

/** 节点。 */
export interface LearningNode {
  id: string;
  treeId: string;
  /** 根节点为空。 */
  parentId: string | null;
  /** 根节点为空。非根节点必填并引用父节点回答版本；direct 锚点没有引文。 */
  anchor: Anchor | null;
  /** 去除首尾空白后非空。 */
  question: string;
  understanding: UnderstandingState;
  /** 至少一个回答版本，首个版本为 `initial`。 */
  answers: AnswerVersion[];
  /** 指向 `answers` 中的一个回答版本。 */
  activeAnswerVersionId: string;
  supplements: SupplementRecord[];
  /** 最多一条，允许为空。 */
  retell: RetellRecord | null;
  createdAt: UtcInstant;
}

/** 复习问题。 */
export interface ReviewQuestion {
  id: string;
  sourceNodeId: string;
  /** 创建时的活动回答版本 ID，之后不变。 */
  sourceAnswerVersionId: string;
  question: string;
  referenceAnswer: string;
  explanation: string;
  /** 创建时来源回答版本的全部图示 ID，之后不变。 */
  diagramIds: string[];
  intervalDays: number;
  dueOn: DateKey;
  /** 首次评分前为空。 */
  lastRating: ReviewRating | null;
  /** 首次评分前为空。 */
  lastReviewedAt: UtcInstant | null;
  createdAt: UtcInstant;
}

/** 一次复习评分记录。 */
export interface ReviewRecord {
  id: string;
  reviewQuestionId: string;
  rating: ReviewRating;
  reviewedAt: UtcInstant;
  reviewedOn: DateKey;
  previousDueOn: DateKey;
  dueOn: DateKey;
  previousIntervalDays: number;
  intervalDays: number;
}

/** 盲测中的一道题及自评结果。 */
export interface BlindTestItem {
  questionId: string;
  correct: boolean;
}

/** 已完成盲测记录。 */
export interface BlindTestRecord {
  id: string;
  /** 3 至 5 道，`questionId` 不重复且存在。 */
  items: BlindTestItem[];
  createdAt: UtcInstant;
}

/** 一次提交或导入的返回字段。字段按变更出现，未涉及的字段省略。 */
export interface MutationResult {
  treeId?: string;
  nodeId?: string;
  answerVersionId?: string;
  diagramId?: string;
  retellId?: string;
  supplementId?: string;
  reviewQuestionId?: string;
  reviewRecordId?: string;
  blindTestId?: string;
  /** `assign-tree-topic` 清空归类时为 `null`。 */
  topicId?: string | null;
  dueOn?: DateKey;
}

/** 已成功操作的幂等回执。 */
export interface AppliedRequest {
  requestId: string;
  /** 覆盖 `expectedRevision`、`timeZone` 与完整 mutation，或覆盖导入数据摘要。 */
  requestHash: string;
  /** 提交操作的结果。导入回执可为空对象。 */
  result: MutationResult;
  /** 本次操作写入后的数据版本。 */
  revision: number;
}

/** 持久化的学习数据。 */
export interface LearningData {
  topics: Topic[];
  trees: InquiryTree[];
  nodes: LearningNode[];
  reviewQuestions: ReviewQuestion[];
  reviewRecords: ReviewRecord[];
  blindTests: BlindTestRecord[];
}

/** 持久化的学习状态。 */
export interface LearningState {
  revision: number;
  data: LearningData;
  /** 最近 200 条成功操作回执，不进入快照与导出。 */
  recentRequests: AppliedRequest[];
}

/** 只读学习快照。 */
export interface LearningSnapshot {
  revision: number;
  data: LearningData;
  /** Host 时钟在请求时区下的本地日历日。 */
  today: DateKey;
  timeZone: string;
}

/** 校验图示引文与数值来源所需的上下文。 */
export interface DiagramValidationContext {
  /** 所属节点的问题原文。 */
  question: string;
  /** 目标回答版本的 Markdown。 */
  answerMarkdown: string;
  /** 焦点引文原文。为空表示整段回答。 */
  focusQuote?: string;
}

/** 生成任务结果中的图示或不可图示说明。 */
export type DiagramGenerationResult =
  | { applicable: false; reason: string }
  | { applicable: true; spec: DiagramSpec };
