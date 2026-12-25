import type { ReactElement } from 'react';
import {
  selectCurrentPath,
  selectCurrentTree,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import type { LearningNode } from '../../shared/pure';

/**
 * 节点工作区里的完整学习脉络。
 *
 * 面板默认收起，收起时节点仍保留在 DOM 中。当前路径以 `data-current-path` 与
 * `aria-current` 标记。折叠通过不渲染子节点实现，折叠状态来自控制器的
 * `collapsedNodeIds`，不写入学习数据。
 */
export function FullTree({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const tree = selectCurrentTree(state);
  const data = state.snapshot?.data;
  const pathIds = new Set(selectCurrentPath(state).map((node) => node.id));
  const currentNodeId = state.currentNodeId;
  const collapsed = state.collapsedNodeIds;

  let root: LearningNode | null = null;
  let nodeCount = 0;
  const childrenByParent = new Map<string, LearningNode[]>();
  if (tree !== null && data !== undefined) {
    for (const node of data.nodes) {
      if (node.treeId !== tree.id) {
        continue;
      }
      nodeCount += 1;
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
    <details className="dsh-learning-full-tree" data-testid="full-tree">
      <summary className="dsh-learning-full-tree-summary">
        <span className="dsh-learning-full-tree-title">完整学习脉络</span>
        <span className="dsh-learning-full-tree-count">{nodeCount} 个节点</span>
      </summary>
      {root === null ? (
        <p className="dsh-learning-empty dsh-learning-empty-small">学习脉络没有可显示的节点。</p>
      ) : (
        <ul className="dsh-learning-tree-root">{renderNode(root)}</ul>
      )}
    </details>
  );
}

export default FullTree;
