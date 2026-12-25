import type { ReactElement } from 'react';
import type { LearningActions, LearningClientState } from '../contracts';
import { InfoTip } from './info-tip';
import { TopicManager } from './topic-manager';

/**
 * 分类管理页。
 *
 * 新建、重命名与删除分类由 `TopicManager` 完成；这里负责页面标题、说明与固定的只读
 * 「未分类」行。分类反馈走全局 banner，但页面不在抽屉中，因此始终可见。
 */
export function TopicsView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const data = state.snapshot?.data;
  const topics = data?.topics ?? [];
  const uncategorizedCount = (data?.trees ?? []).filter((tree) => tree.topicId === null).length;

  const generationRunning = state.generation?.phase === 'running';
  const writesBlocked =
    state.write !== null ||
    state.queuedWriteCount > 0 ||
    generationRunning ||
    state.importing ||
    state.importConfirm !== null;

  return (
    <section className="dsh-learning-view dsh-learning-topics-view" data-testid="topics-view">
      <div className="dsh-learning-page-head">
        <div className="dsh-learning-heading-row">
          <h2 className="dsh-learning-view-title">分类</h2>
          <InfoTip
            label="分类说明"
            title="分类说明"
            triggerTestId="topics-info-button"
            panelTestId="topics-info-panel"
          >
            <p className="dsh-learning-info-text">
              分类用于归组学习脉络；一条学习脉络最多一个分类。
            </p>
            <p className="dsh-learning-info-text">
              删除分类后，关联学习脉络归入未分类；节点、回答与复习问题保留。
            </p>
          </InfoTip>
          <span className="dsh-learning-page-count" data-testid="topics-count">
            {topics.length} 个
          </span>
        </div>
      </div>

      <div className="dsh-learning-topics-panel">
        <TopicManager state={state} actions={actions} writesBlocked={writesBlocked} />
        <div className="dsh-learning-topics-fixed" data-testid="uncategorized-summary">
          <span className="dsh-learning-topics-fixed-name">未分类</span>
          <span className="dsh-learning-topics-fixed-count">
            {uncategorizedCount} 条学习脉络
          </span>
          <span className="dsh-learning-badge dsh-learning-badge-muted">只读</span>
        </div>
      </div>
    </section>
  );
}

export default TopicsView;
