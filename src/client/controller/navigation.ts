import { getNodeTrail } from '../../shared/pure';
import {
  selectCurrentPath,
  type ActionFeedback,
  type CommitContext,
  type CompletedResultNotice,
  type LearningClientState,
  type OpenNodeOptions,
  type TopicFilter,
} from '../contracts';
import type { LastViewedNodeStore } from '../storage';
import { findNodeInState, findTreeInState } from './helpers';

/** NavigationController 依赖的最小宿主接口。 */
export interface NavigationDeps {
  getState(): LearningClientState;
  patch(partial: Partial<LearningClientState>): void;
  setFeedback(kind: ActionFeedback['kind'], message: string): void;
  lastViewed: LastViewedNodeStore;
}

/** 离开盲测会话时必须清理的字段。 */
export function clearBlindSessionPatch(
  state: LearningClientState,
): Partial<LearningClientState> {
  if (state.blindSession === null) {
    return {};
  }
  return { blindSession: null, blindSelection: [], blindSelectError: null };
}

/** 离开专注会话（复习/盲测）时必须清理的字段。 */
export function leaveFocusedSessionsPatch(
  state: LearningClientState,
): Partial<LearningClientState> {
  const patch = clearBlindSessionPatch(state);
  if (state.reviewSession !== null) {
    patch.reviewSession = null;
  }
  return patch;
}

/**
 * 判断根问题结果是否可以自动打开。
 *
 * 只有用户仍停留在发起生成时的视图且没有复习或盲测会话时才自动打开，避免完成结果抢占
 * 当前专注上下文。其余情况保留完成结果入口。
 */
export function canAutoOpenRootResult(
  state: LearningClientState,
  context: CommitContext,
): boolean {
  if (state.reviewSession !== null || state.blindSession !== null) {
    return false;
  }
  if (
    state.view === 'review-session' ||
    state.view === 'blind-session' ||
    state.view === 'blind-select'
  ) {
    return false;
  }
  if (context.originView !== undefined && context.originView !== state.view) {
    return false;
  }
  if (state.view === 'node') {
    if (context.originNodeId !== undefined && context.originNodeId !== state.currentNodeId) {
      return false;
    }
    if (context.originTreeId !== undefined && context.originTreeId !== state.currentTreeId) {
      return false;
    }
  }
  return true;
}

function isNodeOnCurrentPath(state: LearningClientState, nodeId: string): boolean {
  return selectCurrentPath(state).some((node) => node.id === nodeId);
}

/** 导航、折叠、筛选与完成结果入口。 */
export class NavigationController {
  constructor(private readonly deps: NavigationDeps) {}

  private findNode(nodeId: string | null | undefined) {
    return findNodeInState(this.deps.getState(), nodeId);
  }

  private findTree(treeId: string | null | undefined) {
    return findTreeInState(this.deps.getState(), treeId);
  }

  /** 打开节点并可选地定位历史回答版本，返回是否成功。 */
  openNodeInternal(
    nodeId: string,
    options: OpenNodeOptions = {},
    persist: boolean = true,
  ): boolean {
    const state = this.deps.getState();
    const snapshot = state.snapshot;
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
    const collapsed = new Set(state.collapsedNodeIds);
    for (const ancestor of getNodeTrail(snapshot.data, node.id)) {
      collapsed.delete(ancestor.id);
    }
    if (persist) {
      this.deps.lastViewed.set(node.treeId, node.id);
    }
    this.deps.patch({
      view: 'node',
      currentTreeId: node.treeId,
      currentNodeId: node.id,
      viewedAnswerVersionId: viewed,
      collapsedNodeIds: collapsed,
    });
    return true;
  }

  setCompletedResult(notice: CompletedResultNotice): void {
    this.deps.patch({ completedResult: notice });
  }

  /** 重新打开总览。 */
  showOverview(): void {
    this.deps.patch({
      view: 'overview',
      feedback: null,
      ...leaveFocusedSessionsPatch(this.deps.getState()),
    });
  }

  /** 显示未解问题列表。 */
  showUnresolved(): void {
    this.deps.patch({
      view: 'unresolved',
      feedback: null,
      ...leaveFocusedSessionsPatch(this.deps.getState()),
    });
  }

  /** 显示学习脉络列表，保留现有草稿。 */
  showThreads(): void {
    this.deps.patch({
      view: 'threads',
      feedback: null,
      ...leaveFocusedSessionsPatch(this.deps.getState()),
    });
  }

  /** 显示分类管理页，保留现有分类与重命名草稿。 */
  showTopics(): void {
    this.deps.patch({
      view: 'topics',
      feedback: null,
      ...leaveFocusedSessionsPatch(this.deps.getState()),
    });
  }

  /** 显示数据管理页，保留现有草稿与进行中的界面状态。 */
  showData(): void {
    this.deps.patch({
      view: 'data',
      feedback: null,
      ...leaveFocusedSessionsPatch(this.deps.getState()),
    });
  }

  /** 显示复习页并关闭当前复习会话。 */
  showReviewCenter(): void {
    this.deps.patch({
      view: 'review-center',
      reviewSession: null,
      feedback: null,
      ...clearBlindSessionPatch(this.deps.getState()),
    });
  }

  /** 打开学习脉络，恢复最后查看节点或回退根节点。 */
  openTree(treeId: string): void {
    const state = this.deps.getState();
    const snapshot = state.snapshot;
    const tree = this.findTree(treeId);
    if (snapshot === null || tree === null) {
      this.deps.setFeedback('error', '学习脉络不存在，请刷新后重试。');
      return;
    }
    const stored = this.deps.lastViewed.get(treeId);
    const storedNode =
      stored === null
        ? undefined
        : snapshot.data.nodes.find(
            (node) => node.id === stored && node.treeId === treeId,
          );
    const target = storedNode?.id ?? tree.rootNodeId;
    if (!this.openNodeInternal(target, {}, true)) {
      this.deps.setFeedback('error', '学习脉络节点不存在，请刷新后重试。');
      return;
    }
    this.deps.patch({ feedback: null, ...leaveFocusedSessionsPatch(this.deps.getState()) });
  }

  /** 打开节点并定位到可选的历史回答版本。 */
  openNode(nodeId: string, options: OpenNodeOptions = {}): void {
    const existing = this.findNode(nodeId);
    if (existing === null) {
      this.deps.setFeedback('error', '学习脉络节点不存在，请刷新后重试。');
      return;
    }
    if (this.openNodeInternal(nodeId, options, true)) {
      this.deps.patch({ feedback: null, ...leaveFocusedSessionsPatch(this.deps.getState()) });
    }
  }

  /** 返回当前学习脉络根节点。 */
  returnToRoot(): void {
    const state = this.deps.getState();
    const tree = this.findTree(state.currentTreeId);
    if (tree === null) {
      this.deps.setFeedback('error', '当前没有打开的学习脉络。');
      return;
    }
    if (this.openNodeInternal(tree.rootNodeId, {}, true)) {
      this.deps.patch({ feedback: null, ...leaveFocusedSessionsPatch(this.deps.getState()) });
    }
  }

  /** 选择当前节点显示的回答版本。 */
  selectAnswerVersion(answerVersionId: string | null): void {
    const state = this.deps.getState();
    const node = this.findNode(state.currentNodeId);
    if (node === null) {
      return;
    }
    if (
      answerVersionId !== null &&
      !node.answers.some((answer) => answer.id === answerVersionId)
    ) {
      return;
    }
    this.deps.patch({ viewedAnswerVersionId: answerVersionId, feedback: null });
  }

  /** 折叠或展开节点分支。当前路径上的节点不可折叠。 */
  toggleNodeCollapsed(nodeId: string): void {
    if (this.findNode(nodeId) === null) {
      return;
    }
    const state = this.deps.getState();
    const collapsed = !state.collapsedNodeIds.has(nodeId);
    if (collapsed && isNodeOnCurrentPath(state, nodeId)) {
      return;
    }
    const next = new Set(state.collapsedNodeIds);
    if (collapsed) {
      next.add(nodeId);
    } else {
      next.delete(nodeId);
    }
    this.deps.patch({ collapsedNodeIds: next });
  }

  /** 设置分类筛选。指向不存在分类时回退全部分类。 */
  setTopicFilter(filter: TopicFilter): void {
    let next = filter;
    if (next.kind === 'topic') {
      const topicId = next.topicId;
      const snapshot = this.deps.getState().snapshot;
      if (
        snapshot !== null &&
        !snapshot.data.topics.some((topic) => topic.id === topicId)
      ) {
        next = { kind: 'all' };
      }
    }
    this.deps.patch({ topicFilter: next, feedback: null });
  }

  dismissFeedback(): void {
    this.deps.patch({ feedback: null });
  }

  dismissCompletedResult(): void {
    this.deps.patch({ completedResult: null });
  }

  openCompletedResult(): void {
    const notice = this.deps.getState().completedResult;
    if (notice === null) {
      return;
    }
    if (this.openNodeInternal(
      notice.nodeId,
      notice.answerVersionId === null ? {} : { answerVersionId: notice.answerVersionId },
      true,
    )) {
      this.deps.patch({
        completedResult: null,
        feedback: null,
        ...leaveFocusedSessionsPatch(this.deps.getState()),
      });
    } else {
      this.deps.patch({
        completedResult: null,
        feedback: { kind: 'error', message: '结果节点已不存在，请刷新后重试。' },
      });
    }
  }
}
