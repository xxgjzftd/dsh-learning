import {
  dateKeyInTimeZone,
  deriveDueQuestions,
  deriveGlobalSummary,
  createEmptyLearningData,
  type Anchor,
  type DiagramFocus,
  type ErrorCode,
  type GenerationInputFor,
  type GenerationResultFor,
  type GenerationTask,
  type InquiryTree,
  type LearningNode,
  type LearningSnapshot,
  type Mutation,
  type MutationResult,
  type ReviewRating,
  type UnderstandingState,
  type ValidationIssue,
} from '../shared/pure';
import {
  LearningApi,
  LearningApiError,
  isAbortError,
  type FetchLike,
  type TimeZoneSource,
} from './api';
import {
  createInitialLearningState,
  selectReviewFeedback,
  type ActionFeedback,
  type CommitContext,
  type CommitOptions,
  type CompletedResultNotice,
  type DataSummary,
  type DiagramRequestOptions,
  type FollowUpAnchorInput,
  type FollowUpDraft,
  type ImportSource,
  type LearningActions,
  type LearningClientState,
  type LearningProblem,
  type LearningProblemCode,
  type LearningStateSource,
  type LearningView,
  type OpenNodeOptions,
  type RetellSessionState,
  type TopicFilter,
  type WriteState,
} from './contracts';
import {
  createBrowserLastViewedStore,
  createMemoryLastViewedStore,
  type LastViewedNodeStore,
  type StorageLike,
} from './storage';
import { millisUntilNextLocalMidnight } from './day-boundary';

/** 写队列中单次提交的结果。 */
export type WriteOutcome =
  | { ok: true; snapshot: LearningSnapshot; result: MutationResult }
  | { ok: false; error: LearningProblem | null; unknown: boolean; blocked?: boolean };

/** 归档下载函数。默认通过临时 Blob URL 触发浏览器保存，不向 document.body 追加节点。 */
export type ArchiveDownloader = (blob: Blob, fileName: string) => void;

/** 控制器构造选项。除 `api` 外，所有依赖都可省略。 */
export interface LearningControllerOptions {
  /** 注入 API，省略时用 fetch 与 timeZone 创建。 */
  api?: LearningApi;
  fetch?: FetchLike;
  timeZone?: TimeZoneSource;
  /** 时钟来源，仅用于本地日界线判断，不用于计算到期日。 */
  now?: () => Date;
  /** 请求标识来源，默认生成 UUID。 */
  requestId?: () => string;
  /** 最后查看节点存储，null 表示使用内存存储。 */
  lastViewedStore?: LastViewedNodeStore | null;
  /** 作为最后查看节点存储的 StorageLike。 */
  storage?: StorageLike | null;
  /** 覆盖归档下载实现，供测试捕获 ZIP 字节。 */
  downloadArchive?: ArchiveDownloader;
  /** 启动时是否自动加载快照，默认 true。 */
  autoLoad?: boolean;
  /** 窗口聚焦与可见性恢复时是否刷新，默认 true。 */
  refreshOnWindowFocus?: boolean;
  /** 本地日界线到达时是否刷新，默认 true。 */
  refreshAtDayBoundary?: boolean;
  /** 窗口对象，省略时使用全局 window。 */
  window?: Window | null;
  /** 文档对象，省略时使用全局 document。 */
  document?: Document | null;
}

type GenerationCapture =
  | { task: 'answer-initial'; question: string }
  | { task: 'answer-followup'; parentNodeId: string; anchor: Anchor; question: string }
  | { task: 'answer-reexplain'; nodeId: string; baseAnswerVersionId: string }
  | { task: 'diagram'; nodeId: string; answerVersionId: string; focus: DiagramFocus | null }
  | {
      task: 'retell-evaluate';
      nodeId: string;
      answerVersionId: string;
      explanation: string;
    }
  | { task: 'summary-draft'; nodeId: string; baseAnswerVersionId: string }
  | { task: 'review-draft'; nodeId: string; answerVersionId: string };

interface QueuedWrite {
  requestId: string;
  expectedRevision: number;
  timeZone: string;
  mutation: Mutation;
  context: CommitContext;
  baseline: LearningSnapshot | null;
  conflictRetries: number;
  resolve: (outcome: WriteOutcome) => void;
  settled: boolean;
}

interface PendingImport {
  source: ImportSource;
  fileName: string | null;
  requestId: string | null;
  timeZone: string | null;
  lastAttemptUnknown: boolean;
  loadedArchive?: boolean;
}

function defaultRequestId(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto;
  if (cryptoApi !== undefined && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (cryptoApi !== undefined && typeof cryptoApi.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function localDayKey(now: Date, timeZone: string): string {
  try {
    return dateKeyInTimeZone(now, timeZone);
  } catch {
    return dateKeyInTimeZone(now, 'UTC');
  }
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  if (typeof URL.createObjectURL !== 'function') {
    return;
  }
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    anchor.click();
  } finally {
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // 释放失败不影响下载结果。
      }
    }, 1000);
  }
}

function cloneAnchor(anchor: Anchor): Anchor {
  return {
    answerVersionId: anchor.answerVersionId,
    origin: anchor.origin,
    quote: anchor.quote,
    ...(anchor.contextBefore === undefined ? {} : { contextBefore: anchor.contextBefore }),
    ...(anchor.contextAfter === undefined ? {} : { contextAfter: anchor.contextAfter }),
  };
}

function sameAnchor(left: Anchor, right: Anchor): boolean {
  return (
    left.answerVersionId === right.answerVersionId &&
    left.origin === right.origin &&
    left.quote === right.quote &&
    left.contextBefore === right.contextBefore &&
    left.contextAfter === right.contextAfter
  );
}

function isNodeOnCurrentPath(state: LearningClientState, nodeId: string): boolean {
  if (state.snapshot === null || state.currentNodeId === null) {
    return false;
  }
  const byId = new Map(state.snapshot.data.nodes.map((node) => [node.id, node]));
  let current = byId.get(state.currentNodeId);
  const seen = new Set<string>();
  while (current !== undefined && !seen.has(current.id)) {
    if (current.id === nodeId) {
      return true;
    }
    seen.add(current.id);
    current = current.parentId === null ? undefined : byId.get(current.parentId);
  }
  return false;
}

/**
 * 学习 Client 控制器。
 *
 * 持有唯一 `LearningClientState`，通过 `getState`/`getSnapshot` 与 `subscribe` 供
 * `useSyncExternalStore` 订阅。所有写入经过单一队列并携带稳定 requestId。同一时刻只运行一个
 * 生成任务。插件 `apply` 创建并保留本实例，卸载时调用 `dispose()`。
 */
export class LearningController implements LearningStateSource {
  private state: LearningClientState = createInitialLearningState();
  private readonly listeners = new Set<() => void>();
  private readonly api: LearningApi;
  private readonly lastViewed: LastViewedNodeStore;
  private readonly requestIdSource: () => string;
  private readonly now: () => Date;
  private readonly download: ArchiveDownloader;
  private readonly autoLoad: boolean;
  private readonly refreshOnWindowFocus: boolean;
  private readonly refreshAtDayBoundary: boolean;
  private readonly windowRef: Window | null;
  private readonly documentRef: Document | null;
  private readonly lifecycleAbort = new AbortController();

  private writeQueue: QueuedWrite[] = [];
  private activeItem: QueuedWrite | null = null;
  private activeAttemptPromise: Promise<void> | null = null;
  private writePaused = false;

  private loadingPromise: Promise<LearningSnapshot | null> | null = null;

  private generationToken = 0;
  private generationAbort: AbortController | null = null;
  private generationCapture: GenerationCapture | null = null;
  private activeGenerationRun: Promise<void> | null = null;

  private pendingImport: PendingImport | null = null;
  private retellDrafts: Record<string, { answerVersionId: string; explanation: string }> = {};

  private started = false;
  private disposed = false;
  private dayTimer: ReturnType<typeof setTimeout> | null = null;
  private dayKey: string | null = null;
  private readonly focusHandler: () => void;
  private readonly visibilityHandler: () => void;

  /** 只含动作的稳定 facade，供槽位注入，不暴露状态读取与控制器内部方法。 */
  readonly actions: LearningActions;

  constructor(options: LearningControllerOptions = {}) {
    this.api = options.api ?? new LearningApi({ fetch: options.fetch, timeZone: options.timeZone });
    this.requestIdSource = options.requestId ?? defaultRequestId;
    this.now = options.now ?? (() => new Date());
    this.download = options.downloadArchive ?? triggerBrowserDownload;
    this.autoLoad = options.autoLoad ?? true;
    this.refreshOnWindowFocus = options.refreshOnWindowFocus ?? true;
    this.refreshAtDayBoundary = options.refreshAtDayBoundary ?? true;
    if (options.lastViewedStore !== undefined) {
      this.lastViewed =
        options.lastViewedStore === null
          ? createMemoryLastViewedStore()
          : options.lastViewedStore;
    } else if (options.storage !== undefined) {
      this.lastViewed = createBrowserLastViewedStore(options.storage);
    } else {
      this.lastViewed = createBrowserLastViewedStore();
    }
    this.windowRef =
      options.window === undefined
        ? typeof window === 'undefined'
          ? null
          : window
        : options.window;
    this.documentRef =
      options.document === undefined
        ? typeof document === 'undefined'
          ? null
          : document
        : options.document;
    this.focusHandler = () => {
      if (!this.disposed && !this.state.importing && !this.state.exporting) {
        void this.load();
      }
    };
    this.visibilityHandler = () => {
      if (
        !this.disposed &&
        !this.state.importing &&
        !this.state.exporting &&
        this.documentRef?.visibilityState === 'visible'
      ) {
        void this.load();
      }
    };
    this.actions = Object.freeze({
      load: this.load.bind(this),
      dismissFeedback: this.dismissFeedback.bind(this),
      dismissCompletedResult: this.dismissCompletedResult.bind(this),
      openCompletedResult: this.openCompletedResult.bind(this),
      openTree: this.openTree.bind(this),
      openNode: this.openNode.bind(this),
      showOverview: this.showOverview.bind(this),
      showThreads: this.showThreads.bind(this),
      showUnresolved: this.showUnresolved.bind(this),
      showReviewCenter: this.showReviewCenter.bind(this),
      showTopics: this.showTopics.bind(this),
      showData: this.showData.bind(this),
      returnToRoot: this.returnToRoot.bind(this),
      selectAnswerVersion: this.selectAnswerVersion.bind(this),
      toggleNodeCollapsed: this.toggleNodeCollapsed.bind(this),
      setNodeCollapsed: this.setNodeCollapsed.bind(this),
      setTopicFilter: this.setTopicFilter.bind(this),
      setRootQuestionDraft: this.setRootQuestionDraft.bind(this),
      submitRootQuestion: this.submitRootQuestion.bind(this),
      beginFollowUp: this.beginFollowUp.bind(this),
      openFollowUpEditor: this.openFollowUpEditor.bind(this),
      closeFollowUpEditor: this.closeFollowUpEditor.bind(this),
      discardFollowUpDraft: this.discardFollowUpDraft.bind(this),
      setFollowUpQuestion: this.setFollowUpQuestion.bind(this),
      applySuggestedQuestion: this.applySuggestedQuestion.bind(this),
      submitFollowUp: this.submitFollowUp.bind(this),
      setUnderstanding: this.setUnderstanding.bind(this),
      requestReexplain: this.requestReexplain.bind(this),
      requestDiagram: this.requestDiagram.bind(this),
      dismissDiagramNotice: this.dismissDiagramNotice.bind(this),
      startRetell: this.startRetell.bind(this),
      setRetellExplanation: this.setRetellExplanation.bind(this),
      submitRetell: this.submitRetell.bind(this),
      closeRetell: this.closeRetell.bind(this),
      requestSummary: this.requestSummary.bind(this),
      setSummaryDraftText: this.setSummaryDraftText.bind(this),
      confirmSummaryDraft: this.confirmSummaryDraft.bind(this),
      cancelSummaryDraft: this.cancelSummaryDraft.bind(this),
      requestReviewDraft: this.requestReviewDraft.bind(this),
      setReviewDraftField: this.setReviewDraftField.bind(this),
      confirmReviewDraft: this.confirmReviewDraft.bind(this),
      cancelReviewDraft: this.cancelReviewDraft.bind(this),
      openReviewQuestion: this.openReviewQuestion.bind(this),
      setReviewAnswer: this.setReviewAnswer.bind(this),
      setReviewCannotRecall: this.setReviewCannotRecall.bind(this),
      revealReviewAnswer: this.revealReviewAnswer.bind(this),
      selectReviewRating: this.selectReviewRating.bind(this),
      submitReviewRating: this.submitReviewRating.bind(this),
      closeReviewSession: this.closeReviewSession.bind(this),
      openReviewSourceNode: this.openReviewSourceNode.bind(this),
      openBlindSelect: this.openBlindSelect.bind(this),
      openBlindResult: this.openBlindResult.bind(this),
      toggleBlindQuestion: this.toggleBlindQuestion.bind(this),
      clearBlindSelection: this.clearBlindSelection.bind(this),
      startBlindTest: this.startBlindTest.bind(this),
      answerBlindQuestion: this.answerBlindQuestion.bind(this),
      exitBlindTest: this.exitBlindTest.bind(this),
      setTopicNameDraft: this.setTopicNameDraft.bind(this),
      createTopic: this.createTopic.bind(this),
      beginRenameTopic: this.beginRenameTopic.bind(this),
      setRenameTopicName: this.setRenameTopicName.bind(this),
      renameTopic: this.renameTopic.bind(this),
      cancelRenameTopic: this.cancelRenameTopic.bind(this),
      requestDeleteTopic: this.requestDeleteTopic.bind(this),
      cancelDeleteTopic: this.cancelDeleteTopic.bind(this),
      confirmDeleteTopic: this.confirmDeleteTopic.bind(this),
      assignTreeTopic: this.assignTreeTopic.bind(this),
      beginImport: this.beginImport.bind(this),
      confirmImport: this.confirmImport.bind(this),
      checkImportOutcome: this.checkImportOutcome.bind(this),
      cancelImport: this.cancelImport.bind(this),
      exportArchive: this.exportArchive.bind(this),
      cancelGeneration: this.cancelGeneration.bind(this),
      retryGeneration: this.retryGeneration.bind(this),
      retryWrite: this.retryWrite.bind(this),
      confirmWrite: this.confirmWrite.bind(this),
      dismissFailedWrite: this.dismissFailedWrite.bind(this),
    });
  }

  /** 读取当前状态。 */
  getState(): LearningClientState {
    return this.state;
  }

  /** 读取当前状态，与 `getState` 返回同一引用。 */
  getSnapshot(): LearningClientState {
    return this.state;
  }

  /** 订阅状态变化，返回取消订阅函数。 */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * 启动自动刷新与日界线计时器，并按需首次加载。
   *
   * 幂等。插件 `apply` 中调用一次。`dispose` 后不可重新启动。
   */
  start(): void {
    if (this.started || this.disposed) {
      return;
    }
    this.started = true;
    if (this.refreshOnWindowFocus) {
      this.windowRef?.addEventListener('focus', this.focusHandler);
      this.documentRef?.addEventListener('visibilitychange', this.visibilityHandler);
    }
    this.dayKey = localDayKey(this.now(), this.api.timeZone());
    if (this.refreshAtDayBoundary) {
      this.scheduleDayBoundary();
    }
    if (this.autoLoad && this.state.snapshot === null && this.loadingPromise === null) {
      void this.load();
    }
  }

  /**
   * 中止生成与所有在途请求，释放计时器与监听器。
   *
   * 幂等。卸载后不更新状态、不通知订阅者。
   */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.generationToken += 1;
    this.generationAbort?.abort();
    this.generationAbort = null;
    this.generationCapture = null;
    this.activeGenerationRun = null;
    this.lifecycleAbort.abort();
    if (this.dayTimer !== null) {
      clearTimeout(this.dayTimer);
      this.dayTimer = null;
    }
    this.windowRef?.removeEventListener('focus', this.focusHandler);
    this.documentRef?.removeEventListener('visibilitychange', this.visibilityHandler);
    const pending = this.activeItem;
    this.activeItem = null;
    const queued = this.writeQueue;
    this.writeQueue = [];
    if (pending !== null) {
      pending.resolve({ ok: false, error: null, unknown: true, blocked: true });
    }
    for (const item of queued) {
      item.resolve({ ok: false, error: null, unknown: true, blocked: true });
    }
    this.listeners.clear();
    this.started = false;
  }

  /** 私有状态更新入口，整体替换状态引用并通知订阅者。 */
  private update(updater: (state: LearningClientState) => LearningClientState): void {
    if (this.disposed) {
      return;
    }
    const next = updater(this.state);
    if (next === this.state) {
      return;
    }
    this.state = next;
    for (const listener of Array.from(this.listeners)) {
      listener();
    }
  }

  private patch(partial: Partial<LearningClientState>): void {
    this.update((state) => ({ ...state, ...partial }));
  }

  private setFeedback(kind: ActionFeedback['kind'], message: string): void {
    this.patch({ feedback: { kind, message } });
  }

  private clearFeedback(): void {
    if (this.state.feedback !== null) {
      this.patch({ feedback: null });
    }
  }

  private get currentRevision(): number | null {
    return this.state.snapshot?.revision ?? null;
  }

  private isGenerationRunning(): boolean {
    return this.state.generation?.phase === 'running';
  }

  private hasUnresolvedWrite(): boolean {
    return this.state.write !== null && this.state.write.status !== 'saving';
  }

  private isWriteActiveFor(
    mutationType: Mutation['type'],
    predicate: (mutation: Mutation) => boolean = () => true,
  ): boolean {
    const write = this.state.write;
    return (
      write !== null &&
      write.mutation.type === mutationType &&
      predicate(write.mutation)
    );
  }

  private ensureCanStartGeneration(): boolean {
    if (this.disposed) {
      return false;
    }
    if (this.state.importing) {
      this.setFeedback('error', '正在导入学习数据，暂不能生成。');
      return false;
    }
    if (this.writePaused) {
      this.setFeedback('error', '导入确认期间暂不能生成，请先完成或取消导入。');
      return false;
    }
    if (this.isGenerationRunning()) {
      this.setFeedback('error', '当前有生成任务正在进行，请等待完成或取消。');
      return false;
    }
    if (this.hasUnresolvedWrite()) {
      this.setFeedback('error', '有尚未处理的保存，请先重试、查询确认或关闭。');
      return false;
    }
    return true;
  }

  private ensureCanStartWrite(): boolean {
    if (this.disposed) {
      return false;
    }
    if (this.state.importing) {
      this.setFeedback('error', '正在导入学习数据，暂不能写入。');
      return false;
    }
    if (this.writePaused) {
      this.setFeedback('error', '导入确认期间暂不能写入，请先完成或取消导入。');
      return false;
    }
    if (this.isGenerationRunning()) {
      this.setFeedback('error', '生成进行中，请等待完成或取消后再保存。');
      return false;
    }
    if (this.hasUnresolvedWrite()) {
      this.setFeedback('error', '有尚未处理的保存，请先重试、查询确认或关闭。');
      return false;
    }
    return true;
  }

  private findNode(nodeId: string | null | undefined): LearningNode | null {
    if (nodeId === null || nodeId === undefined) {
      return null;
    }
    return this.state.snapshot?.data.nodes.find((node) => node.id === nodeId) ?? null;
  }

  private findTree(treeId: string | null | undefined): InquiryTree | null {
    if (treeId === null || treeId === undefined) {
      return null;
    }
    return this.state.snapshot?.data.trees.find((tree) => tree.id === treeId) ?? null;
  }

  private rejectHistoricalView(): boolean {
    const node = this.findNode(this.state.currentNodeId);
    if (
      node !== null &&
      this.state.viewedAnswerVersionId !== null &&
      this.state.viewedAnswerVersionId !== node.activeAnswerVersionId
    ) {
      this.setFeedback('error', '历史回答只读，请切回活动回答后再操作。');
      return true;
    }
    return false;
  }

  /**
   * 查询学习快照。并发调用共享同一请求。失败时保留旧快照并记录 `loadError`。
   */
  async load(): Promise<LearningSnapshot | null> {
    if (this.disposed) {
      return this.state.snapshot;
    }
    if (this.loadingPromise !== null) {
      return this.loadingPromise;
    }
    this.patch({ loading: true });
    const promise = (async (): Promise<LearningSnapshot | null> => {
      try {
        const snapshot = await this.api.query(
          { timeZone: this.api.timeZone() },
          { signal: this.lifecycleAbort.signal },
        );
        if (this.disposed) {
          return this.state.snapshot;
        }
        this.applySnapshot(snapshot);
        this.patch({ loading: false, loadError: null });
        return this.state.snapshot;
      } catch (error) {
        if (this.disposed || isAbortError(error)) {
          return this.state.snapshot;
        }
        const problem = this.toProblem(error, 'read');
        this.patch({ loading: false, loadError: problem });
        return this.state.snapshot;
      } finally {
        this.loadingPromise = null;
      }
    })();
    this.loadingPromise = promise;
    return promise;
  }

  /** 等待已有查询完成后再发起一次查询，避免复用写入前的旧响应。 */
  private async loadFresh(): Promise<LearningSnapshot | null> {
    const current = this.loadingPromise;
    if (current !== null) {
      await current;
    }
    if (this.disposed) {
      return this.state.snapshot;
    }
    return this.load();
  }

  /**
   * 低层提交入口。变更进入单一写队列。返回该次提交首次尝试的结果。
   *
   * 失败或结果未知时状态保留在 `write`，可调用 `retryWrite` 或 `confirmWrite`。
   */
  async commit(mutation: Mutation, options: CommitOptions = {}): Promise<WriteOutcome> {
    if (this.disposed) {
      return { ok: false, error: null, unknown: false, blocked: true };
    }
    if (this.isGenerationRunning() || this.state.importing || this.writePaused) {
      if (this.isGenerationRunning()) {
        this.setFeedback('error', '生成进行中，请等待完成或取消后再保存。');
      }
      return { ok: false, error: null, unknown: false, blocked: true };
    }
    return this.enqueueWrite(mutation, options.context ?? {});
  }

  /**
   * 低层生成入口，不改变页面生成状态，仅供测试或扩展。
   *
   * 页面动作通过各任务方法维护单任务、取消、上下文与自动提交。
   */
  async generate<T extends GenerationTask>(
    task: T,
    input: GenerationInputFor<T>,
    options: { expectedRevision?: number; signal?: AbortSignal } = {},
  ): Promise<GenerationResultFor<T>> {
    const expectedRevision = options.expectedRevision ?? this.currentRevision;
    if (expectedRevision === null) {
      throw new LearningApiError('protocol', '学习数据尚未加载。');
    }
    const data = await this.api.generate<T>(
      { expectedRevision, task, input },
      { signal: options.signal },
    );
    return data.result as GenerationResultFor<T>;
  }

  /** 导入入口别名，打开确认弹窗而不发送请求。 */
  async importArchive(source: ImportSource, fileName?: string): Promise<void> {
    await this.beginImport(source, fileName);
  }

  private toProblem(
    error: unknown,
    operation: 'read' | 'generate' | 'write' | 'import' | 'export',
  ): LearningProblem {
    if (error instanceof LearningApiError) {
      let code: LearningProblemCode;
      if (error.code !== null) {
        code = error.code;
      } else if (error.kind === 'network') {
        code = 'NETWORK';
      } else if (error.kind === 'protocol') {
        code = 'INVALID_RESPONSE';
      } else {
        code = 'INTERNAL';
      }
      const unknownOutcome =
        error.unknownOutcome ||
        ((operation === 'write' || operation === 'import') &&
          (error.kind === 'network' || error.kind === 'protocol'));
      const retryable = error.retryable || unknownOutcome;
      const details = error.details;
      const problem: LearningProblem = {
        message: error.message,
        code,
        retryable,
      };
      if (unknownOutcome) {
        problem.unknownOutcome = true;
      }
      if (typeof details?.currentRevision === 'number') {
        problem.currentRevision = details.currentRevision;
      }
      if (Array.isArray(details?.issues)) {
        problem.issues = details.issues as ValidationIssue[];
      }
      return problem;
    }
    return { message: '操作失败，请重试。', code: 'INTERNAL', retryable: true };
  }

  private summarize(snapshot: LearningSnapshot): DataSummary {
    const global = deriveGlobalSummary(snapshot.data, snapshot.today);
    const text = `当前数据版本 ${snapshot.revision}，含 ${snapshot.data.topics.length} 个分类、${global.treeCount} 条学习脉络、${global.nodeCount} 个节点、${global.reviewQuestionCount} 道复习问题（其中 ${global.dueCount} 道到期）、${snapshot.data.blindTests.length} 条盲测记录。`;
    return {
      revision: snapshot.revision,
      today: snapshot.today,
      topicCount: snapshot.data.topics.length,
      treeCount: global.treeCount,
      nodeCount: global.nodeCount,
      reviewQuestionCount: global.reviewQuestionCount,
      dueCount: global.dueCount,
      blindTestCount: snapshot.data.blindTests.length,
      text,
    };
  }

  // ---------------------------------------------------------------------------
  // 快照应用与视图归一化
  // ---------------------------------------------------------------------------

  private applySnapshot(snapshot: LearningSnapshot): boolean {
    if (this.disposed) {
      return false;
    }
    const previous = this.state.snapshot;
    if (previous !== null && snapshot.revision < previous.revision) {
      return false;
    }
    const data = snapshot.data;
    const nodeById = new Map(data.nodes.map((node) => [node.id, node]));
    const treeIds = new Set(data.trees.map((tree) => tree.id));
    const topicIds = new Set(data.topics.map((topic) => topic.id));
    const questionIds = new Set(data.reviewQuestions.map((question) => question.id));

    let currentTreeId = this.state.currentTreeId;
    let currentNodeId = this.state.currentNodeId;
    if (currentTreeId !== null && !treeIds.has(currentTreeId)) {
      currentTreeId = null;
    }
    if (currentNodeId !== null) {
      const node = nodeById.get(currentNodeId);
      if (
        node === undefined ||
        (currentTreeId !== null && node.treeId !== currentTreeId)
      ) {
        currentNodeId = null;
      }
    }
    if (currentNodeId === null) {
      currentTreeId = null;
    }

    let viewedAnswerVersionId = this.state.viewedAnswerVersionId;
    if (viewedAnswerVersionId !== null) {
      const node = currentNodeId === null ? undefined : nodeById.get(currentNodeId);
      if (node === undefined || !node.answers.some((answer) => answer.id === viewedAnswerVersionId)) {
        viewedAnswerVersionId = null;
      }
    }

    const pathIds = new Set<string>();
    if (currentNodeId !== null) {
      let cursor = nodeById.get(currentNodeId);
      const seen = new Set<string>();
      while (cursor !== undefined && !seen.has(cursor.id)) {
        pathIds.add(cursor.id);
        seen.add(cursor.id);
        cursor = cursor.parentId === null ? undefined : nodeById.get(cursor.parentId);
      }
    }
    const collapsed = new Set<string>();
    for (const id of this.state.collapsedNodeIds) {
      if (nodeById.has(id) && !pathIds.has(id)) {
        collapsed.add(id);
      }
    }

    let topicFilter = this.state.topicFilter;
    if (topicFilter.kind === 'topic' && !topicIds.has(topicFilter.topicId)) {
      topicFilter = { kind: 'all' };
    }

    const followUpDrafts: Record<string, FollowUpDraft> = {};
    for (const [nodeId, draft] of Object.entries(this.state.followUpDrafts)) {
      const node = nodeById.get(nodeId);
      if (node !== undefined && node.answers.some((answer) => answer.id === draft.anchor.answerVersionId)) {
        followUpDrafts[nodeId] = draft;
      }
    }
    const followUpEditorNodeId =
      this.state.followUpEditorNodeId !== null && nodeById.has(this.state.followUpEditorNodeId)
        ? this.state.followUpEditorNodeId
        : null;

    let summaryDraft = this.state.summaryDraft;
    if (summaryDraft !== null && !nodeById.has(summaryDraft.nodeId)) {
      summaryDraft = null;
    }
    let reviewDraft = this.state.reviewDraft;
    if (reviewDraft !== null && !nodeById.has(reviewDraft.nodeId)) {
      reviewDraft = null;
    }
    let retellSession = this.state.retellSession;
    if (retellSession !== null) {
      const node = nodeById.get(retellSession.nodeId);
      const retellVersionId = retellSession.answerVersionId;
      if (
        node === undefined ||
        !node.answers.some((answer) => answer.id === retellVersionId)
      ) {
        retellSession = null;
      }
    }
    for (const nodeId of Object.keys(this.retellDrafts)) {
      if (!nodeById.has(nodeId)) {
        delete this.retellDrafts[nodeId];
      }
    }
    let diagramNotice = this.state.diagramNotice;
    if (diagramNotice !== null && !nodeById.has(diagramNotice.nodeId)) {
      diagramNotice = null;
    }
    let reviewSession = this.state.reviewSession;
    if (reviewSession !== null && !questionIds.has(reviewSession.questionId)) {
      reviewSession = null;
    }
    const blindSelection = this.state.blindSelection.filter((id) => questionIds.has(id));
    let blindSession = this.state.blindSession;
    if (
      blindSession !== null &&
      blindSession.questionIds.some((id) => !questionIds.has(id))
    ) {
      blindSession = null;
    }
    let renameTopicDraft = this.state.renameTopicDraft;
    if (renameTopicDraft !== null && !topicIds.has(renameTopicDraft.topicId)) {
      renameTopicDraft = null;
    }
    const deleteTopicConfirmId =
      this.state.deleteTopicConfirmId !== null && topicIds.has(this.state.deleteTopicConfirmId)
        ? this.state.deleteTopicConfirmId
        : null;
    let completedResult = this.state.completedResult;
    if (
      completedResult !== null &&
      completedResult.nodeId !== null &&
      !nodeById.has(completedResult.nodeId)
    ) {
      completedResult = null;
    }

    let view: LearningView = this.state.view;
    if (view === 'node' && currentNodeId === null) {
      view = 'overview';
    }
    if (view === 'review-session' && reviewSession === null) {
      view = 'review-center';
    }
    if (view === 'blind-session' && blindSession === null) {
      view = 'blind-select';
    }

    this.dayKey = localDayKey(this.now(), this.api.timeZone());
    this.update((state) => ({
      ...state,
      snapshot,
      view,
      currentTreeId,
      currentNodeId,
      viewedAnswerVersionId,
      collapsedNodeIds: collapsed,
      topicFilter,
      followUpDrafts,
      followUpEditorNodeId,
      summaryDraft,
      reviewDraft,
      retellSession,
      diagramNotice,
      reviewSession,
      blindSelection,
      blindSession,
      renameTopicDraft,
      deleteTopicConfirmId,
      completedResult,
    }));
    return true;
  }

  private openNodeInternal(
    nodeId: string,
    options: OpenNodeOptions = {},
    persist: boolean = true,
  ): boolean {
    const snapshot = this.state.snapshot;
    if (snapshot === null) {
      return false;
    }
    const node = snapshot.data.nodes.find((item) => item.id === nodeId);
    if (node === undefined) {
      return false;
    }
    const requestedVersion = options.answerVersionId ?? null;
    const viewed =
      requestedVersion !== null && node.answers.some((answer) => answer.id === requestedVersion)
        ? requestedVersion
        : null;
    const collapsed = new Set(this.state.collapsedNodeIds);
    const byId = new Map(snapshot.data.nodes.map((item) => [item.id, item]));
    let cursor: LearningNode | undefined = node;
    const seen = new Set<string>();
    while (cursor !== undefined && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      collapsed.delete(cursor.id);
      cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId);
    }
    if (persist) {
      this.lastViewed.set(node.treeId, node.id);
    }
    this.patch({
      view: 'node',
      currentTreeId: node.treeId,
      currentNodeId: node.id,
      viewedAnswerVersionId: viewed,
      collapsedNodeIds: collapsed,
    });
    return true;
  }

  private setCompletedResult(notice: CompletedResultNotice): void {
    this.patch({ completedResult: notice });
  }

  /**
   * 判断根问题结果是否可以自动打开。
   *
   * 只有用户仍停留在发起生成时的视图且没有复习或盲测会话时才自动打开，避免完成结果抢占
   * 当前专注上下文。其余情况保留完成结果入口。
   */
  private canAutoOpenRootResult(context: CommitContext): boolean {
    if (this.state.reviewSession !== null || this.state.blindSession !== null) {
      return false;
    }
    if (
      this.state.view === 'review-session' ||
      this.state.view === 'blind-session' ||
      this.state.view === 'blind-select'
    ) {
      return false;
    }
    if (context.originView !== undefined && context.originView !== this.state.view) {
      return false;
    }
    if (this.state.view === 'node') {
      if (context.originNodeId !== undefined && context.originNodeId !== this.state.currentNodeId) {
        return false;
      }
      if (context.originTreeId !== undefined && context.originTreeId !== this.state.currentTreeId) {
        return false;
      }
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // 生成任务
  // ---------------------------------------------------------------------------

  private async launchGeneration<T extends GenerationTask>(
    task: T,
    input: GenerationInputFor<T>,
    nodeId: string | null,
    capture: GenerationCapture,
    onResult: (result: GenerationResultFor<T>, baseRevision: number) => Promise<void> | void,
  ): Promise<void> {
    if (this.disposed) {
      return;
    }
    const revision = this.currentRevision;
    if (revision === null) {
      this.setFeedback('error', '学习数据尚未加载，请稍后重试。');
      return;
    }
    const token = ++this.generationToken;
    const controller = new AbortController();
    this.generationAbort = controller;
    this.generationCapture = capture;
    this.patch({
      generation: {
        task,
        phase: 'running',
        nodeId,
        error: null,
        retryable: false,
      },
      feedback: null,
    });

    const run = (async (): Promise<void> => {
      let data: { baseRevision: number; result: GenerationResultFor<T> };
      try {
        data = await this.api.generate<T>(
          { expectedRevision: revision, task, input },
          { signal: controller.signal },
        );
      } catch (error) {
        if (
          token !== this.generationToken ||
          controller.signal.aborted ||
          this.disposed
        ) {
          return;
        }
        if (isAbortError(error)) {
          return;
        }
        let problem = this.toProblem(error, 'generate');
        const isConflict = problem.code === 'REVISION_CONFLICT';
        if (isConflict) {
          await this.loadFresh();
          if (token !== this.generationToken || this.disposed) {
            return;
          }
          problem = {
            ...problem,
            retryable: true,
            currentRevision: this.currentRevision ?? problem.currentRevision,
          };
        }
        const retryable = problem.retryable;
        this.generationAbort = null;
        this.update((state) =>
          token === this.generationToken
            ? {
                ...state,
                generation: {
                  task,
                  phase: 'failed',
                  nodeId,
                  error: problem,
                  retryable,
                },
              }
            : state,
        );
        return;
      }

      if (token !== this.generationToken || controller.signal.aborted || this.disposed) {
        return;
      }
      if (data.baseRevision !== revision) {
        await this.loadFresh();
        if (token !== this.generationToken || this.disposed) {
          return;
        }
        this.generationAbort = null;
        const conflictProblem: LearningProblem = {
          message: '生成期间学习数据已更新，请重试。',
          code: 'REVISION_CONFLICT',
          retryable: true,
          ...(this.currentRevision === null ? {} : { currentRevision: this.currentRevision }),
        };
        this.update((state) =>
          token === this.generationToken
            ? {
                ...state,
                generation: {
                  task,
                  phase: 'failed',
                  nodeId,
                  error: conflictProblem,
                  retryable: true,
                },
              }
            : state,
        );
        return;
      }
      this.generationAbort = null;
      this.generationCapture = null;
      this.update((state) =>
        token === this.generationToken ? { ...state, generation: null } : state,
      );
      try {
        await onResult(data.result, data.baseRevision);
      } catch (error) {
        if (!this.disposed) {
          const problem = this.toProblem(error, 'generate');
          this.setFeedback('error', problem.message);
        }
      }
    })();

    this.activeGenerationRun = run;
    await run;
    if (this.activeGenerationRun === run) {
      this.activeGenerationRun = null;
    }
  }

  private async runAnswerInitial(capture: Extract<GenerationCapture, { task: 'answer-initial' }>): Promise<void> {
    const originView = this.state.view;
    const originTreeId = this.state.currentTreeId;
    const originNodeId = this.state.currentNodeId;
    await this.launchGeneration(
      'answer-initial',
      { question: capture.question },
      null,
      capture,
      (result, baseRevision) => {
        void this.enqueueWrite(
          {
            type: 'create-root',
            question: capture.question,
            answer: {
              markdown: result.markdown,
              concepts: result.concepts,
              suggestedQuestions: result.suggestedQuestions,
            },
          },
          { task: 'answer-initial', originView, originTreeId, originNodeId },
          { expectedRevision: baseRevision },
        );
      },
    );
  }

  private async runAnswerFollowup(
    capture: Extract<GenerationCapture, { task: 'answer-followup' }>,
  ): Promise<void> {
    await this.launchGeneration(
      'answer-followup',
      {
        parentNodeId: capture.parentNodeId,
        anchor: capture.anchor,
        question: capture.question,
      },
      capture.parentNodeId,
      capture,
      (result, baseRevision) => {
        void this.enqueueWrite(
          {
            type: 'create-follow-up',
            parentNodeId: capture.parentNodeId,
            anchor: capture.anchor,
            question: capture.question,
            answer: {
              markdown: result.markdown,
              concepts: result.concepts,
              suggestedQuestions: result.suggestedQuestions,
            },
          },
          {
            task: 'answer-followup',
            targetNodeId: capture.parentNodeId,
            originNodeId: this.state.currentNodeId,
            followUpDraft: {
              nodeId: capture.parentNodeId,
              quote: capture.anchor.quote,
              origin: capture.anchor.origin,
              question: capture.question,
            },
          },
          { expectedRevision: baseRevision },
        );
      },
    );
  }

  private async runAnswerReexplain(
    capture: Extract<GenerationCapture, { task: 'answer-reexplain' }>,
  ): Promise<void> {
    await this.launchGeneration(
      'answer-reexplain',
      {
        nodeId: capture.nodeId,
        baseAnswerVersionId: capture.baseAnswerVersionId,
      },
      capture.nodeId,
      capture,
      (result, baseRevision) => {
        void this.enqueueWrite(
          {
            type: 'append-answer',
            nodeId: capture.nodeId,
            baseAnswerVersionId: capture.baseAnswerVersionId,
            answer: {
              markdown: result.markdown,
              concepts: result.concepts,
              suggestedQuestions: result.suggestedQuestions,
            },
          },
          {
            task: 'answer-reexplain',
            targetNodeId: capture.nodeId,
            originNodeId: this.state.currentNodeId,
          },
          { expectedRevision: baseRevision },
        );
      },
    );
  }

  private async runDiagram(capture: Extract<GenerationCapture, { task: 'diagram' }>): Promise<void> {
    await this.launchGeneration(
      'diagram',
      {
        nodeId: capture.nodeId,
        answerVersionId: capture.answerVersionId,
        focus: capture.focus,
      },
      capture.nodeId,
      capture,
      (result, baseRevision) => {
        if (result.applicable === false) {
          this.patch({ diagramNotice: { nodeId: capture.nodeId, reason: result.reason } });
          return;
        }
        void this.enqueueWrite(
          {
            type: 'save-diagram',
            nodeId: capture.nodeId,
            answerVersionId: capture.answerVersionId,
            focus: capture.focus,
            spec: result.spec,
          },
          {
            task: 'diagram',
            targetNodeId: capture.nodeId,
            originNodeId: this.state.currentNodeId,
          },
          { expectedRevision: baseRevision },
        );
      },
    );
  }

  private async runRetell(capture: Extract<GenerationCapture, { task: 'retell-evaluate' }>): Promise<void> {
    await this.launchGeneration(
      'retell-evaluate',
      {
        nodeId: capture.nodeId,
        answerVersionId: capture.answerVersionId,
        explanation: capture.explanation,
      },
      capture.nodeId,
      capture,
      (result, baseRevision) => {
        void this.enqueueWrite(
          {
            type: 'save-retell',
            nodeId: capture.nodeId,
            answerVersionId: capture.answerVersionId,
            explanation: capture.explanation,
            evaluation: result,
          },
          {
            task: 'retell-evaluate',
            targetNodeId: capture.nodeId,
            originNodeId: this.state.currentNodeId,
            retell: {
              nodeId: capture.nodeId,
              answerVersionId: capture.answerVersionId,
              explanation: capture.explanation,
            },
          },
          { expectedRevision: baseRevision },
        );
      },
    );
  }

  private async runSummary(capture: Extract<GenerationCapture, { task: 'summary-draft' }>): Promise<void> {
    await this.launchGeneration(
      'summary-draft',
      {
        nodeId: capture.nodeId,
        baseAnswerVersionId: capture.baseAnswerVersionId,
      },
      capture.nodeId,
      capture,
      (result) => {
        this.patch({
          summaryDraft: {
            nodeId: capture.nodeId,
            baseAnswerVersionId: capture.baseAnswerVersionId,
            text: result.text,
            error: null,
          },
        });
      },
    );
  }

  private async runReviewDraft(
    capture: Extract<GenerationCapture, { task: 'review-draft' }>,
  ): Promise<void> {
    await this.launchGeneration(
      'review-draft',
      {
        nodeId: capture.nodeId,
        sourceAnswerVersionId: capture.answerVersionId,
      },
      capture.nodeId,
      capture,
      (result) => {
        this.patch({
          reviewDraft: {
            nodeId: capture.nodeId,
            answerVersionId: capture.answerVersionId,
            question: result.question,
            referenceAnswer: result.referenceAnswer,
            explanation: result.explanation,
            error: null,
          },
        });
      },
    );
  }

  // ---------------------------------------------------------------------------
  // 写队列
  // ---------------------------------------------------------------------------

  private enqueueWrite(
    mutation: Mutation,
    context: CommitContext,
    options: { expectedRevision?: number; requestId?: string; timeZone?: string } = {},
  ): Promise<WriteOutcome> {
    if (this.disposed) {
      return Promise.resolve({ ok: false, error: null, unknown: false, blocked: true });
    }
    if (this.state.importing || this.writePaused) {
      this.setFeedback('error', '导入进行中，暂不能写入。');
      return Promise.resolve({ ok: false, error: null, unknown: false, blocked: true });
    }
    if (this.activeItem !== null && this.state.write !== null && this.state.write.status !== 'saving') {
      this.setFeedback('error', '有尚未处理的保存，请先重试、查询确认或关闭。');
      return Promise.resolve({ ok: false, error: null, unknown: false, blocked: true });
    }
    const expectedRevision = options.expectedRevision ?? this.currentRevision;
    if (expectedRevision === null) {
      this.setFeedback('error', '学习数据尚未加载，请稍后重试。');
      return Promise.resolve({ ok: false, error: null, unknown: false, blocked: true });
    }
    let resolveFn: (outcome: WriteOutcome) => void = () => {};
    const promise = new Promise<WriteOutcome>((resolve) => {
      resolveFn = resolve;
    });
    const item: QueuedWrite = {
      requestId: options.requestId ?? this.requestIdSource(),
      expectedRevision,
      timeZone: options.timeZone ?? this.api.timeZone(),
      mutation,
      context,
      baseline: this.state.snapshot,
      conflictRetries: 0,
      resolve: resolveFn,
      settled: false,
    };
    this.writeQueue.push(item);
    this.patch({ queuedWriteCount: this.writeQueue.length });
    this.pumpWrites();
    return promise;
  }

  private toWriteState(
    item: QueuedWrite,
    status: WriteState['status'],
    error: LearningProblem | null,
  ): WriteState {
    return {
      requestId: item.requestId,
      expectedRevision: item.expectedRevision,
      mutation: item.mutation,
      status,
      error,
    };
  }

  private resolveItem(item: QueuedWrite, outcome: WriteOutcome): void {
    if (item.settled) {
      return;
    }
    item.settled = true;
    item.resolve(outcome);
  }

  private pumpWrites(): void {
    if (
      this.disposed ||
      this.writePaused ||
      this.state.importing ||
      this.activeItem !== null ||
      this.activeAttemptPromise !== null
    ) {
      return;
    }
    const next = this.writeQueue.shift();
    if (next === undefined) {
      if (this.state.queuedWriteCount !== 0) {
        this.patch({ queuedWriteCount: 0 });
      }
      return;
    }
    this.activeItem = next;
    this.patch({
      queuedWriteCount: this.writeQueue.length,
      write: this.toWriteState(next, 'saving', null),
    });
    void this.beginWriteAttempt(next);
  }

  private beginWriteAttempt(item: QueuedWrite): Promise<void> {
    const attempt = this.processActiveWrite(item).finally(() => {
      this.activeAttemptPromise = null;
      if (!this.disposed && this.activeItem === null) {
        this.pumpWrites();
      }
    });
    this.activeAttemptPromise = attempt;
    return attempt;
  }

  private async processActiveWrite(item: QueuedWrite): Promise<void> {
    for (;;) {
      try {
        const data = await this.api.commit(
          {
            expectedRevision: item.expectedRevision,
            requestId: item.requestId,
            mutation: item.mutation,
            timeZone: item.timeZone,
          },
          { signal: this.lifecycleAbort.signal },
        );
        if (this.disposed) {
          return;
        }
        await this.finishWriteSuccess(item, data.snapshot, data.result);
        return;
      } catch (error) {
        if (this.disposed) {
          return;
        }
        if (isAbortError(error)) {
          return;
        }
        let problem = this.toProblem(error, 'write');
        if (problem.code === 'REVISION_CONFLICT' && item.conflictRetries < 1) {
          item.conflictRetries += 1;
          await this.loadFresh();
          if (this.disposed) {
            return;
          }
          if (this.state.loadError !== null) {
            problem = { ...problem, retryable: true };
            await this.failActiveWrite(item, problem);
            return;
          }
          const latest = this.state.snapshot;
          item.expectedRevision = latest?.revision ?? item.expectedRevision;
          item.requestId = this.requestIdSource();
          item.timeZone = this.api.timeZone();
          item.baseline = latest;
          this.patch({
            write: this.toWriteState(item, 'saving', null),
            feedback: null,
          });
          continue;
        }
        if (problem.code === 'REVISION_CONFLICT') {
          problem = { ...problem, retryable: true };
        }
        await this.failActiveWrite(item, problem);
        return;
      }
    }
  }

  private async failActiveWrite(item: QueuedWrite, problem: LearningProblem): Promise<void> {
    if (problem.code === 'NOT_DUE' && item.mutation.type === 'rate-review') {
      await this.loadFresh();
      if (this.disposed) {
        return;
      }
      const session = this.state.reviewSession;
      if (session !== null && session.questionId === item.mutation.questionId) {
        this.patch({
          reviewSession: null,
          view: this.state.view === 'review-session' ? 'review-center' : this.state.view,
        });
      }
      this.patch({ feedback: { kind: 'error', message: problem.message } });
      this.activeItem = null;
      this.patch({ write: null });
      this.resolveItem(item, { ok: false, error: problem, unknown: false });
      return;
    }
    if (
      problem.code === 'NOT_FOUND' ||
      problem.code === 'PRECONDITION_FAILED' ||
      problem.code === 'IDEMPOTENCY_KEY_REUSED'
    ) {
      await this.loadFresh();
      if (this.disposed) {
        return;
      }
    }
    const status: WriteState['status'] = problem.unknownOutcome === true ? 'unknown' : 'failed';
    this.patch({ write: this.toWriteState(item, status, problem) });
    this.resolveItem(item, {
      ok: false,
      error: problem,
      unknown: status === 'unknown',
    });
  }

  private async finishWriteSuccess(
    item: QueuedWrite,
    snapshot: LearningSnapshot,
    result: MutationResult,
  ): Promise<void> {
    this.applySnapshot(snapshot);
    await this.finalizeWriteSuccess(item, result);
    this.activeItem = null;
    this.patch({ write: null, queuedWriteCount: this.writeQueue.length });
    this.resolveItem(item, { ok: true, snapshot: this.state.snapshot ?? snapshot, result });
  }

  private matchingFollowUpDraft(item: QueuedWrite): boolean {
    const mutation = item.mutation;
    if (mutation.type !== 'create-follow-up') {
      return false;
    }
    const draft = this.state.followUpDrafts[mutation.parentNodeId];
    return (
      draft !== undefined &&
      sameAnchor(draft.anchor, mutation.anchor) &&
      draft.question.trim() === mutation.question.trim()
    );
  }

  private async finalizeWriteSuccess(item: QueuedWrite, result: MutationResult): Promise<void> {
    const mutation = item.mutation;
    const context = item.context;
    switch (mutation.type) {
      case 'create-root': {
        const matches = this.state.rootQuestionDraft.trim() === mutation.question.trim();
        if (matches) {
          this.patch({ rootQuestionDraft: '', rootQuestionError: null });
        }
        if (
          result.nodeId !== undefined &&
          result.nodeId !== null &&
          matches &&
          this.canAutoOpenRootResult(context)
        ) {
          this.openNodeInternal(result.nodeId, {}, true);
          this.patch({ completedResult: null });
        } else if (result.nodeId !== undefined && result.nodeId !== null) {
          this.setCompletedResult({
            task: 'answer-initial',
            treeId: result.treeId ?? null,
            nodeId: result.nodeId,
            answerVersionId: result.answerVersionId ?? null,
            message: '回答已生成并保存。',
          });
        }
        break;
      }
      case 'create-follow-up': {
        const matches = this.matchingFollowUpDraft(item);
        if (matches) {
          const drafts = { ...this.state.followUpDrafts };
          delete drafts[mutation.parentNodeId];
          this.patch({
            followUpDrafts: drafts,
            followUpEditorNodeId:
              this.state.followUpEditorNodeId === mutation.parentNodeId
                ? null
                : this.state.followUpEditorNodeId,
          });
        }
        if (
          result.nodeId !== undefined &&
          result.nodeId !== null &&
          matches &&
          this.state.currentNodeId === mutation.parentNodeId &&
          this.state.view === 'node'
        ) {
          this.openNodeInternal(result.nodeId, {}, true);
          this.patch({ completedResult: null });
        } else if (result.nodeId !== undefined && result.nodeId !== null) {
          this.setCompletedResult({
            task: 'answer-followup',
            treeId: result.treeId ?? null,
            nodeId: result.nodeId,
            answerVersionId: result.answerVersionId ?? null,
            message: '追问回答已生成并保存。',
          });
        }
        break;
      }
      case 'append-answer': {
        const staleEditors: Partial<LearningClientState> = {};
        if (this.state.summaryDraft?.nodeId === mutation.nodeId) {
          staleEditors.summaryDraft = null;
        }
        if (this.state.reviewDraft?.nodeId === mutation.nodeId) {
          staleEditors.reviewDraft = null;
        }
        if (this.state.retellSession?.nodeId === mutation.nodeId) {
          staleEditors.retellSession = null;
        }
        if (this.state.diagramNotice?.nodeId === mutation.nodeId) {
          staleEditors.diagramNotice = null;
        }
        if (Object.keys(staleEditors).length > 0) {
          delete this.retellDrafts[mutation.nodeId];
          this.patch(staleEditors);
        }
        if (this.state.currentNodeId === mutation.nodeId && this.state.view === 'node') {
          this.openNodeInternal(mutation.nodeId, { answerVersionId: null }, true);
          this.patch({ completedResult: null });
        } else {
          this.setCompletedResult({
            task: 'answer-reexplain',
            treeId: result.treeId ?? null,
            nodeId: mutation.nodeId,
            answerVersionId: result.answerVersionId ?? null,
            message: '新的回答版本已保存。',
          });
        }
        break;
      }
      case 'save-diagram': {
        if (
          this.state.currentNodeId === mutation.nodeId &&
          this.state.view === 'node' &&
          (this.state.viewedAnswerVersionId === null ||
            this.state.viewedAnswerVersionId === mutation.answerVersionId)
        ) {
          this.patch({ completedResult: null });
        } else {
          this.setCompletedResult({
            task: 'diagram',
            treeId: result.treeId ?? null,
            nodeId: mutation.nodeId,
            answerVersionId: mutation.answerVersionId,
            message: '图示已保存。',
          });
        }
        break;
      }
      case 'save-retell': {
        const retellContext = context.retell;
        const session = this.state.retellSession;
        const sameSession =
          session !== null &&
          session.nodeId === mutation.nodeId &&
          session.answerVersionId === mutation.answerVersionId;
        if (sameSession) {
          const draft = this.retellDrafts[mutation.nodeId];
          if (
            draft !== undefined &&
            draft.answerVersionId === mutation.answerVersionId &&
            draft.explanation.trim() === mutation.explanation.trim()
          ) {
            delete this.retellDrafts[mutation.nodeId];
          }
          this.patch({
            retellSession: {
              ...session,
              explanation: mutation.explanation,
              completed: true,
              error: null,
            },
          });
          this.patch({ completedResult: null });
        } else if (
          retellContext !== undefined &&
          this.state.currentNodeId === mutation.nodeId
        ) {
          this.setCompletedResult({
            task: 'retell-evaluate',
            treeId: result.treeId ?? null,
            nodeId: mutation.nodeId,
            answerVersionId: mutation.answerVersionId,
            message: '复述评判已保存。',
          });
        } else {
          this.setCompletedResult({
            task: 'retell-evaluate',
            treeId: result.treeId ?? null,
            nodeId: mutation.nodeId,
            answerVersionId: result.answerVersionId ?? mutation.answerVersionId,
            message: '复述评判已保存。',
          });
        }
        break;
      }
      case 'append-summary': {
        if (this.state.summaryDraft !== null && this.state.summaryDraft.nodeId === mutation.nodeId) {
          this.patch({ summaryDraft: null });
        }
        this.patch({ feedback: { kind: 'success', message: '摘要已保存到父节点。' } });
        if (this.state.currentNodeId !== mutation.nodeId && result.nodeId !== undefined) {
          this.setCompletedResult({
            task: 'summary-draft',
            treeId: result.treeId ?? null,
            nodeId: result.nodeId,
            answerVersionId: null,
            message: '摘要已写入父节点。',
          });
        }
        break;
      }
      case 'create-review-question': {
        if (
          this.state.reviewDraft !== null &&
          this.state.reviewDraft.nodeId === mutation.nodeId
        ) {
          this.patch({ reviewDraft: null });
        }
        this.patch({ feedback: { kind: 'success', message: '复习问题已保存。' } });
        if (this.state.currentNodeId !== mutation.nodeId) {
          this.setCompletedResult({
            task: 'review-draft',
            treeId: result.treeId ?? null,
            nodeId: mutation.nodeId,
            answerVersionId: result.answerVersionId ?? mutation.answerVersionId,
            message: '复习问题已创建。',
          });
        }
        break;
      }
      case 'set-understanding': {
        break;
      }
      case 'rate-review': {
        const session = this.state.reviewSession;
        if (session !== null && session.questionId === mutation.questionId) {
          this.patch({
            reviewSession: null,
            view: this.state.view === 'review-session' ? 'review-center' : this.state.view,
            feedback: { kind: 'success', message: '评分已保存，复习计划已更新。' },
          });
        }
        break;
      }
      case 'save-blind-test': {
        this.patch({
          blindSession: null,
          blindSelection: [],
          blindSelectError: null,
          view: 'blind-result',
          feedback: { kind: 'success', message: '盲测结果已保存。' },
        });
        break;
      }
      case 'create-topic': {
        if (this.state.topicDraft.name.trim() === mutation.name.trim()) {
          this.patch({ topicDraft: { name: '', error: null } });
        }
        this.patch({ feedback: { kind: 'success', message: '分类已创建。' } });
        break;
      }
      case 'rename-topic': {
        if (
          this.state.renameTopicDraft !== null &&
          this.state.renameTopicDraft.topicId === mutation.topicId
        ) {
          this.patch({ renameTopicDraft: null });
        }
        this.patch({ feedback: { kind: 'success', message: '分类已重命名。' } });
        break;
      }
      case 'delete-topic': {
        this.patch({
          deleteTopicConfirmId:
            this.state.deleteTopicConfirmId === mutation.topicId
              ? null
              : this.state.deleteTopicConfirmId,
          renameTopicDraft:
            this.state.renameTopicDraft?.topicId === mutation.topicId
              ? null
              : this.state.renameTopicDraft,
          topicFilter:
            this.state.topicFilter.kind === 'topic' &&
            this.state.topicFilter.topicId === mutation.topicId
              ? { kind: 'all' }
              : this.state.topicFilter,
          feedback: { kind: 'success', message: '分类已删除，相关学习脉络已归入未分类。' },
        });
        break;
      }
      case 'assign-tree-topic': {
        this.patch({ feedback: { kind: 'success', message: '已更新分类。' } });
        break;
      }
    }
  }

  private async retryWriteInternal(): Promise<void> {
    const item = this.activeItem;
    const write = this.state.write;
    if (item === null || write === null || write.status === 'saving') {
      return;
    }
    if (this.disposed || this.state.importing || this.writePaused) {
      return;
    }
    if (write.error?.code === 'REVISION_CONFLICT') {
      await this.loadFresh();
      if (this.disposed) {
        return;
      }
      item.expectedRevision = this.state.snapshot?.revision ?? item.expectedRevision;
      item.requestId = this.requestIdSource();
      item.timeZone = this.api.timeZone();
      item.baseline = this.state.snapshot;
      item.conflictRetries = 0;
    }
    this.patch({ write: this.toWriteState(item, 'saving', null), feedback: null });
    await this.beginWriteAttempt(item);
  }

  private async confirmWriteInternal(): Promise<void> {
    const item = this.activeItem;
    const write = this.state.write;
    if (item === null || write === null || write.status === 'saving') {
      return;
    }
    if (this.disposed) {
      return;
    }
    if (this.state.importing || this.writePaused) {
      return;
    }
    this.patch({ feedback: null });
    await this.loadFresh();
    if (this.disposed) {
      return;
    }
    if (this.state.loadError !== null) {
      return;
    }
    const after = this.state.snapshot;
    if (after === null || this.state.write === null || this.state.write.requestId !== item.requestId) {
      return;
    }
    const reconciled = this.reconcileMutation(item.baseline, after, item.mutation);
    if (reconciled.applied) {
      await this.finishWriteSuccess(item, after, reconciled.result);
      this.pumpWrites();
      return;
    }
    const problem: LearningProblem = {
      message: '查询确认：本次保存尚未写入，可重试。',
      code: 'STORAGE_FAILED',
      retryable: true,
    };
    this.patch({ write: this.toWriteState(item, 'failed', problem) });
    this.resolveItem(item, { ok: false, error: problem, unknown: false });
  }

  private reconcileMutation(
    baseline: LearningSnapshot | null,
    after: LearningSnapshot,
    mutation: Mutation,
  ): { applied: boolean; result: MutationResult } {
    const before = baseline?.data ?? createEmptyLearningData();
    const data = after.data;
    const beforeNodeIds = new Set(before.nodes.map((node) => node.id));
    const beforeTreeIds = new Set(before.trees.map((tree) => tree.id));
    const beforeQuestionIds = new Set(before.reviewQuestions.map((question) => question.id));
    const beforeReviewRecordIds = new Set(before.reviewRecords.map((record) => record.id));
    const beforeBlindIds = new Set(before.blindTests.map((record) => record.id));
    const beforeTopicIds = new Set(before.topics.map((topic) => topic.id));

    switch (mutation.type) {
      case 'create-root': {
        for (const tree of data.trees) {
          if (beforeTreeIds.has(tree.id)) {
            continue;
          }
          const root = data.nodes.find((node) => node.id === tree.rootNodeId);
          if (root !== undefined && root.question.trim() === mutation.question.trim()) {
            return {
              applied: true,
              result: {
                treeId: tree.id,
                nodeId: root.id,
                answerVersionId: root.activeAnswerVersionId,
              },
            };
          }
        }
        break;
      }
      case 'create-follow-up': {
        for (const node of data.nodes) {
          if (beforeNodeIds.has(node.id)) {
            continue;
          }
          if (
            node.parentId === mutation.parentNodeId &&
            node.question.trim() === mutation.question.trim() &&
            node.anchor !== null &&
            sameAnchor(node.anchor, mutation.anchor)
          ) {
            return {
              applied: true,
              result: {
                treeId: node.treeId,
                nodeId: node.id,
                answerVersionId: node.activeAnswerVersionId,
              },
            };
          }
        }
        break;
      }
      case 'append-answer': {
        const node = data.nodes.find((item) => item.id === mutation.nodeId);
        const beforeNode = before.nodes.find((item) => item.id === mutation.nodeId);
        if (node !== undefined) {
          const beforeAnswerIds = new Set(beforeNode?.answers.map((answer) => answer.id) ?? []);
          const added = node.answers.find(
            (answer) =>
              !beforeAnswerIds.has(answer.id) &&
              answer.kind === 'reexplanation' &&
              answer.markdown === mutation.answer.markdown,
          );
          if (added !== undefined) {
            return {
              applied: true,
              result: {
                treeId: node.treeId,
                nodeId: node.id,
                answerVersionId: added.id,
              },
            };
          }
        }
        break;
      }
      case 'set-understanding': {
        const node = data.nodes.find((item) => item.id === mutation.nodeId);
        if (node !== undefined && node.understanding === mutation.understanding) {
          return {
            applied: true,
            result: { treeId: node.treeId, nodeId: node.id },
          };
        }
        break;
      }
      case 'append-summary': {
        const source = data.nodes.find((node) => node.id === mutation.nodeId);
        const parent =
          source?.parentId === null || source?.parentId === undefined
            ? undefined
            : data.nodes.find((node) => node.id === source.parentId);
        const beforeParent =
          parent === undefined
            ? undefined
            : before.nodes.find((node) => node.id === parent.id);
        if (parent !== undefined) {
          const beforeIds = new Set(beforeParent?.supplements.map((item) => item.id) ?? []);
          const added = parent.supplements.find(
            (item) =>
              !beforeIds.has(item.id) &&
              item.sourceNodeId === mutation.nodeId &&
              item.sourceAnswerVersionId === mutation.baseAnswerVersionId &&
              item.text.trim() === mutation.text.trim(),
          );
          if (added !== undefined) {
            return {
              applied: true,
              result: {
                treeId: parent.treeId,
                nodeId: parent.id,
                supplementId: added.id,
              },
            };
          }
        }
        break;
      }
      case 'save-retell': {
        const node = data.nodes.find((item) => item.id === mutation.nodeId);
        const retell = node?.retell ?? null;
        if (
          node !== undefined &&
          retell !== null &&
          retell.answerVersionId === mutation.answerVersionId &&
          retell.explanation.trim() === mutation.explanation.trim()
        ) {
          return {
            applied: true,
            result: { treeId: node.treeId, nodeId: node.id, retellId: retell.id },
          };
        }
        break;
      }
      case 'save-diagram': {
        const node = data.nodes.find((item) => item.id === mutation.nodeId);
        const answer = node?.answers.find((item) => item.id === mutation.answerVersionId);
        const beforeNode = before.nodes.find((item) => item.id === mutation.nodeId);
        const beforeAnswer = beforeNode?.answers.find(
          (item) => item.id === mutation.answerVersionId,
        );
        const beforeIds = new Set(beforeAnswer?.diagrams.map((item) => item.id) ?? []);
        const added = answer?.diagrams.find((item) => !beforeIds.has(item.id));
        if (node !== undefined && added !== undefined) {
          return {
            applied: true,
            result: {
              treeId: node.treeId,
              nodeId: node.id,
              answerVersionId: mutation.answerVersionId,
              diagramId: added.id,
            },
          };
        }
        break;
      }
      case 'create-review-question': {
        const added = data.reviewQuestions.find(
          (question) =>
            !beforeQuestionIds.has(question.id) &&
            question.sourceNodeId === mutation.nodeId &&
            question.sourceAnswerVersionId === mutation.answerVersionId &&
            question.question.trim() === mutation.question.trim() &&
            question.referenceAnswer.trim() === mutation.referenceAnswer.trim(),
        );
        if (added !== undefined) {
          const node = data.nodes.find((item) => item.id === mutation.nodeId);
          return {
            applied: true,
            result: {
              treeId: node?.treeId,
              nodeId: mutation.nodeId,
              answerVersionId: mutation.answerVersionId,
              reviewQuestionId: added.id,
              dueOn: added.dueOn,
            },
          };
        }
        break;
      }
      case 'rate-review': {
        const added = data.reviewRecords.find(
          (record) =>
            !beforeReviewRecordIds.has(record.id) &&
            record.reviewQuestionId === mutation.questionId &&
            record.rating === mutation.rating,
        );
        if (added !== undefined) {
          const question = data.reviewQuestions.find((item) => item.id === mutation.questionId);
          const source = data.nodes.find((node) => node.id === question?.sourceNodeId);
          return {
            applied: true,
            result: {
              treeId: source?.treeId,
              nodeId: source?.id,
              reviewQuestionId: mutation.questionId,
              reviewRecordId: added.id,
              dueOn: added.dueOn,
            },
          };
        }
        break;
      }
      case 'save-blind-test': {
        const added = data.blindTests.find(
          (record) =>
            !beforeBlindIds.has(record.id) &&
            record.items.length === mutation.items.length &&
            record.items.every(
              (item, index) =>
                item.questionId === mutation.items[index]?.questionId &&
                item.correct === mutation.items[index]?.correct,
            ),
        );
        if (added !== undefined) {
          return { applied: true, result: { blindTestId: added.id } };
        }
        break;
      }
      case 'create-topic': {
        const added = data.topics.find(
          (topic) =>
            !beforeTopicIds.has(topic.id) && topic.name.trim() === mutation.name.trim(),
        );
        if (added !== undefined) {
          return { applied: true, result: { topicId: added.id } };
        }
        break;
      }
      case 'rename-topic': {
        const topic = data.topics.find((item) => item.id === mutation.topicId);
        if (topic !== undefined && topic.name.trim() === mutation.name.trim()) {
          return { applied: true, result: { topicId: topic.id } };
        }
        break;
      }
      case 'delete-topic': {
        const existed = beforeTopicIds.has(mutation.topicId);
        const stillExists = data.topics.some((topic) => topic.id === mutation.topicId);
        if (existed && !stillExists) {
          return { applied: true, result: { topicId: mutation.topicId } };
        }
        break;
      }
      case 'assign-tree-topic': {
        const tree = data.trees.find((item) => item.id === mutation.treeId);
        if (tree !== undefined && tree.topicId === mutation.topicId) {
          return { applied: true, result: { treeId: tree.id, topicId: tree.topicId } };
        }
        break;
      }
    }
    return { applied: false, result: {} };
  }

  // ---------------------------------------------------------------------------
  // 写动作的公共收尾
  // ---------------------------------------------------------------------------

  private async commitMutation(mutation: Mutation, context: CommitContext = {}): Promise<void> {
    if (!this.ensureCanStartWrite()) {
      return;
    }
    this.patch({ feedback: null });
    await this.enqueueWrite(mutation, context);
  }

  // ---------------------------------------------------------------------------
  // 导航、折叠、筛选
  // ---------------------------------------------------------------------------

  /** 重新打开总览。 */
  showOverview(): void {
    this.patch({ view: 'overview', feedback: null, ...this.leaveFocusedSessionsPatch() });
  }

  /** 显示未解问题列表。 */
  showUnresolved(): void {
    this.patch({ view: 'unresolved', feedback: null, ...this.leaveFocusedSessionsPatch() });
  }

  /** 显示学习脉络列表，保留现有草稿。 */
  showThreads(): void {
    this.patch({ view: 'threads', feedback: null, ...this.leaveFocusedSessionsPatch() });
  }

  /** 显示分类管理页，保留现有分类与重命名草稿。 */
  showTopics(): void {
    this.patch({ view: 'topics', feedback: null, ...this.leaveFocusedSessionsPatch() });
  }

  /** 显示数据管理页，保留现有草稿与进行中的界面状态。 */
  showData(): void {
    this.patch({ view: 'data', feedback: null, ...this.leaveFocusedSessionsPatch() });
  }

  /** 显示复习页并关闭当前复习会话。 */
  showReviewCenter(): void {
    this.patch({
      view: 'review-center',
      reviewSession: null,
      feedback: null,
      ...this.clearBlindSessionPatch(),
    });
  }

  /** 打开学习脉络，恢复最后查看节点或回退根节点。 */
  openTree(treeId: string): void {
    const snapshot = this.state.snapshot;
    const tree = this.findTree(treeId);
    if (snapshot === null || tree === null) {
      this.setFeedback('error', '学习脉络不存在，请刷新后重试。');
      return;
    }
    const stored = this.lastViewed.get(treeId);
    const storedNode =
      stored === null
        ? undefined
        : snapshot.data.nodes.find(
            (node) => node.id === stored && node.treeId === treeId,
          );
    const target = storedNode?.id ?? tree.rootNodeId;
    if (!this.openNodeInternal(target, {}, true)) {
      this.setFeedback('error', '学习脉络节点不存在，请刷新后重试。');
      return;
    }
    this.patch({ feedback: null, ...this.leaveFocusedSessionsPatch() });
  }

  /** 打开节点并定位到可选的历史回答版本。 */
  openNode(nodeId: string, options: OpenNodeOptions = {}): void {
    const existing = this.findNode(nodeId);
    if (existing === null) {
      this.setFeedback('error', '学习脉络节点不存在，请刷新后重试。');
      return;
    }
    if (this.openNodeInternal(nodeId, options, true)) {
      this.patch({ feedback: null, ...this.leaveFocusedSessionsPatch() });
    }
  }

  /** 返回当前学习脉络根节点。 */
  returnToRoot(): void {
    const tree = this.findTree(this.state.currentTreeId);
    if (tree === null) {
      this.setFeedback('error', '当前没有打开的学习脉络。');
      return;
    }
    if (this.openNodeInternal(tree.rootNodeId, {}, true)) {
      this.patch({ feedback: null, ...this.leaveFocusedSessionsPatch() });
    }
  }

  /** 选择当前节点显示的回答版本。 */
  selectAnswerVersion(answerVersionId: string | null): void {
    const node = this.findNode(this.state.currentNodeId);
    if (node === null) {
      return;
    }
    if (
      answerVersionId !== null &&
      !node.answers.some((answer) => answer.id === answerVersionId)
    ) {
      return;
    }
    this.patch({ viewedAnswerVersionId: answerVersionId, feedback: null });
  }

  /** 折叠或展开节点分支。当前路径上的节点不可折叠。 */
  toggleNodeCollapsed(nodeId: string): void {
    this.setNodeCollapsed(nodeId, !this.state.collapsedNodeIds.has(nodeId));
  }

  /** 设置节点分支折叠状态。 */
  setNodeCollapsed(nodeId: string, collapsed: boolean): void {
    if (this.findNode(nodeId) === null) {
      return;
    }
    if (collapsed && isNodeOnCurrentPath(this.state, nodeId)) {
      return;
    }
    const next = new Set(this.state.collapsedNodeIds);
    if (collapsed) {
      next.add(nodeId);
    } else {
      next.delete(nodeId);
    }
    this.patch({ collapsedNodeIds: next });
  }

  /** 设置分类筛选。指向不存在分类时回退全部分类。 */
  setTopicFilter(filter: TopicFilter): void {
    let next = filter;
    if (next.kind === 'topic') {
      const topicId = next.topicId;
      if (
        this.state.snapshot !== null &&
        !this.state.snapshot.data.topics.some((topic) => topic.id === topicId)
      ) {
        next = { kind: 'all' };
      }
    }
    this.patch({ topicFilter: next, feedback: null });
  }

  dismissFeedback(): void {
    this.patch({ feedback: null });
  }

  dismissCompletedResult(): void {
    this.patch({ completedResult: null });
  }

  openCompletedResult(): void {
    const notice = this.state.completedResult;
    if (notice === null) {
      return;
    }
    if (notice.nodeId === null) {
      this.patch({ completedResult: null });
      return;
    }
    if (this.openNodeInternal(
      notice.nodeId,
      notice.answerVersionId === null ? {} : { answerVersionId: notice.answerVersionId },
      true,
    )) {
      this.patch({
        completedResult: null,
        feedback: null,
        ...this.leaveFocusedSessionsPatch(),
      });
    } else {
      this.patch({
        completedResult: null,
        feedback: { kind: 'error', message: '结果节点已不存在，请刷新后重试。' },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 根问题与追问
  // ---------------------------------------------------------------------------

  setRootQuestionDraft(value: string): void {
    if (this.isWriteActiveFor('create-root')) {
      return;
    }
    this.patch({
      rootQuestionDraft: value,
      rootQuestionError: null,
      ...(this.state.generation?.phase === 'failed' &&
      this.state.generation.task === 'answer-initial'
        ? { generation: null }
        : {}),
    });
  }

  async submitRootQuestion(): Promise<void> {
    if (!this.ensureCanStartGeneration()) {
      return;
    }
    const question = this.state.rootQuestionDraft.trim();
    if (question.length === 0) {
      this.patch({ rootQuestionError: '根问题不能为空。' });
      return;
    }
    this.patch({ rootQuestionError: null, feedback: null });
    await this.runAnswerInitial({ task: 'answer-initial', question });
  }

  beginFollowUp(input: FollowUpAnchorInput): void {
    if (this.disposed) {
      return;
    }
    if (this.isGenerationRunning()) {
      this.setFeedback('error', '当前有生成任务正在进行，请等待完成或取消。');
      return;
    }
    if (this.state.importing || this.writePaused) {
      this.setFeedback('error', '当前暂不能编辑追问，请稍后重试。');
      return;
    }
    const node = input.nodeId === undefined ? this.findNode(this.state.currentNodeId) : this.findNode(input.nodeId);
    if (node === null) {
      this.setFeedback('error', '请先打开一个节点。');
      return;
    }
    if (this.isWriteActiveFor('create-follow-up', (mutation) => mutation.type === 'create-follow-up' && mutation.parentNodeId === node.id)) {
      this.setFeedback('error', '追问正在保存或等待处理，请稍候。');
      return;
    }
    if (input.quote.trim().length === 0) {
      this.setFeedback('error', '须选择非空文本。');
      return;
    }
    const answerVersionId = input.answerVersionId ?? node.activeAnswerVersionId;
    if (!node.answers.some((answer) => answer.id === answerVersionId)) {
      this.setFeedback('error', '回答版本不存在，请刷新后重试。');
      return;
    }
    if (answerVersionId !== node.activeAnswerVersionId) {
      this.setFeedback('error', '只有活动回答可以发起追问。');
      return;
    }
    const anchor: Anchor = {
      answerVersionId,
      origin: input.origin,
      quote: input.quote,
    };
    if (input.contextBefore !== undefined && input.contextBefore.trim().length > 0) {
      anchor.contextBefore = input.contextBefore;
    }
    if (input.contextAfter !== undefined && input.contextAfter.trim().length > 0) {
      anchor.contextAfter = input.contextAfter;
    }
    const existing = this.state.followUpDrafts[node.id];
    const sameExisting =
      existing !== undefined &&
      existing.anchor.origin === anchor.origin &&
      existing.anchor.answerVersionId === anchor.answerVersionId &&
      existing.anchor.quote === anchor.quote &&
      existing.anchor.contextBefore === anchor.contextBefore &&
      existing.anchor.contextAfter === anchor.contextAfter;
    const draft: FollowUpDraft = sameExisting
      ? { ...existing, anchor }
      : { nodeId: node.id, anchor, question: '', error: null };
    const generationClear =
      this.state.generation?.phase === 'failed' &&
      this.state.generation.task === 'answer-followup' &&
      this.state.generation.nodeId === node.id
        ? { generation: null }
        : {};
    this.patch({
      followUpDrafts: { ...this.state.followUpDrafts, [node.id]: draft },
      followUpEditorNodeId: node.id,
      feedback: null,
      ...generationClear,
    });
  }

  openFollowUpEditor(): void {
    const nodeId = this.state.currentNodeId;
    if (nodeId === null || this.state.followUpDrafts[nodeId] === undefined) {
      return;
    }
    this.patch({ followUpEditorNodeId: nodeId, feedback: null });
  }

  closeFollowUpEditor(): void {
    this.patch({ followUpEditorNodeId: null });
  }

  discardFollowUpDraft(nodeId?: string): void {
    const targetId = nodeId ?? this.state.currentNodeId;
    if (targetId === null || this.state.followUpDrafts[targetId] === undefined) {
      return;
    }
    if (this.isGenerationRunning() && this.generationCapture?.task === 'answer-followup' && this.generationCapture.parentNodeId === targetId) {
      this.setFeedback('error', '生成进行中，请先取消或等待完成。');
      return;
    }
    if (this.isWriteActiveFor('create-follow-up', (mutation) => mutation.type === 'create-follow-up' && mutation.parentNodeId === targetId)) {
      this.setFeedback('error', '追问正在保存或等待处理，请稍候。');
      return;
    }
    const drafts = { ...this.state.followUpDrafts };
    delete drafts[targetId];
    this.patch({
      followUpDrafts: drafts,
      followUpEditorNodeId:
        this.state.followUpEditorNodeId === targetId ? null : this.state.followUpEditorNodeId,
      ...(this.state.generation?.phase === 'failed' &&
      this.state.generation.task === 'answer-followup' &&
      this.state.generation.nodeId === targetId
        ? { generation: null }
        : {}),
    });
  }

  setFollowUpQuestion(value: string): void {
    const nodeId = this.state.currentNodeId;
    if (nodeId === null) {
      return;
    }
    const draft = this.state.followUpDrafts[nodeId];
    if (draft === undefined) {
      return;
    }
    if (this.isWriteActiveFor('create-follow-up', (mutation) => mutation.type === 'create-follow-up' && mutation.parentNodeId === nodeId)) {
      return;
    }
    const generationRunning =
      this.state.generation?.phase === 'running' &&
      this.state.generation.task === 'answer-followup' &&
      this.state.generation.nodeId === nodeId;
    if (generationRunning) {
      return;
    }
    const nextDraft: FollowUpDraft = { ...draft, question: value, error: null };
    const generationClear =
      this.state.generation?.phase === 'failed' &&
      this.state.generation.task === 'answer-followup' &&
      this.state.generation.nodeId === nodeId
        ? { generation: null }
        : {};
    this.patch({
      followUpDrafts: { ...this.state.followUpDrafts, [nodeId]: nextDraft },
      ...generationClear,
    });
  }

  applySuggestedQuestion(text: string): void {
    const nodeId = this.state.currentNodeId;
    if (nodeId === null) {
      return;
    }
    const draft = this.state.followUpDrafts[nodeId];
    if (draft === undefined) {
      return;
    }
    if (this.isWriteActiveFor('create-follow-up', (mutation) => mutation.type === 'create-follow-up' && mutation.parentNodeId === nodeId)) {
      return;
    }
    if (this.state.generation?.phase === 'running') {
      return;
    }
    const generationClear =
      this.state.generation?.phase === 'failed' &&
      this.state.generation.task === 'answer-followup' &&
      this.state.generation.nodeId === nodeId
        ? { generation: null }
        : {};
    this.patch({
      followUpDrafts: {
        ...this.state.followUpDrafts,
        [nodeId]: { ...draft, question: text, error: null },
      },
      ...generationClear,
    });
  }

  async submitFollowUp(): Promise<void> {
    if (!this.ensureCanStartGeneration()) {
      return;
    }
    const nodeId = this.state.currentNodeId;
    if (nodeId === null) {
      this.setFeedback('error', '请先打开一个节点。');
      return;
    }
    const draft = this.state.followUpDrafts[nodeId];
    if (draft === undefined) {
      this.setFeedback('error', '请先选择要追问的文本或概念。');
      return;
    }
    const question = draft.question.trim();
    if (question.length === 0) {
      this.patch({
        followUpDrafts: {
          ...this.state.followUpDrafts,
          [nodeId]: { ...draft, error: '追问不能为空。' },
        },
      });
      return;
    }
    if (draft.anchor.quote.trim().length === 0) {
      this.patch({
        followUpDrafts: {
          ...this.state.followUpDrafts,
          [nodeId]: { ...draft, error: '须选择非空文本。' },
        },
      });
      return;
    }
    const node = this.findNode(nodeId);
    if (node === null) {
      this.setFeedback('error', '学习脉络节点不存在，请刷新后重试。');
      return;
    }
    if (!node.answers.some((answer) => answer.id === draft.anchor.answerVersionId) || node.activeAnswerVersionId !== draft.anchor.answerVersionId) {
      this.patch({
        followUpDrafts: {
          ...this.state.followUpDrafts,
          [nodeId]: { ...draft, error: '回答已更新，请重新选择追问文本。' },
        },
      });
      return;
    }
    this.patch({
      followUpDrafts: {
        ...this.state.followUpDrafts,
        [nodeId]: { ...draft, error: null },
      },
      feedback: null,
    });
    await this.runAnswerFollowup({
      task: 'answer-followup',
      parentNodeId: nodeId,
      anchor: cloneAnchor(draft.anchor),
      question,
    });
  }

  // ---------------------------------------------------------------------------
  // 理解状态、重新解释、图示、复述、摘要、复习草稿
  // ---------------------------------------------------------------------------

  async setUnderstanding(nodeId: string, understanding: UnderstandingState): Promise<void> {
    const node = this.findNode(nodeId);
    if (node === null) {
      this.setFeedback('error', '学习脉络节点不存在，请刷新后重试。');
      return;
    }
    if (node.understanding === understanding) {
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    await this.commitMutation(
      { type: 'set-understanding', nodeId, understanding },
      { targetNodeId: nodeId, originNodeId: this.state.currentNodeId },
    );
  }

  async requestReexplain(nodeId?: string): Promise<void> {
    if (!this.ensureCanStartGeneration()) {
      return;
    }
    if (nodeId === undefined && this.rejectHistoricalView()) {
      return;
    }
    const node = this.findNode(nodeId ?? this.state.currentNodeId);
    if (node === null) {
      this.setFeedback('error', '请先打开一个有回答的节点。');
      return;
    }
    const active = node.answers.find((answer) => answer.id === node.activeAnswerVersionId);
    if (active === undefined) {
      this.setFeedback('error', '当前节点没有可用的回答版本。');
      return;
    }
    this.patch({ feedback: null });
    await this.runAnswerReexplain({
      task: 'answer-reexplain',
      nodeId: node.id,
      baseAnswerVersionId: active.id,
    });
  }

  async requestDiagram(options: DiagramRequestOptions = {}): Promise<void> {
    if (!this.ensureCanStartGeneration()) {
      return;
    }
    if (options.nodeId === undefined && this.rejectHistoricalView()) {
      return;
    }
    const node = this.findNode(options.nodeId ?? this.state.currentNodeId);
    if (node === null) {
      this.setFeedback('error', '请先打开一个有回答的节点。');
      return;
    }
    const answerVersionId = options.answerVersionId ?? node.activeAnswerVersionId;
    if (answerVersionId !== node.activeAnswerVersionId) {
      this.setFeedback('error', '只有活动回答可以生成图示。');
      return;
    }
    if (!node.answers.some((answer) => answer.id === answerVersionId)) {
      this.setFeedback('error', '回答版本不存在，请刷新后重试。');
      return;
    }
    let focus: DiagramFocus | null = options.focus ?? null;
    if (focus !== null) {
      if (focus.quote.trim().length === 0) {
        focus = null;
      } else {
        focus = {
          quote: focus.quote,
          ...(focus.contextBefore === undefined || focus.contextBefore.trim().length === 0
            ? {}
            : { contextBefore: focus.contextBefore }),
          ...(focus.contextAfter === undefined || focus.contextAfter.trim().length === 0
            ? {}
            : { contextAfter: focus.contextAfter }),
        };
      }
    }
    this.patch({ feedback: null, diagramNotice: null });
    await this.runDiagram({
      task: 'diagram',
      nodeId: node.id,
      answerVersionId,
      focus,
    });
  }

  dismissDiagramNotice(): void {
    this.patch({ diagramNotice: null });
  }

  startRetell(nodeId?: string): void {
    if (this.disposed) {
      return;
    }
    if (this.isGenerationRunning()) {
      this.setFeedback('error', '当前有生成任务正在进行，请等待完成或取消。');
      return;
    }
    if (this.state.importing || this.writePaused) {
      this.setFeedback('error', '当前暂不能进入复述讲解，请稍后重试。');
      return;
    }
    if (nodeId === undefined && this.rejectHistoricalView()) {
      return;
    }
    const node = this.findNode(nodeId ?? this.state.currentNodeId);
    if (node === null) {
      this.setFeedback('error', '请先打开一个节点。');
      return;
    }
    if (this.isWriteActiveFor('save-retell', (mutation) => mutation.type === 'save-retell' && mutation.nodeId === node.id)) {
      this.setFeedback('error', '复述评判正在保存，请稍候。');
      return;
    }
    const existing = this.state.retellSession;
    if (existing !== null && existing.nodeId === node.id) {
      if (existing.completed) {
        this.patch({
          feedback: null,
          retellSession: { ...existing, completed: false, error: null },
        });
      } else {
        this.patch({ feedback: null });
      }
      return;
    }
    if (!node.answers.some((answer) => answer.id === node.activeAnswerVersionId)) {
      this.setFeedback('error', '当前节点没有可用的回答版本。');
      return;
    }
    const draft = this.retellDrafts[node.id];
    const explanation =
      draft !== undefined && draft.answerVersionId === node.activeAnswerVersionId
        ? draft.explanation
        : '';
    this.patch({
      feedback: null,
      retellSession: {
        nodeId: node.id,
        answerVersionId: node.activeAnswerVersionId,
        explanation,
        completed: false,
        error: null,
      },
    });
  }

  setRetellExplanation(text: string): void {
    const session = this.state.retellSession;
    if (session === null) {
      return;
    }
    if (this.isWriteActiveFor('save-retell', (mutation) => mutation.type === 'save-retell' && mutation.nodeId === session.nodeId)) {
      return;
    }
    if (
      this.state.generation?.phase === 'running' &&
      this.state.generation.task === 'retell-evaluate' &&
      this.state.generation.nodeId === session.nodeId
    ) {
      return;
    }
    const nextSession: RetellSessionState = {
      ...session,
      explanation: text,
      error: null,
    };
    this.retellDrafts[session.nodeId] = {
      answerVersionId: session.answerVersionId,
      explanation: text,
    };
    const generationClear =
      this.state.generation?.phase === 'failed' &&
      this.state.generation.task === 'retell-evaluate' &&
      this.state.generation.nodeId === session.nodeId
        ? { generation: null }
        : {};
    this.patch({ retellSession: nextSession, ...generationClear });
  }

  async submitRetell(): Promise<void> {
    if (!this.ensureCanStartGeneration()) {
      return;
    }
    const session = this.state.retellSession;
    if (session === null) {
      this.setFeedback('error', '请先进入复述讲解。');
      return;
    }
    if (this.state.currentNodeId !== session.nodeId) {
      this.setFeedback('error', '请先回到当前复述的节点。');
      return;
    }
    const node = this.findNode(session.nodeId);
    if (node === null) {
      this.setFeedback('error', '学习脉络节点不存在，请刷新后重试。');
      return;
    }
    if (node.activeAnswerVersionId !== session.answerVersionId) {
      this.patch({
        retellSession: {
          ...session,
          completed: false,
          error: '回答已更新，请重新进入复述讲解。',
        },
      });
      return;
    }
    const explanation = session.explanation.trim();
    if (explanation.length === 0) {
      this.patch({
        retellSession: { ...session, completed: false, error: '请输入复述讲解。' },
      });
      return;
    }
    this.patch({
      feedback: null,
      retellSession: { ...session, explanation, completed: false, error: null },
    });
    await this.runRetell({
      task: 'retell-evaluate',
      nodeId: session.nodeId,
      answerVersionId: session.answerVersionId,
      explanation,
    });
  }

  closeRetell(): void {
    const session = this.state.retellSession;
    if (session === null) {
      return;
    }
    if (this.isWriteActiveFor('save-retell', (mutation) => mutation.type === 'save-retell' && mutation.nodeId === session.nodeId)) {
      if (this.state.write?.status === 'saving') {
        this.setFeedback('error', '复述评判正在保存，请稍候。');
      } else {
        this.setFeedback('error', '复述评判保存尚未完成，请先重试或查询确认。');
      }
      return;
    }
    if (
      this.state.generation?.phase === 'running' &&
      this.state.generation.task === 'retell-evaluate' &&
      this.state.generation.nodeId === session.nodeId
    ) {
      this.generationToken += 1;
      this.generationAbort?.abort();
      this.generationAbort = null;
      this.generationCapture = null;
      this.patch({ generation: null, retellSession: null });
      return;
    }
    if (session.completed) {
      const draft = this.retellDrafts[session.nodeId];
      if (draft !== undefined && draft.explanation.trim() === session.explanation.trim()) {
        delete this.retellDrafts[session.nodeId];
      }
    }
    const generationClear =
      this.state.generation?.phase === 'failed' &&
      this.state.generation.task === 'retell-evaluate' &&
      this.state.generation.nodeId === session.nodeId
        ? { generation: null }
        : {};
    this.patch({ retellSession: null, feedback: null, ...generationClear });
  }

  async requestSummary(nodeId?: string): Promise<void> {
    if (!this.ensureCanStartGeneration()) {
      return;
    }
    if (nodeId === undefined && this.rejectHistoricalView()) {
      return;
    }
    const node = this.findNode(nodeId ?? this.state.currentNodeId);
    if (node === null) {
      this.setFeedback('error', '请先打开一个节点。');
      return;
    }
    if (node.parentId === null) {
      this.setFeedback('error', '根节点不能生成摘要。');
      return;
    }
    if (node.understanding !== 'understood') {
      this.setFeedback('error', '只有已理解的非根节点可以生成摘要。');
      return;
    }
    if (!node.answers.some((answer) => answer.id === node.activeAnswerVersionId)) {
      this.setFeedback('error', '当前节点没有可用的回答版本。');
      return;
    }
    this.patch({ feedback: null, summaryDraft: null });
    await this.runSummary({
      task: 'summary-draft',
      nodeId: node.id,
      baseAnswerVersionId: node.activeAnswerVersionId,
    });
  }

  setSummaryDraftText(text: string): void {
    const draft = this.state.summaryDraft;
    if (draft === null) {
      return;
    }
    if (this.isWriteActiveFor('append-summary', (mutation) => mutation.type === 'append-summary' && mutation.nodeId === draft.nodeId)) {
      return;
    }
    this.patch({
      summaryDraft: { ...draft, text, error: null },
    });
  }

  async confirmSummaryDraft(): Promise<void> {
    const draft = this.state.summaryDraft;
    if (draft === null) {
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    const text = draft.text.trim();
    if (text.length === 0) {
      this.patch({ summaryDraft: { ...draft, error: '摘要不能为空。' } });
      return;
    }
    const node = this.findNode(draft.nodeId);
    if (node === null) {
      this.patch({
        summaryDraft: { ...draft, error: '学习脉络节点不存在，请刷新后重试。' },
      });
      return;
    }
    if (node.understanding !== 'understood' || node.parentId === null) {
      this.patch({ summaryDraft: { ...draft, error: '只有已理解的非根节点可以保存摘要。' } });
      return;
    }
    if (node.activeAnswerVersionId !== draft.baseAnswerVersionId) {
      this.patch({ summaryDraft: { ...draft, error: '回答已更新，请重新生成摘要。' } });
      return;
    }
    this.patch({ summaryDraft: { ...draft, error: null }, feedback: null });
    await this.enqueueWrite(
      {
        type: 'append-summary',
        nodeId: draft.nodeId,
        baseAnswerVersionId: draft.baseAnswerVersionId,
        text,
      },
      {
        task: 'summary-draft',
        targetNodeId: node.parentId,
        originNodeId: this.state.currentNodeId,
        summary: { sourceNodeId: draft.nodeId, parentNodeId: node.parentId },
      },
    );
  }

  cancelSummaryDraft(): void {
    const draft = this.state.summaryDraft;
    if (draft === null) {
      return;
    }
    if (this.isWriteActiveFor('append-summary', (mutation) => mutation.type === 'append-summary' && mutation.nodeId === draft.nodeId)) {
      return;
    }
    this.patch({ summaryDraft: null });
  }

  async requestReviewDraft(nodeId?: string): Promise<void> {
    if (!this.ensureCanStartGeneration()) {
      return;
    }
    if (nodeId === undefined && this.rejectHistoricalView()) {
      return;
    }
    const node = this.findNode(nodeId ?? this.state.currentNodeId);
    if (node === null) {
      this.setFeedback('error', '请先打开一个有回答的节点。');
      return;
    }
    if (!node.answers.some((answer) => answer.id === node.activeAnswerVersionId)) {
      this.setFeedback('error', '当前节点没有可用的回答版本。');
      return;
    }
    this.patch({ feedback: null, reviewDraft: null });
    await this.runReviewDraft({
      task: 'review-draft',
      nodeId: node.id,
      answerVersionId: node.activeAnswerVersionId,
    });
  }

  setReviewDraftField(
    field: 'question' | 'referenceAnswer' | 'explanation',
    value: string,
  ): void {
    const draft = this.state.reviewDraft;
    if (draft === null) {
      return;
    }
    if (this.isWriteActiveFor('create-review-question', (mutation) => mutation.type === 'create-review-question' && mutation.nodeId === draft.nodeId)) {
      return;
    }
    this.patch({
      reviewDraft: { ...draft, [field]: value, error: null },
    });
  }

  async confirmReviewDraft(): Promise<void> {
    const draft = this.state.reviewDraft;
    if (draft === null) {
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    const question = draft.question.trim();
    const referenceAnswer = draft.referenceAnswer.trim();
    if (question.length === 0) {
      this.patch({ reviewDraft: { ...draft, error: '问题不能为空。' } });
      return;
    }
    if (referenceAnswer.length === 0) {
      this.patch({ reviewDraft: { ...draft, error: '参考答案不能为空。' } });
      return;
    }
    const node = this.findNode(draft.nodeId);
    if (node === null) {
      this.patch({
        reviewDraft: { ...draft, error: '学习脉络节点不存在，请刷新后重试。' },
      });
      return;
    }
    if (node.activeAnswerVersionId !== draft.answerVersionId) {
      this.patch({ reviewDraft: { ...draft, error: '回答已更新，请重新生成复习问题。' } });
      return;
    }
    this.patch({ reviewDraft: { ...draft, error: null }, feedback: null });
    await this.enqueueWrite(
      {
        type: 'create-review-question',
        nodeId: draft.nodeId,
        answerVersionId: draft.answerVersionId,
        question,
        referenceAnswer,
        explanation: draft.explanation.trim(),
      },
      {
        task: 'review-draft',
        targetNodeId: draft.nodeId,
        originNodeId: this.state.currentNodeId,
      },
    );
  }

  cancelReviewDraft(): void {
    const draft = this.state.reviewDraft;
    if (draft === null) {
      return;
    }
    if (this.isWriteActiveFor('create-review-question', (mutation) => mutation.type === 'create-review-question' && mutation.nodeId === draft.nodeId)) {
      return;
    }
    this.patch({ reviewDraft: null });
  }

  // ---------------------------------------------------------------------------
  // 到期复习会话
  // ---------------------------------------------------------------------------

  openReviewQuestion(questionId: string): void {
    if (this.disposed) {
      return;
    }
    if (this.state.importing || this.writePaused) {
      this.setFeedback('error', '当前暂不能打开复习问题，请稍后重试。');
      return;
    }
    const snapshot = this.state.snapshot;
    const question = snapshot?.data.reviewQuestions.find((item) => item.id === questionId);
    if (snapshot === null || question === undefined) {
      this.setFeedback('error', '复习问题不存在，请刷新后重试。');
      return;
    }
    if (!deriveDueQuestions(snapshot.data, snapshot.today).some((item) => item.id === questionId)) {
      this.setFeedback('error', '该复习问题尚未到期，请刷新到期列表。');
      return;
    }
    this.patch({
      view: 'review-session',
      reviewSession: {
        questionId,
        answerText: '',
        cannotRecall: false,
        revealed: false,
        rating: null,
        error: null,
      },
      feedback: null,
      ...this.clearBlindSessionPatch(),
    });
  }

  setReviewAnswer(text: string): void {
    const session = this.state.reviewSession;
    if (session === null || session.revealed) {
      return;
    }
    if (this.isWriteActiveFor('rate-review', (mutation) => mutation.type === 'rate-review' && mutation.questionId === session.questionId)) {
      return;
    }
    this.patch({
      reviewSession: {
        ...session,
        answerText: text,
        cannotRecall: false,
        error: null,
      },
    });
  }

  setReviewCannotRecall(value: boolean): void {
    const session = this.state.reviewSession;
    if (session === null || session.revealed) {
      return;
    }
    if (this.isWriteActiveFor('rate-review', (mutation) => mutation.type === 'rate-review' && mutation.questionId === session.questionId)) {
      return;
    }
    this.patch({
      reviewSession: { ...session, cannotRecall: value, error: null },
    });
  }

  revealReviewAnswer(): void {
    const session = this.state.reviewSession;
    if (session === null || session.revealed) {
      return;
    }
    if (this.isWriteActiveFor('rate-review', (mutation) => mutation.type === 'rate-review' && mutation.questionId === session.questionId)) {
      return;
    }
    if (!session.cannotRecall && session.answerText.trim().length === 0) {
      this.patch({
        reviewSession: { ...session, error: '请输入回答，或选择「无法回忆」。' },
      });
      return;
    }
    this.patch({
      reviewSession: { ...session, revealed: true, error: null },
    });
  }

  selectReviewRating(rating: ReviewRating): void {
    const session = this.state.reviewSession;
    if (session === null || !session.revealed) {
      return;
    }
    if (this.isWriteActiveFor('rate-review', (mutation) => mutation.type === 'rate-review' && mutation.questionId === session.questionId)) {
      return;
    }
    this.patch({
      reviewSession: { ...session, rating, error: null },
      feedback: null,
    });
  }

  async submitReviewRating(): Promise<void> {
    const session = this.state.reviewSession;
    if (session === null) {
      return;
    }
    if (!session.revealed) {
      this.patch({
        reviewSession: { ...session, error: '请先提交作答并查看反馈。' },
      });
      return;
    }
    if (session.rating === null) {
      this.patch({
        reviewSession: { ...session, error: '请选择评分。' },
      });
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    const question = this.state.snapshot?.data.reviewQuestions.find(
      (item) => item.id === session.questionId,
    );
    this.patch({ feedback: null, reviewSession: { ...session, error: null } });
    await this.enqueueWrite(
      { type: 'rate-review', questionId: session.questionId, rating: session.rating },
      {
        targetNodeId: question?.sourceNodeId ?? null,
        originNodeId: this.state.currentNodeId,
      },
    );
  }

  closeReviewSession(): void {
    const session = this.state.reviewSession;
    if (session === null) {
      this.patch({ view: 'review-center' });
      return;
    }
    if (this.isWriteActiveFor('rate-review', (mutation) => mutation.type === 'rate-review' && mutation.questionId === session.questionId)) {
      return;
    }
    this.patch({ reviewSession: null, view: 'review-center', feedback: null });
  }

  openReviewSourceNode(): void {
    const feedback = selectReviewFeedback(this.state);
    if (feedback === null) {
      return;
    }
    if (this.openNodeInternal(
      feedback.sourceNode.id,
      { answerVersionId: feedback.question.sourceAnswerVersionId },
      true,
    )) {
      this.patch({ feedback: null });
    }
  }

  // ---------------------------------------------------------------------------
  // 盲测
  // ---------------------------------------------------------------------------

  private clearBlindSessionPatch(): Partial<LearningClientState> {
    if (this.state.blindSession === null) {
      return {};
    }
    return { blindSession: null, blindSelection: [], blindSelectError: null };
  }

  private leaveFocusedSessionsPatch(): Partial<LearningClientState> {
    const patch = this.clearBlindSessionPatch();
    if (this.state.reviewSession !== null) {
      patch.reviewSession = null;
    }
    return patch;
  }

  openBlindSelect(): void {
    this.patch({
      view: 'blind-select',
      blindSelectError: null,
      feedback: null,
      ...this.clearBlindSessionPatch(),
    });
  }

  openBlindResult(): void {
    this.patch({
      view: 'blind-result',
      feedback: null,
      ...this.clearBlindSessionPatch(),
    });
  }

  toggleBlindQuestion(questionId: string): void {
    if (this.disposed) {
      return;
    }
    if (this.state.blindSession !== null) {
      if (!this.state.blindSession.completed) {
        return;
      }
      this.patch(this.clearBlindSessionPatch());
    }
    if (this.state.snapshot === null || !this.state.snapshot.data.reviewQuestions.some((question) => question.id === questionId)) {
      return;
    }
    const selected = this.state.blindSelection;
    if (selected.includes(questionId)) {
      this.patch({
        blindSelection: selected.filter((id) => id !== questionId),
        blindSelectError: null,
      });
      return;
    }
    if (selected.length >= 5) {
      this.patch({ blindSelectError: '须选择 3 至 5 道复习问题。' });
      return;
    }
    this.patch({
      blindSelection: [...selected, questionId],
      blindSelectError: null,
    });
  }

  clearBlindSelection(): void {
    if (this.state.blindSession !== null) {
      if (!this.state.blindSession.completed) {
        return;
      }
      this.patch(this.clearBlindSessionPatch());
    }
    this.patch({ blindSelection: [], blindSelectError: null });
  }

  startBlindTest(): void {
    if (this.disposed) {
      return;
    }
    if (this.state.blindSession !== null) {
      if (!this.state.blindSession.completed) {
        return;
      }
      this.patch(this.clearBlindSessionPatch());
    }
    if (this.state.importing || this.writePaused) {
      this.setFeedback('error', '当前暂不能开始盲测，请稍后重试。');
      return;
    }
    const selected = this.state.blindSelection;
    if (selected.length < 3 || selected.length > 5) {
      this.patch({ blindSelectError: '须选择 3 至 5 道复习问题。' });
      return;
    }
    const snapshot = this.state.snapshot;
    if (snapshot === null || selected.some((id) => !snapshot.data.reviewQuestions.some((question) => question.id === id))) {
      this.patch({ blindSelectError: '所选复习问题已不存在，请刷新后重试。' });
      return;
    }
    this.patch({
      view: 'blind-session',
      blindSelectError: null,
      blindSession: {
        questionIds: [...selected],
        index: 0,
        answers: [],
        completed: false,
      },
      feedback: null,
    });
  }

  async answerBlindQuestion(correct: boolean): Promise<void> {
    const session = this.state.blindSession;
    if (session === null || session.completed) {
      return;
    }
    const questionId = session.questionIds[session.index];
    if (questionId === undefined) {
      return;
    }
    const answers = [...session.answers, correct];
    const nextIndex = session.index + 1;
    if (nextIndex < session.questionIds.length) {
      this.patch({
        blindSession: {
          ...session,
          index: nextIndex,
          answers,
        },
        feedback: null,
      });
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    const items = session.questionIds.map((id, index) => ({
      questionId: id,
      correct: answers[index] ?? false,
    }));
    this.patch({
      blindSession: {
        ...session,
        index: nextIndex,
        answers,
        completed: true,
      },
      feedback: null,
    });
    await this.enqueueWrite(
      { type: 'save-blind-test', items },
      { originNodeId: this.state.currentNodeId },
    );
  }

  exitBlindTest(): void {
    const write = this.state.write;
    if (write !== null && write.mutation.type === 'save-blind-test') {
      this.setFeedback('error', '盲测结果正在保存或等待处理，请先完成保存。');
      return;
    }
    const hadSession = this.state.blindSession !== null;
    this.patch({
      blindSession: null,
      blindSelection: [],
      blindSelectError: null,
      feedback: null,
      ...(hadSession ? { view: 'blind-select' as const } : {}),
    });
  }

  // ---------------------------------------------------------------------------
  // 分类
  // ---------------------------------------------------------------------------

  setTopicNameDraft(name: string): void {
    if (this.isWriteActiveFor('create-topic')) {
      return;
    }
    this.patch({ topicDraft: { name, error: null } });
  }

  async createTopic(): Promise<void> {
    const name = this.state.topicDraft.name.trim();
    if (name.length === 0) {
      this.patch({ topicDraft: { ...this.state.topicDraft, error: '分类名称不能为空。' } });
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    this.patch({ topicDraft: { ...this.state.topicDraft, error: null }, feedback: null });
    await this.enqueueWrite({ type: 'create-topic', name }, { originNodeId: this.state.currentNodeId });
  }

  beginRenameTopic(topicId: string): void {
    const topic = this.state.snapshot?.data.topics.find((item) => item.id === topicId);
    if (topic === undefined) {
      this.setFeedback('error', '分类不存在，请刷新后重试。');
      return;
    }
    this.patch({
      renameTopicDraft: { topicId, name: topic.name, error: null },
      feedback: null,
    });
  }

  setRenameTopicName(name: string): void {
    const draft = this.state.renameTopicDraft;
    if (draft === null) {
      return;
    }
    if (this.isWriteActiveFor('rename-topic', (mutation) => mutation.type === 'rename-topic' && mutation.topicId === draft.topicId)) {
      return;
    }
    this.patch({ renameTopicDraft: { ...draft, name, error: null } });
  }

  async renameTopic(): Promise<void> {
    const draft = this.state.renameTopicDraft;
    if (draft === null) {
      return;
    }
    const name = draft.name.trim();
    if (name.length === 0) {
      this.patch({ renameTopicDraft: { ...draft, error: '分类名称不能为空。' } });
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    this.patch({ renameTopicDraft: { ...draft, error: null }, feedback: null });
    await this.enqueueWrite(
      { type: 'rename-topic', topicId: draft.topicId, name },
      { originNodeId: this.state.currentNodeId },
    );
  }

  cancelRenameTopic(): void {
    const draft = this.state.renameTopicDraft;
    if (draft === null) {
      return;
    }
    if (this.isWriteActiveFor('rename-topic', (mutation) => mutation.type === 'rename-topic' && mutation.topicId === draft.topicId)) {
      return;
    }
    this.patch({ renameTopicDraft: null });
  }

  requestDeleteTopic(topicId: string): void {
    if (this.state.snapshot === null || !this.state.snapshot.data.topics.some((topic) => topic.id === topicId)) {
      this.setFeedback('error', '分类不存在，请刷新后重试。');
      return;
    }
    this.patch({ deleteTopicConfirmId: topicId, feedback: null });
  }

  cancelDeleteTopic(): void {
    const id = this.state.deleteTopicConfirmId;
    if (id === null) {
      return;
    }
    if (this.isWriteActiveFor('delete-topic', (mutation) => mutation.type === 'delete-topic' && mutation.topicId === id)) {
      return;
    }
    this.patch({ deleteTopicConfirmId: null });
  }

  async confirmDeleteTopic(): Promise<void> {
    const topicId = this.state.deleteTopicConfirmId;
    if (topicId === null) {
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    this.patch({ feedback: null });
    await this.enqueueWrite(
      { type: 'delete-topic', topicId },
      { originNodeId: this.state.currentNodeId },
    );
  }

  async assignTreeTopic(treeId: string, topicId: string | null): Promise<void> {
    if (this.findTree(treeId) === null) {
      this.setFeedback('error', '学习脉络不存在，请刷新后重试。');
      return;
    }
    if (
      topicId !== null &&
      (this.state.snapshot === null ||
        !this.state.snapshot.data.topics.some((topic) => topic.id === topicId))
    ) {
      this.setFeedback('error', '分类不存在，请刷新后重试。');
      return;
    }
    if (!this.ensureCanStartWrite()) {
      return;
    }
    this.patch({ feedback: null });
    await this.enqueueWrite(
      { type: 'assign-tree-topic', treeId, topicId },
      { originNodeId: this.state.currentNodeId },
    );
  }

  // ---------------------------------------------------------------------------
  // 导入与导出
  // ---------------------------------------------------------------------------

  private unpauseWritesAndPump(): void {
    if (this.writePaused) {
      this.writePaused = false;
    }
    if (this.activeItem === null && this.writeQueue.length > 0) {
      this.pumpWrites();
    }
  }

  async beginImport(source: ImportSource, fileName?: string): Promise<void> {
    if (this.disposed) {
      return;
    }
    if (this.state.importing || this.state.exporting) {
      this.setFeedback('error', '当前正在导入或导出，请稍候。');
      return;
    }
    this.clearFeedback();
    if (this.state.snapshot === null) {
      await this.load();
    }
    if (this.disposed) {
      return;
    }
    const snapshot = this.state.snapshot;
    if (snapshot === null) {
      this.patch({
        importError: this.state.loadError ?? { message: '学习数据尚未加载，无法导入。', retryable: true, code: 'NETWORK' },
      });
      return;
    }
    this.pendingImport = {
      source,
      fileName: fileName ?? null,
      requestId: null,
      timeZone: null,
      lastAttemptUnknown: false,
    };
    this.patch({
      importError: null,
      importConfirm: {
        expectedRevision: snapshot.revision,
        summary: this.summarize(snapshot),
        fileName: fileName ?? null,
        reconfirmed: false,
        notice: null,
        verification: null,
      },
    });
    if (this.writePaused) {
      this.unpauseWritesAndPump();
    }
  }

  cancelImport(): void {
    if (this.state.importing) {
      return;
    }
    if (this.state.importConfirm === null && this.pendingImport === null) {
      return;
    }
    this.pendingImport = null;
    this.patch({ importConfirm: null, importError: null });
    this.unpauseWritesAndPump();
  }

  async confirmImport(): Promise<void> {
    const confirmation = this.state.importConfirm;
    const pending = this.pendingImport;
    if (confirmation === null || pending === null || this.state.importing || this.disposed) {
      return;
    }
    if (this.state.exporting) {
      this.setFeedback('error', '导出进行中，请稍候再导入。');
      return;
    }
    const expectedRevision = confirmation.expectedRevision;
    const requestId = pending.requestId ?? this.requestIdSource();
    pending.requestId = requestId;
    const timeZone = pending.timeZone ?? this.api.timeZone();
    pending.timeZone = timeZone;
    this.writePaused = true;
    this.patch({
      importing: true,
      importError: null,
      feedback: null,
      importConfirm: { ...confirmation, verification: null },
    });

    // 中止进行中的生成并等待其停止。生成完成后的自动提交只入队，不等待写入终态，因此等待
    // 生成不会与暂停的写队列互相等待。已开始的写入尝试仍等待收敛。
    const generationRun = this.activeGenerationRun;
    if (this.isGenerationRunning()) {
      this.generationToken += 1;
      this.generationAbort?.abort();
      this.generationAbort = null;
      this.generationCapture = null;
      this.patch({ generation: null });
    }
    if (generationRun !== null) {
      try {
        await generationRun;
      } catch {
        // 生成运行的结果由自身收尾，导入继续。
      }
    }
    const inFlight = this.activeAttemptPromise;
    if (inFlight !== null) {
      try {
        await inFlight;
      } catch {
        // 写入失败保留在状态中，导入成功后统一清理。
      }
    }
    if (this.disposed) {
      return;
    }

    try {
      const snapshot = await this.api.importArchive(
        {
          expectedRevision,
          requestId,
          archive: pending.source,
          timeZone,
        },
        { signal: this.lifecycleAbort.signal },
      );
      if (this.disposed) {
        return;
      }
      this.completeImportSuccess(snapshot);
    } catch (error) {
      if (this.disposed) {
        return;
      }
      if (isAbortError(error)) {
        this.writePaused = false;
        this.patch({ importing: false });
        this.unpauseWritesAndPump();
        return;
      }
      await this.handleImportFailure(error, pending, expectedRevision, requestId);
    }
  }

  /**
   * 导入结果未知时刷新学习数据，并在确认弹窗内展示最新摘要供核对。
   *
   * 查询到的最新 revision 与锁定基准相同说明导入尚未生效，转为可重试失败。数据已有更新时
   * 保留结果未知提示，由用户核对后取消导入或沿用同一请求标识再次确认。
   */
  async checkImportOutcome(): Promise<void> {
    const error = this.state.importError;
    if (
      this.disposed ||
      this.state.importConfirm === null ||
      this.state.importing ||
      error === null ||
      error.unknownOutcome !== true
    ) {
      return;
    }
    await this.loadFresh();
    if (this.disposed) {
      return;
    }
    const confirmation = this.state.importConfirm;
    if (confirmation === null) {
      return;
    }
    if (this.state.loadError !== null) {
      this.patch({
        importError: {
          ...error,
          message: `查询确认失败：${this.state.loadError.message}`,
          unknownOutcome: true,
        },
      });
      return;
    }
    const snapshot = this.state.snapshot;
    if (snapshot === null) {
      return;
    }
    const summary = this.summarize(snapshot);
    if (snapshot.revision === confirmation.expectedRevision) {
      if (this.pendingImport !== null) {
        this.pendingImport.lastAttemptUnknown = false;
      }
      this.patch({
        importError: {
          message: '查询确认：暂未看到本次导入生效。请稍后再次查询，或沿用同一请求标识重试。',
          code: 'STORAGE_FAILED',
          retryable: true,
        },
        importConfirm: {
          ...confirmation,
          verification: { summary, outcome: 'unchanged' },
        },
      });
      return;
    }
    this.patch({
      importError: {
        ...error,
        message: '查询确认：学习数据已有更新，请核对最新摘要。',
        unknownOutcome: true,
      },
      importConfirm: {
        ...confirmation,
        verification: { summary, outcome: 'changed' },
      },
    });
  }

  private async handleImportFailure(
    error: unknown,
    pending: PendingImport,
    expectedRevision: number,
    requestId: string,
  ): Promise<void> {
    const problem = this.toProblem(error, 'import');
    if (problem.code === 'REVISION_CONFLICT') {
      pending.requestId = null;
      pending.timeZone = null;
      pending.lastAttemptUnknown = false;
      await this.loadFresh();
      if (this.disposed) {
        return;
      }
      const snapshot = this.state.snapshot;
      if (snapshot === null || this.state.loadError !== null) {
        this.patch({
          importing: false,
          importError: this.state.loadError ?? problem,
        });
        return;
      }
      this.patch({
        importing: false,
        importError: null,
        importConfirm: {
          expectedRevision: snapshot.revision,
          summary: this.summarize(snapshot),
          fileName: pending.fileName,
          reconfirmed: true,
          notice: '学习数据已被其他操作更新，请确认最新数据后重新导入。',
          verification: null,
        },
      });
      return;
    }
    const retryable = problem.retryable || problem.unknownOutcome === true;
    if (retryable) {
      pending.lastAttemptUnknown = problem.unknownOutcome === true;
      this.patch({
        importing: false,
        importError: problem,
      });
      return;
    }
    // 非法归档、大小超限等不会写入的失败，关闭确认并保留原数据与草稿。
    this.pendingImport = null;
    this.patch({
      importing: false,
      importConfirm: null,
      importError: problem,
      feedback: { kind: 'error', message: problem.message },
    });
    this.unpauseWritesAndPump();
    void requestId;
    void expectedRevision;
  }

  private completeImportSuccess(snapshot: LearningSnapshot): void {
    const pendingItems: QueuedWrite[] = [];
    if (this.activeItem !== null) {
      pendingItems.push(this.activeItem);
    }
    pendingItems.push(...this.writeQueue);
    this.pendingImport = null;
    this.writePaused = false;
    this.activeItem = null;
    this.writeQueue = [];
    this.activeAttemptPromise = null;
    this.retellDrafts = {};
    this.lastViewed.clear();
    this.generationToken += 1;
    this.generationAbort = null;
    this.generationCapture = null;
    this.activeGenerationRun = null;
    this.dayKey = localDayKey(this.now(), this.api.timeZone());
    const fresh = createInitialLearningState();
    const next: LearningClientState = {
      ...fresh,
      snapshot,
      feedback: { kind: 'success', message: '导入成功，已恢复归档中的学习数据。' },
    };
    this.state = next;
    // 旧队列随导入完成作废，未完成写入按已阻塞结算，避免等待方 Promise 永不结束。
    for (const item of pendingItems) {
      this.resolveItem(item, { ok: false, error: null, unknown: false, blocked: true });
    }
    for (const listener of Array.from(this.listeners)) {
      listener();
    }
  }

  async exportArchive(): Promise<void> {
    await this.exportArchiveBlob();
  }

  /**
   * 导出并返回 ZIP 字节，供测试捕获。失败时返回 null，并在与界面相同的状态字段中给出提示。
   */
  async exportArchiveBlob(): Promise<Blob | null> {
    if (this.disposed || this.state.exporting) {
      return null;
    }
    if (this.state.importing) {
      this.setFeedback('error', '导入进行中，暂时无法导出。');
      return null;
    }
    this.patch({ exporting: true, feedback: null });
    try {
      await this.waitForWritesBeforeExport();
      if (this.disposed) {
        return null;
      }
      if (this.activeItem !== null) {
        this.patch({
          exporting: false,
          feedback: {
            kind: 'error',
            message: '有尚未处理保存结果的写入，请先重试或查询确认后再导出。',
          },
        });
        return null;
      }
      const blob = await this.api.exportArchive({ signal: this.lifecycleAbort.signal });
      if (this.disposed) {
        return null;
      }
      const fileName = `dsh-learning-${this.state.snapshot?.today ?? 'archive'}.zip`;
      try {
        this.download(blob, fileName);
      } catch {
        this.patch({
          exporting: false,
          feedback: { kind: 'error', message: '导出文件下载失败，请重试。' },
        });
        return null;
      }
      this.patch({
        exporting: false,
        feedback: { kind: 'success', message: '学习数据已导出。' },
      });
      return blob;
    } catch (error) {
      if (this.disposed) {
        return null;
      }
      if (isAbortError(error)) {
        this.patch({ exporting: false });
        return null;
      }
      const problem = this.toProblem(error, 'export');
      this.patch({
        exporting: false,
        feedback: { kind: 'error', message: problem.message },
      });
      return null;
    }
  }

  private async waitForWritesBeforeExport(): Promise<void> {
    for (;;) {
      if (this.disposed || this.state.importing) {
        return;
      }
      const attempt = this.activeAttemptPromise;
      if (attempt !== null) {
        try {
          await attempt;
        } catch {
          // 写入失败保留在状态中，由后续检查决定是否导出。
        }
        continue;
      }
      if (this.activeItem === null && this.writeQueue.length > 0 && !this.writePaused) {
        this.pumpWrites();
        continue;
      }
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // 重试与取消
  // ---------------------------------------------------------------------------

  cancelGeneration(): void {
    const generation = this.state.generation;
    if (generation === null) {
      return;
    }
    if (generation.phase === 'running') {
      this.generationToken += 1;
      this.generationAbort?.abort();
      this.generationAbort = null;
      this.generationCapture = null;
      this.patch({ generation: null });
      return;
    }
    this.generationCapture = null;
    this.patch({ generation: null });
  }

  async retryGeneration(): Promise<void> {
    const generation = this.state.generation;
    const capture = this.generationCapture;
    if (generation === null || generation.phase !== 'failed' || !generation.retryable || capture === null) {
      return;
    }
    if (!this.ensureCanStartGeneration()) {
      return;
    }
    switch (capture.task) {
      case 'answer-initial':
        await this.runAnswerInitial(capture);
        break;
      case 'answer-followup':
        await this.runAnswerFollowup(capture);
        break;
      case 'answer-reexplain':
        await this.runAnswerReexplain(capture);
        break;
      case 'diagram':
        await this.runDiagram(capture);
        break;
      case 'retell-evaluate':
        await this.runRetell(capture);
        break;
      case 'summary-draft':
        await this.runSummary(capture);
        break;
      case 'review-draft':
        await this.runReviewDraft(capture);
        break;
    }
  }

  async retryWrite(): Promise<void> {
    await this.retryWriteInternal();
  }

  async confirmWrite(): Promise<void> {
    await this.confirmWriteInternal();
  }

  dismissFailedWrite(): void {
    const item = this.activeItem;
    const write = this.state.write;
    if (item === null || write === null || write.status === 'unknown' || write.status === 'saving') {
      return;
    }
    this.activeItem = null;
    this.patch({ write: null, feedback: null });
    this.resolveItem(item, { ok: false, error: write.error, unknown: false });
    this.pumpWrites();
  }

  private scheduleDayBoundary(): void {
    if (this.disposed || !this.refreshAtDayBoundary) {
      return;
    }
    if (this.dayTimer !== null) {
      clearTimeout(this.dayTimer);
    }
    const delay = millisUntilNextLocalMidnight(this.now(), this.api.timeZone());
    this.dayTimer = setTimeout(() => {
      this.dayTimer = null;
      if (this.disposed) {
        return;
      }
      const today = localDayKey(this.now(), this.api.timeZone());
      if (this.dayKey === null) {
        this.dayKey = today;
      }
      if (today !== this.dayKey) {
        this.dayKey = today;
        void this.load().finally(() => {
          this.scheduleDayBoundary();
        });
      } else {
        this.scheduleDayBoundary();
      }
    }, delay);
    const timer = this.dayTimer as unknown as { unref?: () => void };
    timer.unref?.();
  }
}

/** 创建学习控制器。 */
export function createLearningController(options: LearningControllerOptions = {}): LearningController {
  return new LearningController(options);
}

/** 供其他模块复用的错误码类型别名。 */
export type LearningErrorCode = ErrorCode;
