import type { GENERATION_TASKS } from "./constants";
import type {
  Anchor,
  AnswerDraft,
  BlindTestItem,
  DateKey,
  DiagramFocus,
  DiagramGenerationResult,
  LearningSnapshot,
  MutationResult,
  RetellEvaluation,
  ReviewRating,
  UnderstandingState,
} from "./types";
import type { DiagramSpec } from "./diagram";

/**
 * 共享接口协议：变更、生成任务与请求。
 *
 * 请求体字段与架构中的 Host 路由一致；成功与失败响应的包络由 Host 与 Client 直接处理。
 */

/** 生成任务名称。 */
export type GenerationTask = (typeof GENERATION_TASKS)[number];

/** 生成任务输入。 */
interface AnswerInitialInput {
  question: string;
}

/** 生成追问回答的输入。 */
interface AnswerFollowupInput {
  parentNodeId: string;
  anchor: Anchor;
  question: string;
}

/** 生成重新解释回答的输入。 */
interface AnswerReexplainInput {
  nodeId: string;
  baseAnswerVersionId: string;
}

/** 生成图示的输入。 */
interface DiagramGenerationInput {
  nodeId: string;
  answerVersionId: string;
  focus?: DiagramFocus | null;
}

/** 生成复述评判的输入。 */
interface RetellEvaluateInput {
  nodeId: string;
  answerVersionId: string;
  explanation: string;
}

/** 生成摘要草稿的输入。 */
interface SummaryDraftInput {
  nodeId: string;
  baseAnswerVersionId: string;
}

/** 生成复习问题草稿的输入。 */
interface ReviewDraftInput {
  nodeId: string;
  sourceAnswerVersionId: string;
}

/** 摘要草稿。 */
export interface SummaryDraft {
  text: string;
}

/** 复习问题草稿。 */
export interface ReviewDraft {
  question: string;
  referenceAnswer: string;
  explanation: string;
}

/** 全部生成任务的返回联合。具体任务与返回类型的对应见 `GenerationTaskContract`。 */
export type GenerationResult =
  | AnswerDraft
  | DiagramGenerationResult
  | RetellEvaluation
  | SummaryDraft
  | ReviewDraft;

/** 生成任务与输入、结果的对应表。 */
interface GenerationTaskContract {
  "answer-initial": { input: AnswerInitialInput; result: AnswerDraft };
  "answer-followup": { input: AnswerFollowupInput; result: AnswerDraft };
  "answer-reexplain": { input: AnswerReexplainInput; result: AnswerDraft };
  diagram: { input: DiagramGenerationInput; result: DiagramGenerationResult };
  "retell-evaluate": { input: RetellEvaluateInput; result: RetellEvaluation };
  "summary-draft": { input: SummaryDraftInput; result: SummaryDraft };
  "review-draft": { input: ReviewDraftInput; result: ReviewDraft };
}

/** 指定生成任务的输入类型。 */
export type GenerationInputFor<T extends GenerationTask> =
  GenerationTaskContract[T]["input"];

/** 指定生成任务的结果类型。 */
export type GenerationResultFor<T extends GenerationTask> =
  GenerationTaskContract[T]["result"];

/** 生成请求。`task` 与 `input` 按任务配对。 */
export type GenerateRequest = {
  [T in GenerationTask]: {
    expectedRevision: number;
    task: T;
    input: GenerationTaskContract[T]["input"];
  };
}[GenerationTask];

/** 生成响应数据。 */
export interface GenerateData {
  baseRevision: number;
  result: GenerationResult;
}

/** 指定任务的成功生成响应数据。 */
export type GenerateDataFor<T extends GenerationTask> = {
  baseRevision: number;
  result: GenerationResultFor<T>;
};

/** `create-root` 变更。创建学习脉络、根节点与首个回答版本。 */
interface CreateRootMutation {
  type: "create-root";
  question: string;
  answer: AnswerDraft;
}

/** `create-follow-up` 变更。以父节点活动回答的锚点创建子节点与首个回答版本；锚点可为 direct。 */
interface CreateFollowUpMutation {
  type: "create-follow-up";
  parentNodeId: string;
  anchor: Anchor;
  question: string;
  answer: AnswerDraft;
}

/** `append-answer` 变更。追加重新解释版本并设为活动版本。 */
interface AppendAnswerMutation {
  type: "append-answer";
  nodeId: string;
  baseAnswerVersionId: string;
  answer: AnswerDraft;
}

/** `set-understanding` 变更。 */
interface SetUnderstandingMutation {
  type: "set-understanding";
  nodeId: string;
  understanding: UnderstandingState;
}

/** `append-summary` 变更。`nodeId` 为已理解的来源子节点，摘要追加至其父节点。 */
interface AppendSummaryMutation {
  type: "append-summary";
  nodeId: string;
  baseAnswerVersionId: string;
  text: string;
}

/** `save-retell` 变更。保存最近一次复述记录。 */
interface SaveRetellMutation {
  type: "save-retell";
  nodeId: string;
  answerVersionId: string;
  explanation: string;
  evaluation: RetellEvaluation;
}

/** `save-diagram` 变更。追加图示至活动回答版本。 */
interface SaveDiagramMutation {
  type: "save-diagram";
  nodeId: string;
  answerVersionId: string;
  focus?: DiagramFocus | null;
  spec: DiagramSpec;
}

/** `create-review-question` 变更。冻结来源回答版本与图示集合，初始次日起到期。 */
interface CreateReviewQuestionMutation {
  type: "create-review-question";
  nodeId: string;
  answerVersionId: string;
  question: string;
  referenceAnswer: string;
  explanation: string;
}

/** `rate-review` 变更。评分到期问题并追加复习记录。 */
interface RateReviewMutation {
  type: "rate-review";
  questionId: string;
  rating: ReviewRating;
}

/** `save-blind-test` 变更。追加已完成的盲测记录。 */
interface SaveBlindTestMutation {
  type: "save-blind-test";
  items: BlindTestItem[];
}

/** `create-topic` 变更。 */
interface CreateTopicMutation {
  type: "create-topic";
  name: string;
}

/** `rename-topic` 变更。 */
interface RenameTopicMutation {
  type: "rename-topic";
  topicId: string;
  name: string;
}

/** `delete-topic` 变更。移除分类并清空相关学习脉络的归类。 */
interface DeleteTopicMutation {
  type: "delete-topic";
  topicId: string;
}

/** `delete-tree` 变更。移除学习脉络及其节点、回答、复习问题、复习记录与相关盲测。 */
interface DeleteTreeMutation {
  type: "delete-tree";
  treeId: string;
}

/** `assign-tree-topic` 变更。`topicId` 为 `null` 时取消归类。 */
interface AssignTreeTopicMutation {
  type: "assign-tree-topic";
  treeId: string;
  topicId: string | null;
}

/** 全部提交变更的判别联合，以 `type` 区分。 */
export type Mutation =
  | CreateRootMutation
  | CreateFollowUpMutation
  | AppendAnswerMutation
  | SetUnderstandingMutation
  | AppendSummaryMutation
  | SaveRetellMutation
  | SaveDiagramMutation
  | CreateReviewQuestionMutation
  | RateReviewMutation
  | SaveBlindTestMutation
  | CreateTopicMutation
  | RenameTopicMutation
  | DeleteTopicMutation
  | DeleteTreeMutation
  | AssignTreeTopicMutation;

/** ID 来源。每次调用返回一个当前数据中不存在的新 ID。 */
export type IdSource = () => string;

/**
 * 纯归约上下文。
 *
 * `now` 决定本次新建记录的时刻，统一规范化为 UTC ISO 8601。`today` 为 `now` 在 `timeZone`
 * 下的本地日历日，由调用方计算并保证一致。`timeZone` 必须是有效 IANA 名称。
 */
export interface MutationContext {
  timeZone: string;
  now: Date | string;
  today: DateKey;
  ids: IdSource;
}

/** 提交请求。 */
export interface CommitRequest {
  expectedRevision: number;
  requestId: string;
  timeZone: string;
  mutation: Mutation;
}

/** 提交成功响应数据。 */
export interface CommitData {
  snapshot: LearningSnapshot;
  result: MutationResult;
}

/** 导入成功响应数据。 */
export interface ImportData {
  snapshot: LearningSnapshot;
}
