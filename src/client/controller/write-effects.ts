import type { Mutation, MutationResult } from '../../shared/pure';
import type {
  CommitContext,
  LearningClientState,
  LearningProblem,
} from '../contracts';
import { sameAnchor } from './helpers';
import { canAutoOpenRootResult, type NavigationController } from './navigation';

/** 写成功收尾需要的队列项最小字段。 */
export interface WriteEffectItem {
  mutation: Mutation;
  context: CommitContext;
}

/** 写成功收尾依赖的宿主接口。 */
export interface WriteEffectsDeps {
  getState(): LearningClientState;
  patch(partial: Partial<LearningClientState>): void;
  navigation: NavigationController;
  getRetellDraft(nodeId: string): { answerVersionId: string; explanation: string } | undefined;
  deleteRetellDraft(nodeId: string): void;
}

/**
 * 写成功后的界面收尾策略。
 *
 * 只读取已应用的新快照与队列项，按 mutation 清理草稿、关闭编辑槽、决定自动打开或保留
 * 完成结果入口。队列调度、快照应用与写入状态结算由 controller 的写队列负责。
 */
export class WriteEffectsController {
  constructor(private readonly deps: WriteEffectsDeps) {}

  private matchingFollowUpDraft(item: WriteEffectItem): boolean {
    const mutation = item.mutation;
    if (mutation.type !== 'create-follow-up') {
      return false;
    }
    const draft = this.deps.getState().followUpDrafts[mutation.parentNodeId];
    return (
      draft !== undefined &&
      sameAnchor(draft.anchor, mutation.anchor) &&
      draft.question.trim() === mutation.question.trim()
    );
  }

  /** 评分因并发已不到期时，关闭失效会话并展示错误，队列状态由调用方结算。 */
  handleRateReviewNotDue(mutation: { questionId: string }, problem: LearningProblem): void {
    const state = this.deps.getState();
    const session = state.reviewSession;
    if (session !== null && session.questionId === mutation.questionId) {
      this.deps.patch({
        reviewSession: null,
        view: state.view === 'review-session' ? 'review-center' : state.view,
      });
    }
    this.deps.patch({ feedback: { kind: 'error', message: problem.message } });
  }

  async finalizeWriteSuccess(item: WriteEffectItem, result: MutationResult): Promise<void> {
    const mutation = item.mutation;
    const context = item.context;
    switch (mutation.type) {
      case 'create-root': {
        const state = this.deps.getState();
        const matches = state.rootQuestionDraft.trim() === mutation.question.trim();
        if (matches) {
          this.deps.patch({ rootQuestionDraft: '', rootQuestionError: null });
        }
        if (
          result.nodeId !== undefined &&
          result.nodeId !== null &&
          matches &&
          canAutoOpenRootResult(this.deps.getState(), context)
        ) {
          this.deps.navigation.openNodeInternal(result.nodeId, {}, true);
          this.deps.patch({ completedResult: null });
        } else if (result.nodeId !== undefined && result.nodeId !== null) {
          this.deps.navigation.setCompletedResult({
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
          const drafts = { ...this.deps.getState().followUpDrafts };
          delete drafts[mutation.parentNodeId];
          const current = this.deps.getState();
          this.deps.patch({
            followUpDrafts: drafts,
            followUpEditorNodeId:
              current.followUpEditorNodeId === mutation.parentNodeId
                ? null
                : current.followUpEditorNodeId,
          });
        }
        const state = this.deps.getState();
        if (
          result.nodeId !== undefined &&
          result.nodeId !== null &&
          matches &&
          state.currentNodeId === mutation.parentNodeId &&
          state.view === 'node'
        ) {
          this.deps.navigation.openNodeInternal(result.nodeId, {}, true);
          this.deps.patch({ completedResult: null });
        } else if (result.nodeId !== undefined && result.nodeId !== null) {
          this.deps.navigation.setCompletedResult({
            nodeId: result.nodeId,
            answerVersionId: result.answerVersionId ?? null,
            message: '追问回答已生成并保存。',
          });
        }
        break;
      }
      case 'append-answer': {
        const state = this.deps.getState();
        const staleEditors: Partial<LearningClientState> = {};
        if (state.summaryDraft?.nodeId === mutation.nodeId) {
          staleEditors.summaryDraft = null;
        }
        if (state.reviewDraft?.nodeId === mutation.nodeId) {
          staleEditors.reviewDraft = null;
        }
        if (state.retellSession?.nodeId === mutation.nodeId) {
          staleEditors.retellSession = null;
        }
        if (state.diagramNotice?.nodeId === mutation.nodeId) {
          staleEditors.diagramNotice = null;
        }
        if (Object.keys(staleEditors).length > 0) {
          this.deps.deleteRetellDraft(mutation.nodeId);
          this.deps.patch(staleEditors);
        }
        const latest = this.deps.getState();
        if (latest.currentNodeId === mutation.nodeId && latest.view === 'node') {
          this.deps.navigation.openNodeInternal(mutation.nodeId, { answerVersionId: null }, true);
          this.deps.patch({ completedResult: null });
        } else {
          this.deps.navigation.setCompletedResult({
            nodeId: mutation.nodeId,
            answerVersionId: result.answerVersionId ?? null,
            message: '新的回答版本已保存。',
          });
        }
        break;
      }
      case 'save-diagram': {
        const state = this.deps.getState();
        if (
          state.currentNodeId === mutation.nodeId &&
          state.view === 'node' &&
          (state.viewedAnswerVersionId === null ||
            state.viewedAnswerVersionId === mutation.answerVersionId)
        ) {
          this.deps.patch({ completedResult: null });
        } else {
          this.deps.navigation.setCompletedResult({
            nodeId: mutation.nodeId,
            answerVersionId: mutation.answerVersionId,
            message: '图示已保存。',
          });
        }
        break;
      }
      case 'save-retell': {
        const retellContext = context.retell;
        const state = this.deps.getState();
        const session = state.retellSession;
        const sameSession =
          session !== null &&
          session.nodeId === mutation.nodeId &&
          session.answerVersionId === mutation.answerVersionId;
        if (sameSession) {
          const draft = this.deps.getRetellDraft(mutation.nodeId);
          if (
            draft !== undefined &&
            draft.answerVersionId === mutation.answerVersionId &&
            draft.explanation.trim() === mutation.explanation.trim()
          ) {
            this.deps.deleteRetellDraft(mutation.nodeId);
          }
          this.deps.patch({
            retellSession: {
              ...session,
              explanation: mutation.explanation,
              completed: true,
              error: null,
            },
          });
          this.deps.patch({ completedResult: null });
        } else if (
          retellContext !== undefined &&
          state.currentNodeId === mutation.nodeId
        ) {
          this.deps.navigation.setCompletedResult({
            nodeId: mutation.nodeId,
            answerVersionId: mutation.answerVersionId,
            message: '复述评判已保存。',
          });
        } else {
          this.deps.navigation.setCompletedResult({
            nodeId: mutation.nodeId,
            answerVersionId: result.answerVersionId ?? mutation.answerVersionId,
            message: '复述评判已保存。',
          });
        }
        break;
      }
      case 'append-summary': {
        const state = this.deps.getState();
        if (state.summaryDraft !== null && state.summaryDraft.nodeId === mutation.nodeId) {
          this.deps.patch({ summaryDraft: null });
        }
        this.deps.patch({ feedback: { kind: 'success', message: '摘要已保存到父节点。' } });
        if (this.deps.getState().currentNodeId !== mutation.nodeId && result.nodeId !== undefined) {
          this.deps.navigation.setCompletedResult({
            nodeId: result.nodeId,
            answerVersionId: null,
            message: '摘要已写入父节点。',
          });
        }
        break;
      }
      case 'create-review-question': {
        const state = this.deps.getState();
        if (
          state.reviewDraft !== null &&
          state.reviewDraft.nodeId === mutation.nodeId
        ) {
          this.deps.patch({ reviewDraft: null });
        }
        this.deps.patch({ feedback: { kind: 'success', message: '复习问题已保存。' } });
        if (this.deps.getState().currentNodeId !== mutation.nodeId) {
          this.deps.navigation.setCompletedResult({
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
        const state = this.deps.getState();
        const session = state.reviewSession;
        if (session !== null && session.questionId === mutation.questionId) {
          this.deps.patch({
            reviewSession: null,
            view: state.view === 'review-session' ? 'review-center' : state.view,
            feedback: { kind: 'success', message: '评分已保存，复习计划已更新。' },
          });
        }
        break;
      }
      case 'save-blind-test': {
        this.deps.patch({
          blindSession: null,
          blindSelection: [],
          blindSelectError: null,
          view: 'blind-result',
          feedback: { kind: 'success', message: '盲测结果已保存。' },
        });
        break;
      }
      case 'create-topic': {
        if (this.deps.getState().topicDraft.name.trim() === mutation.name.trim()) {
          this.deps.patch({ topicDraft: { name: '', error: null } });
        }
        this.deps.patch({ feedback: { kind: 'success', message: '分类已创建。' } });
        break;
      }
      case 'rename-topic': {
        const state = this.deps.getState();
        if (
          state.renameTopicDraft !== null &&
          state.renameTopicDraft.topicId === mutation.topicId
        ) {
          this.deps.patch({ renameTopicDraft: null });
        }
        this.deps.patch({ feedback: { kind: 'success', message: '分类已重命名。' } });
        break;
      }
      case 'delete-topic': {
        const state = this.deps.getState();
        this.deps.patch({
          deleteTopicConfirmId:
            state.deleteTopicConfirmId === mutation.topicId
              ? null
              : state.deleteTopicConfirmId,
          renameTopicDraft:
            state.renameTopicDraft?.topicId === mutation.topicId
              ? null
              : state.renameTopicDraft,
          topicFilter:
            state.topicFilter.kind === 'topic' &&
            state.topicFilter.topicId === mutation.topicId
              ? { kind: 'all' }
              : state.topicFilter,
          feedback: { kind: 'success', message: '分类已删除，相关学习脉络已归入未分类。' },
        });
        break;
      }
      case 'delete-tree': {
        // 树、节点、草稿与当前视图的失效由 applySnapshot 归一；这里只报告成功。
        this.deps.patch({ feedback: { kind: 'success', message: '学习脉络已删除。' } });
        break;
      }
      case 'assign-tree-topic': {
        this.deps.patch({ feedback: { kind: 'success', message: '已更新分类。' } });
        break;
      }
    }
  }
}
