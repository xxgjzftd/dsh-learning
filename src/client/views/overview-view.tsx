import type { ReactElement } from 'react';
import { deriveLatestBlindTest } from '../../shared/pure';
import {
  selectBlindCandidates,
  selectDueQuestions,
  selectReviewQueue,
  selectUnresolvedNodes,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import { buildTreeSummaries, sortTreeSummariesByRecency } from './derive';
import { ArrowRightIcon } from './icons';
import { InfoTip } from './info-tip';
import { RootQuestionForm } from './root-question-form';

/**
 * 学习总览。
 *
 * 页面只保留细顶栏、居中的单个根问题输入卡片与「最近学习脉络」区。最近脉络始终显示，
 * 最多三行，按树内最新节点时间倒序；空态只留一行轻量提示。说明与全局计数收在输入
 * 卡片内的 info popover 中，关闭时内容仍保留 DOM。完整学习脉络列表在学习脉络页。
 */
export function OverviewView({
  state,
  actions,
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
  const latestBlind = data === undefined ? null : deriveLatestBlindTest(data);
  const hasAnyData =
    trees.length > 0 || nodes.length > 0 || queueCount > 0 || topics.length > 0;
  const continueTrees = sortTreeSummariesByRecency(buildTreeSummaries(state)).slice(0, 3);
  const latestBlindText =
    latestBlind === null ? '—' : `${latestBlind.correctCount} / ${latestBlind.totalCount}`;

  const overviewInfo = (
    <InfoTip
      label="学习说明与概况"
      title="学习说明与概况"
      triggerClassName="dsh-learning-composer-info"
      panelClassName="dsh-learning-home-info"
      panelTestId="home-info-panel"
      triggerTestId="home-info-button"
    >
      <div className="dsh-learning-info-block">
        <h3 className="dsh-learning-info-heading">学习说明</h3>
        <ul className="dsh-learning-info-list">
          <li>输入问题后，AI 回答并建立学习脉络。</li>
          <li>在回答中选中文字可以继续追问。</li>
          <li>理解后可以复述与复习；Ctrl/Cmd + Enter 提交。</li>
          <li>未解问题指尚未理解的节点；复习问题由节点生成，用于到期复习与盲测。</li>
        </ul>
      </div>
      <div className="dsh-learning-info-block">
        <h3 className="dsh-learning-info-heading">学习概况</h3>
        <dl className="dsh-learning-info-counts">
          <div>
            <dt>未解问题</dt>
            <dd data-testid="overview-unresolved-count">{unresolvedCount}</dd>
          </div>
          <div>
            <dt>到期复习</dt>
            <dd data-testid="overview-due-count">{dueCount}</dd>
          </div>
          <div>
            <dt>全部复习问题</dt>
            <dd data-testid="overview-queue-count">{queueCount}</dd>
          </div>
          <div>
            <dt>盲测候选</dt>
            <dd data-testid="overview-blind-candidate-count">{candidateCount}</dd>
          </div>
          <div>
            <dt>学习脉络</dt>
            <dd data-testid="overview-tree-count">{trees.length}</dd>
          </div>
          <div>
            <dt>最近盲测</dt>
            <dd>
              <span data-testid="overview-latest-blind">
                <strong data-testid="overview-blind-count">{latestBlindText}</strong>
              </span>
            </dd>
          </div>
        </dl>
        <p className="dsh-learning-info-empty" data-testid="overview-empty" hidden={hasAnyData}>
          还没有学习记录。
        </p>
      </div>
    </InfoTip>
  );

  return (
    <section className="dsh-learning-view dsh-learning-overview" data-testid="overview-view">
      <h2 className="dsh-learning-visually-hidden">学习总览</h2>

      <div className="dsh-learning-home-composer">
        <RootQuestionForm state={state} actions={actions} leadingInfo={overviewInfo} />
      </div>

      <section className="dsh-learning-home-secondary" aria-label="最近学习脉络">
        <div className="dsh-learning-home-section-head">
          <h3 className="dsh-learning-home-kicker">最近学习脉络</h3>
          <button
            type="button"
            className="dsh-learning-home-all dsh-learning-home-all-text"
            onClick={() => actions.showThreads()}
            data-testid="home-all-threads"
          >
            <span>全部学习脉络</span>
            <ArrowRightIcon />
          </button>
        </div>
        {continueTrees.length === 0 ? (
          <p
            className="dsh-learning-empty dsh-learning-home-tree-empty"
            data-testid="home-tree-empty"
          >
            还没有学习脉络。
          </p>
        ) : (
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
                      <span>{summary.topicName ?? '未分类'}</span>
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
        )}
      </section>
    </section>
  );
}
