import { useId, type ReactElement } from 'react';
import {
  selectCurrentPath,
  selectCurrentTree,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import type { LearningNode } from '../../shared/pure';

/**
 * 节点工作区里的完整追问树。
 *
 * 当前路径保持展开并以 `data-current-path` 与 `aria-current` 标记。折叠通过不渲染
 * 子节点实现，折叠状态来自控制器的 `collapsedNodeIds`，不写入学习数据。
 */
export function FullTree({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const headingId = useId();
  const tree = selectCurrentTree(state);
  const data = state.snapshot?.data;
  const pathIds = new Set(selectCurrentPath(state).map((node) => node.id));
  const currentNodeId = state.currentNodeId;
  const collapsed = state.collapsedNodeIds;

  let root: LearningNode | null = null;
  const childrenByParent = new Map<string, LearningNode[]>();
  if (tree !== null && data !== undefined) {
    for (const node of data.nodes) {
      if (node.treeId !== tree.id) {
        continue;
      }
      if (node.id === tree.rootNodeId) {
        root = node;
      }
      if (node.parentId !== null) {
        const siblings = childrenByParent.get(node.parentId);
        if (siblings === undefined) {
          childrenByParent.set(node.parentId, [node]);
        } else {
          siblings.push(node);
        }
      }
    }
  }

  const renderNode = (node: LearningNode): ReactElement => {
    const children = childrenByParent.get(node.id) ?? [];
    const hasChildren = children.length > 0;
    const onPath = pathIds.has(node.id);
    const isCurrent = node.id === currentNodeId;
    const isCollapsed = collapsed.has(node.id) && !onPath;
    const rowClass = [
      'dsh-learning-tree-row',
      onPath ? 'dsh-learning-tree-row-on-path' : '',
      isCurrent ? 'dsh-learning-tree-row-current' : '',
    ]
      .filter((value) => value.length > 0)
      .join(' ');

    return (
      <li
        key={node.id}
        className="dsh-learning-tree-node"
        data-testid={`tree-node-item-${node.id}`}
        data-current-path={onPath ? 'true' : undefined}
        data-current={isCurrent ? 'true' : undefined}
      >
        <div className={rowClass}>
          {hasChildren ? (
            onPath ? (
              <button
                type="button"
                className="dsh-learning-tree-toggle"
                disabled
                aria-expanded="true"
                aria-label={`当前路径保持展开：${node.question}`}
                title="当前路径保持展开，切换到其他节点后可折叠此分支。"
                data-testid={`tree-toggle-${node.id}`}
              >
                保持展开
              </button>
            ) : (
              <button
                type="button"
                className="dsh-learning-tree-toggle"
                aria-expanded={!isCollapsed}
                aria-label={`${isCollapsed ? '展开' : '折叠'}分支：${node.question}`}
                onClick={() => actions.toggleNodeCollapsed(node.id)}
                data-testid={`tree-toggle-${node.id}`}
              >
                {isCollapsed ? '展开' : '折叠'}
              </button>
            )
          ) : (
            <span className="dsh-learning-tree-toggle-spacer" aria-hidden="true" />
          )}
          <button
            type="button"
            className={`dsh-learning-tree-open${isCurrent ? ' dsh-learning-tree-open-current' : ''}`}
            aria-current={isCurrent ? 'page' : undefined}
            onClick={() => actions.openNode(node.id)}
            data-testid={`tree-node-${node.id}`}
          >
            {node.question}
          </button>
          {isCurrent ? <span className="dsh-learning-badge dsh-learning-badge-current">当前</span> : null}
        </div>
        {hasChildren && !isCollapsed ? (
          <ul className="dsh-learning-tree-children">
            {children.map((child) => renderNode(child))}
          </ul>
        ) : null}
      </li>
    );
  };

  return (
    <section
      className="dsh-learning-full-tree"
      aria-labelledby={headingId}
      data-testid="full-tree"
    >
      <h3 id={headingId} className="dsh-learning-section-title">
        完整追问树
      </h3>
      <p className="dsh-learning-hint">
        点击节点切换当前问题；当前路径保持展开，其余分支可以折叠或展开。
      </p>
      {root === null ? (
        <p className="dsh-learning-empty dsh-learning-empty-small">追问树没有可显示的节点。</p>
      ) : (
        <ul className="dsh-learning-tree-root">{renderNode(root)}</ul>
      )}
    </section>
  );
}

export default FullTree;
