import type { ReactElement } from 'react';
import {
  selectUnresolvedNodes,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import { getNodeTopicName, getRootQuestion } from './derive';
import { ChevronRightIcon } from './icons';
import { InfoTip } from './info-tip';
import { formatDateTime, UNDERSTANDING_LABELS } from './labels';

/**
 * 未解问题列表。
 *
 * 列出全部理解状态为「未理解」或「暂缓」的节点，顺序由共享派生决定。分类筛选不影响
 * 本列表。列表只显示问题、理解状态、分类与所属学习脉络，不显示回答内容；根节点本身
 * 就是所属学习脉络的根问题，不再重复展示「所属学习脉络」。
 */
export function UnresolvedView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const data = state.snapshot?.data;
  const nodes = selectUnresolvedNodes(state);
  const treeById = new Map((data?.trees ?? []).map((tree) => [tree.id, tree]));

  return (
    <section className="dsh-learning-view dsh-learning-unresolved-view" data-testid="unresolved-view">
      <div className="dsh-learning-page-head">
        <div className="dsh-learning-heading-row">
          <h2 className="dsh-learning-view-title">
            未解问题 <span className="dsh-learning-count-badge">{nodes.length}</span>
          </h2>
          <InfoTip
            label="未解问题说明"
            title="未解问题说明"
            triggerTestId="unresolved-info-button"
            panelTestId="unresolved-info-panel"
          >
            <p className="dsh-learning-info-text">
              理解状态为「未理解」或「暂缓」的节点；分类筛选不影响本列表。
            </p>
          </InfoTip>
        </div>
      </div>

      {nodes.length === 0 ? (
        <div className="dsh-learning-empty-card" data-testid="unresolved-empty">
          <p>当前没有未解问题。</p>
        </div>
      ) : (
        <ul className="dsh-learning-unresolved-list" data-testid="unresolved-list">
          {nodes.map((node) => {
            const tree = treeById.get(node.treeId) ?? null;
            const rootQuestion =
              data === undefined || tree === null ? null : getRootQuestion(data, tree);
            const topicName = data === undefined ? null : getNodeTopicName(data, node);
            const isTreeRoot = tree !== null && tree.rootNodeId === node.id;
            const showRoot = !isTreeRoot && rootQuestion !== null;
            return (
              <li
                key={node.id}
                className="dsh-learning-card dsh-learning-unresolved-item"
                data-testid={`unresolved-item-${node.id}`}
                data-understanding={node.understanding}
              >
                <div className="dsh-learning-unresolved-head">
                  <span
                    className={`dsh-learning-badge ${
                      node.understanding === 'not_understood'
                        ? 'dsh-learning-badge-danger'
                        : 'dsh-learning-badge-warn'
                    }`}
                    data-testid={`unresolved-understanding-${node.id}`}
                  >
                    {UNDERSTANDING_LABELS[node.understanding]}
                  </span>
                  <span className="dsh-learning-badge dsh-learning-badge-muted">
                    {topicName ?? '未分类'}
                  </span>
                  {node.createdAt.length > 0 ? (
                    <time className="dsh-learning-meta" dateTime={node.createdAt}>
                      创建于 {formatDateTime(node.createdAt)}
                    </time>
                  ) : null}
                </div>
                <h3 className="dsh-learning-unresolved-question">{node.question}</h3>
                {showRoot ? (
                  <p className="dsh-learning-meta" data-testid={`unresolved-root-${node.id}`}>
                    所属学习脉络：{rootQuestion}
                  </p>
                ) : null}
                <div className="dsh-learning-inline-row">
                  <button
                    type="button"
                    className="dsh-learning-button dsh-learning-button-primary dsh-learning-unresolved-open"
                    aria-label={`打开节点：${node.question}`}
                    onClick={() => actions.openNode(node.id)}
                    data-testid={`unresolved-open-${node.id}`}
                  >
                    <span>打开节点</span>
                    <ChevronRightIcon />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default UnresolvedView;
