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
import { buildTreeSummaries } from './derive';
import { ArrowRightIcon } from './icons';
import { RootQuestionForm } from './root-question-form';

/**
 * 学习总览。
 *
 * 首页只保留一个居中的 hero 提问区。全局计数、未解与到期入口以及最多三棵最近追问树
 * 以很轻的次级行出现在输入卡片下方；空数据时只显示 hero、空态文案与极轻的计数页脚。
 * 主题筛选不影响这里的计数，完整追问树列表在目录抽屉中。
 */
export function OverviewView({
  state,
  actions,
  onOpenDirectory,
}: {
  state: LearningClientState;
  actions: LearningActions;
  onOpenDirectory?: () => void;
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
  const summaries = buildTreeSummaries(state);
  const continueTrees = summaries.slice(0, 3);
  const latestBlindText =
    latestBlind === null ? '—' : `${latestBlind.correctCount} / ${latestBlind.totalCount}`;

  const blindMeta = (
    <span data-testid="overview-latest-blind">
      最近盲测 <strong data-testid="overview-blind-count">{latestBlindText}</strong>
    </span>
  );

  return (
    <section className="dsh-learning-view dsh-learning-overview" data-testid="overview-view">
      <div className="dsh-learning-hero">
        <h2 className="dsh-learning-hero-eyebrow">
          <span className="dsh-learning-hero-dot" aria-hidden="true" />
          学习总览
        </h2>
        <p className="dsh-learning-hero-title">今天，想弄懂什么？</p>
        <p className="dsh-learning-hero-lead">
          从一个根问题出发，追问、复述，再回头复习，让理解真正留下来。
        </p>
        <div className="dsh-learning-hero-form-wrap">
          <RootQuestionForm state={state} actions={actions} variant="hero" />
        </div>
      </div>

      {hasAnyData ? (
        <section className="dsh-learning-home-secondary" aria-label="继续学习">
          {continueTrees.length > 0 ? (
            <>
              <div className="dsh-learning-home-section-head">
                <h3 className="dsh-learning-home-kicker">继续学习</h3>
                {onOpenDirectory === undefined ? null : (
                  <button
                    type="button"
                    className="dsh-learning-home-all"
                    onClick={onOpenDirectory}
                    data-testid="home-all-trees"
                  >
                    全部追问树
                    <ArrowRightIcon />
                  </button>
                )}
              </div>
              <ul className="dsh-learning-home-tree-list" data-testid="home-tree-list">
                {continueTrees.map((summary) => (
                  <li key={summary.tree.id}>
                    <button
                      type="button"
                      className="dsh-learning-home-tree"
                      onClick={() => actions.openTree(summary.tree.id)}
                      data-testid={`home-tree-${summary.tree.id}`}
                    >
                      <span className="dsh-learning-home-tree-body">
                        <span className="dsh-learning-home-tree-question">
                          {summary.rootQuestion}
                        </span>
                        <span className="dsh-learning-home-tree-meta">
                          <span>{summary.topicName ?? '未归类'}</span>
                          <span>未解 {summary.unresolvedCount}</span>
                          <span>到期 {summary.dueCount}</span>
                        </span>
                      </span>
                      <span className="dsh-learning-home-tree-arrow" aria-hidden="true">
                        <ArrowRightIcon />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          <div className="dsh-learning-home-quick">
            <button
              type="button"
              className="dsh-learning-home-quick-item"
              onClick={() => actions.showUnresolved()}
              data-testid="home-unresolved"
            >
              <span>未解问题</span>
              <strong data-testid="overview-unresolved-count">{unresolvedCount}</strong>
            </button>
            <button
              type="button"
              className="dsh-learning-home-quick-item"
              onClick={() => actions.showReviewCenter()}
              data-testid="home-due"
            >
              <span>到期复习</span>
              <strong data-testid="overview-due-count">{dueCount}</strong>
            </button>
          </div>

          <p className="dsh-learning-home-meta">
            <span>
              复习队列 <strong data-testid="overview-queue-count">{queueCount}</strong>
            </span>
            <span>
              盲测候选{' '}
              <strong data-testid="overview-blind-candidate-count">{candidateCount}</strong>
            </span>
            <span>
              追问树 <strong data-testid="overview-tree-count">{trees.length}</strong>
            </span>
            {blindMeta}
          </p>
        </section>
      ) : (
        <div className="dsh-learning-home-empty">
          <p data-testid="overview-empty">
            还没有学习记录。写下第一个问题，让理解从这里开始。
          </p>
          <p className="dsh-learning-home-meta">
            <span>
              未解问题 <strong data-testid="overview-unresolved-count">{unresolvedCount}</strong>
            </span>
            <span>
              到期复习 <strong data-testid="overview-due-count">{dueCount}</strong>
            </span>
            <span>
              复习队列 <strong data-testid="overview-queue-count">{queueCount}</strong>
            </span>
            <span>
              盲测候选{' '}
              <strong data-testid="overview-blind-candidate-count">{candidateCount}</strong>
            </span>
            <span>
              追问树 <strong data-testid="overview-tree-count">{trees.length}</strong>
            </span>
            {blindMeta}
          </p>
        </div>
      )}
    </section>
  );
}

export default OverviewView;
