import {
  deriveDueQuestions,
  deriveReviewQueue,
  deriveUnresolvedNodes,
  groupReviewRecordsByQuestion,
  sortBlindTestsNewestFirst,
} from '../shared/pure';
import type {
  Anchor,
  AnchorOrigin,
  AnswerVersion,
  DateKey,
  DiagramFocus,
  DiagramRecord,
  ErrorCode,
  GenerationTask,
  InquiryTree,
  LearningData,
  LearningNode,
  LearningSnapshot,
  Mutation,
  ReviewQuestion,
  ReviewRating,
  ReviewRecord,
  Topic,
  UnderstandingState,
  ValidationIssue,
} from '../shared/pure';

/**
 * Client 公开契约。视图、控制器与系统测试共用本文件的类型与只读选择器。
 *
 * 组件只接收 observable 选择器 hook、actions 与 locale 的 `t`，不接收 Cordis 上下文或
 * 整个控制器。选择器都接收 `LearningClientState`，返回稳定或纯派生的只读数据。
 */

/** 侧栏学习入口 id，同时作为 keyed `main` 的 key。 */
export const LEARNING_PANEL_ID = 'learning';

/** 学习词条命名空间。 */
export const LEARNING_LOCALE_NAMESPACE = 'learning';

/** 最后查看节点在 localStorage 中的版本化键。 */
export const LAST_VIEWED_NODE_STORAGE_KEY = 'dsh-learning.last-viewed-node.v1';

/** 页面工作区视图。 */
export type LearningView =
  | 'overview'
  | 'threads'
  | 'topics'
  | 'data'
  | 'node'
  | 'unresolved'
  | 'review-center'
  | 'review-session'
  | 'blind-select'
  | 'blind-session'
  | 'blind-result';

/** 学习脉络列表的分类筛选。 */
export type TopicFilter =
  | { kind: 'all' }
  | { kind: 'uncategorized' }
  | { kind: 'topic'; topicId: string };

/** 全部分类筛选值。 */
export const TOPIC_FILTER_ALL: TopicFilter = { kind: 'all' };

/** 未分类筛选值。 */
export const TOPIC_FILTER_UNCATEGORIZED: TopicFilter = { kind: 'uncategorized' };

/** Client 侧错误码，包含接口错误码与本地传输错误类别。 */
export type LearningProblemCode = ErrorCode | 'VALIDATION' | 'NETWORK' | 'INVALID_RESPONSE';

/** 可读错误描述。`message` 为中文，不含堆栈与提供方原文。 */
export interface LearningProblem {
  /** 可读中文说明。 */
  message: string;
  /** 稳定错误码，网络或响应格式错误时为本地类别。 */
  code?: LearningProblemCode;
  /** 是否可重试。 */
  retryable: boolean;
  /** 写入结果未知，必须先查询确认或沿用同一 requestId 重试。 */
  unknownOutcome?: boolean;
  /** 校验问题列表。 */
  issues?: readonly ValidationIssue[];
  /** 冲突时 Host 报告的最新 revision。 */
  currentRevision?: number;
}

/** 通用动作反馈，渲染为 live region。 */
export interface ActionFeedback {
  kind: 'info' | 'success' | 'error';
  message: string;
}

/** 当前进行的生成任务。 */
export interface GenerationState {
  task: GenerationTask;
  /** `running` 为模型请求中，`failed` 为可重试或不可重试失败。 */
  phase: 'running' | 'failed';
  /** 任务所属节点，根问题为 null。 */
  nodeId: string | null;
  /** 失败时的可读错误，运行中为 null。 */
  error: LearningProblem | null;
  /** 失败后是否提供重试。 */
  retryable: boolean;
}

/** 单一写队列的队首写入。 */
export interface WriteState {
  requestId: string;
  expectedRevision: number;
  mutation: Mutation;
  /** `saving` 为提交中，`failed` 为确认未写入，`unknown` 为结果未知。 */
  status: 'saving' | 'failed' | 'unknown';
  /** 失败原因，提交中为 null。 */
  error: LearningProblem | null;
}

/** 追问编辑器草稿，按节点保存，锚点属于草稿。 */
export interface FollowUpDraft {
  nodeId: string;
  anchor: Anchor;
  question: string;
  /** 本地必填校验提示。 */
  error: string | null;
}

/** 摘要草稿编辑器状态。 */
export interface SummaryDraftState {
  /** 来源子节点。 */
  nodeId: string;
  baseAnswerVersionId: string;
  text: string;
  error: string | null;
}

/** 复习问题草稿编辑器状态。 */
export interface ReviewDraftState {
  nodeId: string;
  answerVersionId: string;
  question: string;
  referenceAnswer: string;
  explanation: string;
  error: string | null;
}

/** 复述讲解会话。`completed` 前视图必须隐藏回答、图示、来源、补充区与旧复述记录。 */
export interface RetellSessionState {
  nodeId: string;
  answerVersionId: string;
  explanation: string;
  /** 最近一次复述保存成功后为 true。 */
  completed: boolean;
  error: string | null;
}

/** 到期复习会话。`revealed` 为 true 前只能渲染问题与作答控件。 */
export interface ReviewSessionState {
  questionId: string;
  answerText: string;
  cannotRecall: boolean;
  revealed: boolean;
  rating: ReviewRating | null;
  error: string | null;
}

/** 未完成或待保存的盲测会话。只保存题目 id、进度与自评布尔值。 */
export interface BlindTestSessionState {
  questionIds: readonly string[];
  /** 当前题目下标，全部完成后等于 questionIds.length。 */
  index: number;
  /** 已提交自评，与 questionIds 前缀一一对应。 */
  answers: readonly boolean[];
  /** 全部题目已自评完成。 */
  completed: boolean;
}

/** 分类创建编辑器。 */
export interface TopicDraftState {
  name: string;
  error: string | null;
}

/** 分类重命名编辑器。 */
export interface RenameTopicDraftState {
  topicId: string;
  name: string;
  error: string | null;
}

/** 图示不适用的说明。 */
export interface DiagramNotice {
  nodeId: string;
  reason: string;
}

/** 当前已加载快照的只读摘要，用于导入确认基准。 */
export interface DataSummary {
  revision: number;
  today: DateKey;
  topicCount: number;
  treeCount: number;
  nodeCount: number;
  reviewQuestionCount: number;
  dueCount: number;
  blindTestCount: number;
  /** 可直接展示的中文摘要。 */
  text: string;
}

/** 导入结果未知时查询确认得到的核对结果。 */
export interface ImportVerification {
  /** 查询到的最新学习数据摘要。 */
  summary: DataSummary;
  /** `unchanged` 表示数据版本仍为锁定基准，导入尚未生效。`changed` 表示数据已有更新，需人工核对。 */
  outcome: 'unchanged' | 'changed';
}

/** 导入确认弹窗锁定的基准。弹窗打开期间的刷新不改变这些字段。 */
export interface ImportConfirmation {
  expectedRevision: number;
  summary: DataSummary;
  fileName: string | null;
  /** 是否因版本冲突刷新后重新取得确认。 */
  reconfirmed: boolean;
  /** 冲突后的提示，展示在确认弹窗内。 */
  notice: string | null;
  /** 结果未知时查询确认得到的最新摘要，尚未查询时为 null。 */
  verification: ImportVerification | null;
}

/** 完成后因用户已离开上下文而保留的结果入口。 */
export interface CompletedResultNotice {
  task: GenerationTask;
  treeId: string | null;
  nodeId: string | null;
  answerVersionId: string | null;
  message: string;
}

/** 驱动 `useSyncExternalStore` 的 Client 状态。每次变化整体替换引用。 */
export interface LearningClientState {
  /** 最近一次成功查询、提交或导入的快照。 */
  snapshot: LearningSnapshot | null;
  /** 是否正在查询快照。保留已有快照，不阻塞内容。 */
  loading: boolean;
  /** 最近一次查询失败。 */
  loadError: LearningProblem | null;

  /** 当前工作区视图。 */
  view: LearningView;
  currentTreeId: string | null;
  currentNodeId: string | null;
  /** 正在查看的回答版本，null 表示跟随当前节点的活动回答。 */
  viewedAnswerVersionId: string | null;
  /** 折叠的节点 id 集合。当前节点祖先不在此集合中。 */
  collapsedNodeIds: ReadonlySet<string>;
  topicFilter: TopicFilter;

  /** 根问题输入草稿。 */
  rootQuestionDraft: string;
  rootQuestionError: string | null;

  /** 按节点保存的追问草稿。 */
  followUpDrafts: Readonly<Record<string, FollowUpDraft>>;
  /** 当前打开追问编辑器的节点，null 表示未打开。 */
  followUpEditorNodeId: string | null;

  /** 进行中或失败的生成任务。同一时刻至多一个。 */
  generation: GenerationState | null;
  /** 单一写队列的队首提交。 */
  write: WriteState | null;
  /** 排队但尚未开始的写入数量。 */
  queuedWriteCount: number;

  summaryDraft: SummaryDraftState | null;
  reviewDraft: ReviewDraftState | null;
  retellSession: RetellSessionState | null;
  /** 图示不适用的当前说明。 */
  diagramNotice: DiagramNotice | null;

  reviewSession: ReviewSessionState | null;

  /** 盲测选题集合，最多 5 道且不重复。 */
  blindSelection: readonly string[];
  blindSelectError: string | null;
  blindSession: BlindTestSessionState | null;

  topicDraft: TopicDraftState;
  renameTopicDraft: RenameTopicDraftState | null;
  /** 待确认删除的分类 id。 */
  deleteTopicConfirmId: string | null;

  /** 导入确认弹窗的锁定基准，null 表示弹窗关闭。 */
  importConfirm: ImportConfirmation | null;
  /** 确认导入后的准备或上传阶段。 */
  importing: boolean;
  /** 导入失败或冲突刷新失败的提示。 */
  importError: LearningProblem | null;
  exporting: boolean;

  /** 通用动作反馈。 */
  feedback: ActionFeedback | null;
  /** 已保存但因上下文变化未自动打开的结果入口。 */
  completedResult: CompletedResultNotice | null;
}

/** 根问题与追问提交时使用的锚点输入。 */
export interface FollowUpAnchorInput {
  /** 父节点，省略时为当前节点。 */
  nodeId?: string;
  /** 锚点来源。 */
  origin: AnchorOrigin;
  /** 选中文本或概念原文。 */
  quote: string;
  /** 来源回答版本，省略时为父节点活动回答。 */
  answerVersionId?: string;
  contextBefore?: string;
  contextAfter?: string;
}

/** 打开节点时的定位选项。 */
export interface OpenNodeOptions {
  /** 指定查看的历史回答版本，省略或 null 表示跟随活动回答。 */
  answerVersionId?: string | null;
}

/** 图示生成输入，省略节点时使用当前节点与活动回答版本。 */
export interface DiagramRequestOptions {
  nodeId?: string;
  answerVersionId?: string;
  /** 选中句焦点。省略或 null 表示整段回答。 */
  focus?: DiagramFocus | null;
}

/** 导入源。原始 ZIP 字节直接上传，不解析归档。 */
export type ImportSource = Blob | ArrayBuffer | Uint8Array;

/** 提交入口的选项。 */
export interface CommitOptions {
  /** 关联到某次生成结果的上下文，用于成功后自动打开或保留入口。 */
  context?: CommitContext;
}

/** 生成结果提交时的上下文，供自动打开与草稿清理使用。 */
export interface CommitContext {
  /** 产生该提交的生成任务。非生成写入可省略。 */
  task?: GenerationTask;
  /** 根问题、追问、重新解释等结果所属树与节点。 */
  treeId?: string | null;
  nodeId?: string | null;
  /** 生成时的父节点或目标节点。 */
  targetNodeId?: string | null;
  /** 生成时的问题或锚点，用于判断上下文是否仍一致。 */
  followUpDraft?: {
    nodeId: string;
    quote: string;
    origin: AnchorOrigin;
    question: string;
  };
  /** 复述保存时对应的讲解会话标识。 */
  retell?: { nodeId: string; answerVersionId: string; explanation: string };
  /** 摘要写入的目标父节点。 */
  summary?: { sourceNodeId: string; parentNodeId: string };
  /** 点击生成时所在节点。 */
  originNodeId?: string | null;
  /** 点击生成时所在的视图，用于判断完成时用户是否仍停留在原上下文。 */
  originView?: LearningView;
  /** 点击生成时所在的学习脉络。 */
  originTreeId?: string | null;
}

/** 视图接口。DSH `main` 注册的 `inject` 只提供 `hooks.learning` 与 `actions`。 */
export interface LearningPageProps {
  /** 由注入的 observable 源生成的切片选择器 hook，等价于 `useSyncExternalStore` 选择器。 */
  useLearning: LearningStateHook;
  /** 控制器公开动作。 */
  actions: LearningActions;
  /** DSH locale 注入的翻译函数。视图可忽略并使用中文文案。 */
  t?: LearningTranslate;
}

/** observable 选择器 hook 的形状。选择器必须是稳定纯函数。 */
export type LearningStateHook = <Selected>(
  selector: (state: LearningClientState) => Selected,
  equal?: (left: Selected, right: Selected) => boolean,
) => Selected;

/** DSH locale 翻译函数。 */
export type LearningTranslate = (key: string, params?: Record<string, unknown>) => string;

/** 可订阅状态源。`getSnapshot` 与 `getState` 返回同一引用。 */
export interface LearningStateSource {
  getState(): LearningClientState;
  getSnapshot(): LearningClientState;
  subscribe(listener: () => void): () => void;
}

/** 视图可调用的全部动作。未标注 Promise 的动作同步完成。 */
export interface LearningActions {
  /** 重新查询学习快照，返回最新快照。失败时保留旧快照。 */
  load(): Promise<LearningSnapshot | null>;
  /** 关闭通用动作反馈。 */
  dismissFeedback(): void;
  /** 关闭完成结果入口提示。 */
  dismissCompletedResult(): void;
  /** 打开完成结果入口指向的节点。 */
  openCompletedResult(): void;

  /** 打开学习脉络，读取上次查看节点，无记录或失效时回退根节点。 */
  openTree(treeId: string): void;
  /** 打开节点，可定位到历史回答版本。 */
  openNode(nodeId: string, options?: OpenNodeOptions): void;
  /** 显示学习总览。 */
  showOverview(): void;
  /** 显示学习脉络列表。 */
  showThreads(): void;
  /** 显示未解问题列表。 */
  showUnresolved(): void;
  /** 显示复习页。 */
  showReviewCenter(): void;
  /** 显示分类管理页。 */
  showTopics(): void;
  /** 显示数据管理页。 */
  showData(): void;
  /** 返回当前学习脉络根节点。 */
  returnToRoot(): void;
  /** 选择当前节点正在查看的回答版本，null 表示活动回答。 */
  selectAnswerVersion(answerVersionId: string | null): void;
  /** 折叠或展开节点分支。 */
  toggleNodeCollapsed(nodeId: string): void;
  /** 设置节点分支折叠状态。 */
  setNodeCollapsed(nodeId: string, collapsed: boolean): void;
  /** 设置学习脉络列表的分类筛选。 */
  setTopicFilter(filter: TopicFilter): void;

  /** 更新根问题草稿。 */
  setRootQuestionDraft(value: string): void;
  /** 提交根问题生成回答并自动保存、打开。 */
  submitRootQuestion(): Promise<void>;

  /** 选择文本或概念后打开追问编辑器。空锚点不打开。 */
  beginFollowUp(input: FollowUpAnchorInput): void;
  /** 重新打开当前节点已有的追问草稿。 */
  openFollowUpEditor(): void;
  /** 关闭追问编辑器但保留草稿。 */
  closeFollowUpEditor(): void;
  /** 丢弃节点追问草稿，省略时为当前节点。 */
  discardFollowUpDraft(nodeId?: string): void;
  /** 更新当前节点追问草稿的问题文本。 */
  setFollowUpQuestion(value: string): void;
  /** 将建议追问填入当前追问草稿，不提交。 */
  applySuggestedQuestion(text: string): void;
  /** 提交当前节点追问草稿生成回答并自动保存、打开子节点。 */
  submitFollowUp(): Promise<void>;

  /** 保存节点理解状态。 */
  setUnderstanding(nodeId: string, understanding: UnderstandingState): Promise<void>;
  /** 请求重新解释，成功后追加回答版本并打开。 */
  requestReexplain(nodeId?: string): Promise<void>;
  /** 请求图示解释，可带选中句焦点。 */
  requestDiagram(options?: DiagramRequestOptions): Promise<void>;
  /** 关闭图示不适用说明。 */
  dismissDiagramNotice(): void;
  /** 进入复述讲解模式。 */
  startRetell(nodeId?: string): void;
  /** 更新复述讲解输入。 */
  setRetellExplanation(text: string): void;
  /** 提交复述评判并自动保存最近记录。 */
  submitRetell(): Promise<void>;
  /** 退出复述讲解模式，保留未保存的讲解输入。 */
  closeRetell(): void;
  /** 请求摘要草稿。 */
  requestSummary(nodeId?: string): Promise<void>;
  /** 更新摘要草稿文本。 */
  setSummaryDraftText(text: string): void;
  /** 确认并保存摘要回写。 */
  confirmSummaryDraft(): Promise<void>;
  /** 取消摘要草稿。 */
  cancelSummaryDraft(): void;
  /** 请求复习问题草稿。 */
  requestReviewDraft(nodeId?: string): Promise<void>;
  /** 更新复习问题草稿的一个字段。 */
  setReviewDraftField(
    field: 'question' | 'referenceAnswer' | 'explanation',
    value: string,
  ): void;
  /** 确认并保存复习问题。 */
  confirmReviewDraft(): Promise<void>;
  /** 取消复习问题草稿。 */
  cancelReviewDraft(): void;

  /** 打开到期复习问题会话。 */
  openReviewQuestion(questionId: string): void;
  /** 更新复习作答文本。 */
  setReviewAnswer(text: string): void;
  /** 设置是否选择「无法回忆」。 */
  setReviewCannotRecall(value: boolean): void;
  /** 提交作答，进入揭示反馈阶段。 */
  revealReviewAnswer(): void;
  /** 选择评分。 */
  selectReviewRating(rating: ReviewRating): void;
  /** 提交评分并自动返回复习页。 */
  submitReviewRating(): Promise<void>;
  /** 关闭复习会话并返回复习页。 */
  closeReviewSession(): void;
  /** 从复习反馈打开来源节点并定位到来源回答版本。 */
  openReviewSourceNode(): void;

  /** 打开盲测选题。 */
  openBlindSelect(): void;
  /** 打开盲测记录页。 */
  openBlindResult(): void;
  /** 选择或取消选择一道盲测题目，最多 5 道。 */
  toggleBlindQuestion(questionId: string): void;
  /** 清空盲测选题。 */
  clearBlindSelection(): void;
  /** 校验选题数量并进入盲测会话。 */
  startBlindTest(): void;
  /** 自评当前盲测题，最后一题完成后自动保存。 */
  answerBlindQuestion(correct: boolean): Promise<void>;
  /** 退出盲测会话，不保存未完成结果。 */
  exitBlindTest(): void;

  /** 更新待创建分类名称草稿。 */
  setTopicNameDraft(name: string): void;
  /** 创建分类。 */
  createTopic(): Promise<void>;
  /** 开始重命名分类。 */
  beginRenameTopic(topicId: string): void;
  /** 更新重命名草稿。 */
  setRenameTopicName(name: string): void;
  /** 提交重命名。 */
  renameTopic(): Promise<void>;
  /** 取消重命名。 */
  cancelRenameTopic(): void;
  /** 请求删除分类并打开确认。 */
  requestDeleteTopic(topicId: string): void;
  /** 取消删除分类。 */
  cancelDeleteTopic(): void;
  /** 确认删除分类。 */
  confirmDeleteTopic(): Promise<void>;
  /** 将学习脉络归入分类或取消归类。 */
  assignTreeTopic(treeId: string, topicId: string | null): Promise<void>;

  /** 选择 ZIP 后打开导入确认，锁定当前 revision 与摘要，不发送请求。 */
  beginImport(source: ImportSource, fileName?: string): Promise<void>;
  /** 确认导入。冲突时刷新并回到确认弹窗，不自动重试。 */
  confirmImport(): Promise<void>;
  /** 导入结果未知时刷新学习数据，并在确认弹窗内展示最新摘要供核对。 */
  checkImportOutcome(): Promise<void>;
  /** 取消导入确认，不发送请求。 */
  cancelImport(): void;
  /** 等待写队列清空后导出并触发浏览器下载。 */
  exportArchive(): Promise<void>;

  /** 取消进行中的生成或关闭生成失败提示。 */
  cancelGeneration(): void;
  /** 重试失败的可重试生成任务。 */
  retryGeneration(): Promise<void>;
  /** 重试当前失败的写入，沿用同一 requestId 与 expectedRevision。 */
  retryWrite(): Promise<void>;
  /** 结果未知时先查询快照并核对写入。已应用则收尾，未应用则改为可重试。 */
  confirmWrite(): Promise<void>;
  /** 关闭确认未写入的失败提示并继续写队列。结果未知时不可关闭。 */
  dismissFailedWrite(): void;
}

/** 到期复习列表或会话中的只读提示投影，不含参考答案、解释、图示、来源与所属树。 */
export interface ReviewPromptView {
  questionId: string;
  question: string;
  dueOn: DateKey;
  today: DateKey;
  topicName: string | null;
}

/** 复习揭示后的反馈投影，只含问题冻结的图示集合与来源回答版本。 */
export interface ReviewFeedbackView {
  question: ReviewQuestion;
  sourceNode: LearningNode;
  sourceAnswerVersion: AnswerVersion;
  diagrams: readonly DiagramRecord[];
  tree: InquiryTree | null;
  rootQuestion: string | null;
}

/** 盲测候选，只含题目与到期、分类等非答案信息。 */
export interface BlindCandidateView {
  questionId: string;
  question: string;
  dueOn: DateKey;
  due: boolean;
  topicName: string | null;
}

/** 盲测会话当前题，只含当前问题与进度。 */
export interface BlindPromptView {
  questionId: string;
  question: string;
  /** 从 1 开始的当前题序号。 */
  position: number;
  total: number;
}

/** 盲测结果中的错题。 */
export interface BlindWrongQuestionView {
  questionId: string;
  question: string | null;
}

/** 盲测结果投影，正确数与错题由逐题结果派生。 */
export interface BlindResultView {
  blindTestId: string | null;
  createdAt: string | null;
  totalCount: number;
  correctCount: number;
  incorrectCount: number;
  incorrectQuestionIds: readonly string[];
  incorrectQuestions: readonly BlindWrongQuestionView[];
}

/** 复述讲解投影。`hidden` 为 true 时视图必须省略回答、图示、来源、补充区与旧复述记录。 */
export interface RetellModeView {
  active: boolean;
  hidden: boolean;
  session: RetellSessionState | null;
}

/** 节点工作区当前显示的回答版本。 */
export function selectViewedAnswerVersion(state: LearningClientState): AnswerVersion | null {
  const node = selectCurrentNode(state);
  if (node === null) {
    return null;
  }
  if (state.viewedAnswerVersionId !== null) {
    const viewed = node.answers.find((answer) => answer.id === state.viewedAnswerVersionId);
    if (viewed !== undefined) {
      return viewed;
    }
  }
  return (
    node.answers.find((answer) => answer.id === node.activeAnswerVersionId) ??
    node.answers[0] ??
    null
  );
}

/** 当前节点是否正在查看非活动回答版本。 */
export function selectIsViewingHistoricalAnswer(state: LearningClientState): boolean {
  const node = selectCurrentNode(state);
  return (
    node !== null &&
    state.viewedAnswerVersionId !== null &&
    state.viewedAnswerVersionId !== node.activeAnswerVersionId
  );
}

/** 当前快照中的学习数据，未加载时为 null。 */
export function selectLearningData(state: LearningClientState): LearningData | null {
  return state.snapshot?.data ?? null;
}

/** 当前学习脉络。 */
export function selectCurrentTree(state: LearningClientState): InquiryTree | null {
  if (state.currentTreeId === null || state.snapshot === null) {
    return null;
  }
  return state.snapshot.data.trees.find((tree) => tree.id === state.currentTreeId) ?? null;
}

/** 当前节点。 */
export function selectCurrentNode(state: LearningClientState): LearningNode | null {
  if (state.currentNodeId === null || state.snapshot === null) {
    return null;
  }
  return state.snapshot.data.nodes.find((node) => node.id === state.currentNodeId) ?? null;
}

/** 按 id 读取节点。 */
export function selectNodeById(state: LearningClientState, nodeId: string): LearningNode | null {
  return state.snapshot?.data.nodes.find((node) => node.id === nodeId) ?? null;
}

/** 按 id 读取学习脉络。 */
export function selectTreeById(state: LearningClientState, treeId: string): InquiryTree | null {
  return state.snapshot?.data.trees.find((tree) => tree.id === treeId) ?? null;
}

/** 按 id 读取分类。 */
export function selectTopicById(state: LearningClientState, topicId: string): Topic | null {
  return state.snapshot?.data.topics.find((topic) => topic.id === topicId) ?? null;
}

/** 按 id 读取复习问题。 */
export function selectReviewQuestionById(
  state: LearningClientState,
  questionId: string,
): ReviewQuestion | null {
  return state.snapshot?.data.reviewQuestions.find((question) => question.id === questionId) ?? null;
}

/** 当前节点到根节点的路径，顺序为根节点到当前节点。 */
export function selectCurrentPath(state: LearningClientState): LearningNode[] {
  const data = state.snapshot?.data;
  if (data === undefined) {
    return [];
  }
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const path: LearningNode[] = [];
  const seen = new Set<string>();
  let current = state.currentNodeId === null ? undefined : byId.get(state.currentNodeId);
  while (current !== undefined && !seen.has(current.id)) {
    seen.add(current.id);
    path.push(current);
    current = current.parentId === null ? undefined : byId.get(current.parentId);
  }
  return path.reverse();
}

/** 当前学习脉络根节点的问题。 */
export function selectRootQuestion(state: LearningClientState): string | null {
  const tree = selectCurrentTree(state);
  if (tree === null) {
    return null;
  }
  return selectNodeById(state, tree.rootNodeId)?.question ?? null;
}

/** 按分类筛选后的学习脉络列表，保持快照中的树顺序。 */
export function selectFilteredTrees(state: LearningClientState): InquiryTree[] {
  const data = state.snapshot?.data;
  if (data === undefined) {
    return [];
  }
  const filter = state.topicFilter;
  switch (filter.kind) {
    case 'all':
      return [...data.trees];
    case 'uncategorized':
      return data.trees.filter((tree) => tree.topicId === null);
    case 'topic':
      return data.trees.filter((tree) => tree.topicId === filter.topicId);
  }
}

/** 当前节点的追问草稿，仅在编辑器打开时返回。 */
export function selectOpenFollowUpDraft(state: LearningClientState): FollowUpDraft | null {
  if (state.currentNodeId === null || state.followUpEditorNodeId !== state.currentNodeId) {
    return null;
  }
  return state.followUpDrafts[state.currentNodeId] ?? null;
}

/** 未解问题列表。分类筛选不参与。 */
export function selectUnresolvedNodes(state: LearningClientState): LearningNode[] {
  return state.snapshot === null ? [] : deriveUnresolvedNodes(state.snapshot.data);
}

/** 到期复习问题，按 dueOn、createdAt、id 升序。分类筛选不参与。 */
export function selectDueQuestions(state: LearningClientState): ReviewQuestion[] {
  return state.snapshot === null
    ? []
    : deriveDueQuestions(state.snapshot.data, state.snapshot.today);
}

/** 全部复习问题，按 dueOn、createdAt、id 升序。分类筛选与 today 不参与。 */
export function selectReviewQueue(state: LearningClientState): ReviewQuestion[] {
  return state.snapshot === null ? [] : deriveReviewQueue(state.snapshot.data);
}

/** 复习问题的复习记录，保持追加顺序。 */
export function selectReviewRecords(state: LearningClientState, questionId: string): ReviewRecord[] {
  if (state.snapshot === null) {
    return [];
  }
  return groupReviewRecordsByQuestion(state.snapshot.data).get(questionId) ?? [];
}

function treeTopicName(data: LearningData, treeId: string | null): string | null {
  if (treeId === null) {
    return null;
  }
  const tree = data.trees.find((item) => item.id === treeId);
  if (tree === undefined || tree.topicId === null) {
    return null;
  }
  return data.topics.find((topic) => topic.id === tree.topicId)?.name ?? null;
}

/** 复习提示投影，不含参考答案、解释、图示、来源与所属树。 */
export function selectReviewPrompt(
  state: LearningClientState,
  questionId?: string,
): ReviewPromptView | null {
  const data = state.snapshot?.data;
  if (data === undefined || state.snapshot === null) {
    return null;
  }
  const id = questionId ?? state.reviewSession?.questionId;
  if (id === undefined) {
    return null;
  }
  const question = data.reviewQuestions.find((item) => item.id === id);
  if (question === undefined) {
    return null;
  }
  const sourceNode = data.nodes.find((node) => node.id === question.sourceNodeId);
  const tree = sourceNode === undefined ? undefined : data.trees.find((item) => item.id === sourceNode.treeId);
  return {
    questionId: question.id,
    question: question.question,
    dueOn: question.dueOn,
    today: state.snapshot.today,
    topicName: treeTopicName(data, tree?.id ?? null),
  };
}

/** 复习揭示后的反馈投影。未揭示或问题不存在时返回 null。 */
export function selectReviewFeedback(state: LearningClientState): ReviewFeedbackView | null {
  const session = state.reviewSession;
  const data = state.snapshot?.data;
  if (session === null || !session.revealed || data === undefined) {
    return null;
  }
  const question = data.reviewQuestions.find((item) => item.id === session.questionId);
  if (question === undefined) {
    return null;
  }
  const sourceNode = data.nodes.find((node) => node.id === question.sourceNodeId);
  if (sourceNode === undefined) {
    return null;
  }
  const sourceAnswerVersion = sourceNode.answers.find(
    (answer) => answer.id === question.sourceAnswerVersionId,
  );
  if (sourceAnswerVersion === undefined) {
    return null;
  }
  const frozen = new Set(question.diagramIds);
  const diagrams = sourceAnswerVersion.diagrams.filter((diagram) => frozen.has(diagram.id));
  const tree = data.trees.find((item) => item.id === sourceNode.treeId) ?? null;
  const rootNode = tree === null ? undefined : data.nodes.find((node) => node.id === tree.rootNodeId);
  return {
    question,
    sourceNode,
    sourceAnswerVersion,
    diagrams,
    tree,
    rootQuestion: rootNode?.question ?? null,
  };
}

/** 盲测候选投影，包含全部复习问题，不受分类筛选与到期限制。 */
export function selectBlindCandidates(state: LearningClientState): BlindCandidateView[] {
  const snapshot = state.snapshot;
  if (snapshot === null) {
    return [];
  }
  const data = snapshot.data;
  return deriveReviewQueue(data).map((question) => {
    const node = data.nodes.find((item) => item.id === question.sourceNodeId);
    return {
      questionId: question.id,
      question: question.question,
      dueOn: question.dueOn,
      due: question.dueOn <= snapshot.today,
      topicName: treeTopicName(data, node?.treeId ?? null),
    };
  });
}

/** 盲测会话当前题，只含问题文本与进度。 */
export function selectBlindSessionPrompt(state: LearningClientState): BlindPromptView | null {
  const session = state.blindSession;
  const data = state.snapshot?.data;
  if (session === null || session.completed || data === undefined) {
    return null;
  }
  const questionId = session.questionIds[session.index];
  if (questionId === undefined) {
    return null;
  }
  const question = data.reviewQuestions.find((item) => item.id === questionId);
  if (question === undefined) {
    return null;
  }
  return {
    questionId,
    question: question.question,
    position: session.index + 1,
    total: session.questionIds.length,
  };
}

function buildBlindResult(
  data: LearningData,
  items: readonly { questionId: string; correct: boolean }[],
  blindTestId: string | null,
  createdAt: string | null,
): BlindResultView {
  const incorrectQuestionIds: string[] = [];
  let correctCount = 0;
  for (const item of items) {
    if (item.correct) {
      correctCount += 1;
    } else {
      incorrectQuestionIds.push(item.questionId);
    }
  }
  const incorrectQuestions = incorrectQuestionIds.map((questionId) => ({
    questionId,
    question: data.reviewQuestions.find((question) => question.id === questionId)?.question ?? null,
  }));
  return {
    blindTestId,
    createdAt,
    totalCount: items.length,
    correctCount,
    incorrectCount: incorrectQuestionIds.length,
    incorrectQuestionIds,
    incorrectQuestions,
  };
}

/** 本地盲测会话的结果投影，仅在全部自评完成后返回。 */
export function selectBlindSessionResult(state: LearningClientState): BlindResultView | null {
  const session = state.blindSession;
  const data = state.snapshot?.data;
  if (session === null || !session.completed || data === undefined) {
    return null;
  }
  const items = session.questionIds.map((questionId, index) => ({
    questionId,
    correct: session.answers[index] ?? false,
  }));
  return buildBlindResult(data, items, null, null);
}

/**
 * 全部已保存盲测记录的投影，按完成时间倒序。
 *
 * 完成时间相同的记录（例如同一批导入或测试替身）按原始追加顺序倒序，保证最后保存的
 * 一条仍排在最前。
 */
export function selectBlindResults(state: LearningClientState): BlindResultView[] {
  const snapshot = state.snapshot;
  if (snapshot === null) {
    return [];
  }
  return sortBlindTestsNewestFirst(snapshot.data.blindTests).map((record) =>
    buildBlindResult(snapshot.data, record.items, record.id, record.createdAt),
  );
}

/** 最近一次已保存盲测记录的投影，无记录时返回 null。 */
export function selectLatestBlindResult(state: LearningClientState): BlindResultView | null {
  return selectBlindResults(state)[0] ?? null;
}

/** 当前节点复述讲解投影。仅当前节点与复述会话一致时 active。 */
export function selectRetellMode(state: LearningClientState): RetellModeView {
  const session = state.retellSession;
  if (session === null || state.currentNodeId !== session.nodeId) {
    return { active: false, hidden: false, session: null };
  }
  return { active: true, hidden: !session.completed, session };
}

/** 当前节点的最近一次复述记录，未复述时为 null。 */
export function selectCurrentRetellRecord(
  state: LearningClientState,
): LearningNode['retell'] {
  return selectCurrentNode(state)?.retell ?? null;
}

/** 新建 Client 状态。 */
export function createInitialLearningState(): LearningClientState {
  return {
    snapshot: null,
    loading: false,
    loadError: null,
    view: 'overview',
    currentTreeId: null,
    currentNodeId: null,
    viewedAnswerVersionId: null,
    collapsedNodeIds: new Set<string>(),
    topicFilter: TOPIC_FILTER_ALL,
    rootQuestionDraft: '',
    rootQuestionError: null,
    followUpDrafts: {},
    followUpEditorNodeId: null,
    generation: null,
    write: null,
    queuedWriteCount: 0,
    summaryDraft: null,
    reviewDraft: null,
    retellSession: null,
    diagramNotice: null,
    reviewSession: null,
    blindSelection: [],
    blindSelectError: null,
    blindSession: null,
    topicDraft: { name: '', error: null },
    renameTopicDraft: null,
    deleteTopicConfirmId: null,
    importConfirm: null,
    importing: false,
    importError: null,
    exporting: false,
    feedback: null,
    completedResult: null,
  };
}

/** 读取当前分类筛选对应的展示名称，供 UI 的选择器使用。 */
export function topicFilterLabel(filter: TopicFilter, topics: readonly Topic[]): string {
  switch (filter.kind) {
    case 'all':
      return '全部分类';
    case 'uncategorized':
      return '未分类';
    case 'topic':
      return topics.find((topic) => topic.id === filter.topicId)?.name ?? '未分类';
  }
}
