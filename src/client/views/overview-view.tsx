import type { ReactElement } from 'react';
import {
  selectBlindCandidates,
  selectDueQuestions,
  selectLatestBlindResult,
  selectReviewQueue,
  selectUnresolvedNodes,
  type LearningActions,
  type LearningClientState,
} from '../contracts';

/**
 * 学习总览。
 *
 * 以短导语、一行全局计数与辅助摘要呈现当前学习状态。有到期复习时导语先提示到期数；
 * 主题筛选不影响这里的计数，导航中的入口负责跳转。空数据时以导语说明如何开始。
 */
export function OverviewView({
  state,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const data = state.snapshot?.data;
  const trees = data?.trees ?? [];
  const nodes = data?.nodes ?? [];
  const topics = data?.topics ?? [];
  const unresolvedCount = selectUnresolvedNodes(state).length;
  const dueCount = selectDueQuestions(state).length;
  const queueCount = selectReviewQueue(state).length;
  const candidateCount = selectBlindCandidates(state).length;
  const latestBlind = selectLatestBlindResult(state);
  const hasAnyData =
    trees.length > 0 || nodes.length > 0 || queueCount > 0 || topics.length > 0;

  let lead: string;
  if (dueCount > 0) {
    lead = `今天有 ${dueCount} 道复习题到期，先花几分钟巩固一下。`;
  } else if (unresolvedCount > 0) {
    lead = `有 ${unresolvedCount} 个问题待继续理解，可在「未解问题」中查看。`;
  } else if (queueCount > 0) {
    lead = '今天没有到期复习，可以继续追问，或选 3 至 5 道题开始盲测。';
  } else if (hasAnyData) {
    lead = '今天没有待复习的问题，继续追问或整理学习内容。';
  } else {
    lead = '还没有学习记录。从提问区输入第一个根问题，开始你的第一条追问路径。';
  }

  return (
    <section className="dsh-learning-view dsh-learning-overview" data-testid="overview-view">
      <div className="dsh-learning-view-head">
        <h2 className="dsh-learning-view-title">学习总览</h2>
        <p
          className="dsh-learning-view-lead"
          data-testid={hasAnyData ? undefined : 'overview-empty'}
        >
          {lead}
        </p>
      </div>

      <div
        className="dsh-learning-overview-metrics"
        role="group"
        aria-label="学习数据概览"
      >
        <div className="dsh-learning-metric">
          <span className="dsh-learning-metric-label">未解问题</span>
          <strong className="dsh-learning-metric-value" data-testid="overview-unresolved-count">
            {unresolvedCount}
          </strong>
        </div>
        <div className="dsh-learning-metric">
          <span className="dsh-learning-metric-label">到期复习</span>
          <strong className="dsh-learning-metric-value" data-testid="overview-due-count">
            {dueCount}
          </strong>
        </div>
        <div className="dsh-learning-metric">
          <span className="dsh-learning-metric-label">复习队列</span>
          <strong className="dsh-learning-metric-value" data-testid="overview-queue-count">
            {queueCount}
          </strong>
        </div>
        <div className="dsh-learning-metric">
          <span className="dsh-learning-metric-label">盲测候选</span>
          <strong
            className="dsh-learning-metric-value"
            data-testid="overview-blind-candidate-count"
          >
            {candidateCount}
          </strong>
        </div>
      </div>

      <p className="dsh-learning-overview-meta">
        <span>
          追问树 <strong data-testid="overview-tree-count">{trees.length}</strong>
        </span>
        <span className="dsh-learning-overview-dot" aria-hidden="true">
          ·
        </span>
        <span>{nodes.length} 个节点</span>
        <span className="dsh-learning-overview-dot" aria-hidden="true">
          ·
        </span>
        <span>{topics.length} 个主题</span>
        <span className="dsh-learning-overview-dot" aria-hidden="true">
          ·
        </span>
        <span data-testid="overview-latest-blind">
          最近盲测{' '}
          <strong data-testid="overview-blind-count">
            {latestBlind === null ? '—' : `${latestBlind.correctCount} / ${latestBlind.totalCount}`}
          </strong>
        </span>
      </p>
    </section>
  );
}

export default OverviewView;
