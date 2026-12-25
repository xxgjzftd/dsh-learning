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
import { InfoTip } from './info-tip';
import { RootQuestionForm } from './root-question-form';

/**
 * 学习总览。
 *
 * 页面只保留细顶栏与居中的单个根问题输入卡片。最近追问树以最多三行的轻量列表出现在
 * 输入卡片下方；说明与全局计数收在输入卡片内的 info popover 中，关闭时内容仍保留 DOM。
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

  const overviewInfo = (
    <InfoTip
      label="学习说明与概况"
      title="学习说明与概况"
      triggerClassName="dsh-learning-composer-info"
      triggerTestId="home-info-button"
      panelClassName="dsh-learning-home-info"
      panelTestId="home-info-panel"
    >
      <div className="dsh-learning-info-block">
        <h3 className="dsh-learning-info-heading">学习说明</h3>
        <ul className="dsh-learning-info-list">
          <li>输入问题后，AI 回答并建立追问树。</li>
          <li>在回答中选中文字可以继续追问。</li>
          <li>理解后可以复述与复习；Ctrl/Cmd + Enter 提交。</li>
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
            <dt>复习队列</dt>
            <dd data-testid="overview-queue-count">{queueCount}</dd>
          </div>
          <div>
            <dt>盲测候选</dt>
            <dd data-testid="overview-blind-candidate-count">{candidateCount}</dd>
          </div>
          <div>
            <dt>追问树</dt>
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
        <p className="dsh-learning-info-text">
          未解问题指尚未理解的节点；复习问题由节点生成，用于到期复习与盲测。
        </p>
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
        <RootQuestionForm
          state={state}
          actions={actions}
          variant="hero"
          leadingInfo={overviewInfo}
        />
      </div>

      {continueTrees.length > 0 ? (
        <section className="dsh-learning-home-secondary" aria-label="最近追问树">
          <div className="dsh-learning-home-section-head">
            <h3 className="dsh-learning-home-kicker">最近</h3>
            {onOpenDirectory === undefined ? null : (
              <button
                type="button"
                className="dsh-learning-home-all"
                onClick={onOpenDirectory}
                aria-label="打开全部追问树"
                title="打开全部追问树"
                data-testid="home-all-trees"
              >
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
                      <span>未解 {summary.unresolvedCount}</span>
                      <span>到期 {summary.dueCount}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

export default OverviewView;
