import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import {
  TOPIC_FILTER_ALL,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import {
  buildTreeSummaries,
  filterTreeSummaries,
  parseTopicFilterValue,
  resolveTopicFilter,
  topicFilterValue,
} from './derive';
import { ChevronDownIcon, ChevronRightIcon, TagIcon } from './icons';
import { InfoTip } from './info-tip';

/**
 * 学习脉络页。
 *
 * 这里承载原先位于目录抽屉中的学习脉络业务：按分类筛选、查看每条脉络的根问题与
  * 未解/到期计数、打开脉络以及就地设置分类。分类筛选只作用于本列表，不改变全局
 * 计数；删除当前筛选的分类后由控制器回退到全部分类。
 */
export function ThreadsView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const data = state.snapshot?.data;
  const listHeadingId = useId();
  const [openTopicTreeId, setOpenTopicTreeId] = useState<string | null>(null);
  const topicTriggerRefs = useRef(new Map<string, HTMLButtonElement>());
  const pendingTopicFocusRef = useRef<string | null>(null);

  // 保存期间分类按钮会禁用，浏览器会因此移走焦点；等写入结束、按钮重新可用后再回焦。
  useEffect(() => {
    const pendingTreeId = pendingTopicFocusRef.current;
    if (pendingTreeId === null) {
      return;
    }
    const trigger = topicTriggerRefs.current.get(pendingTreeId);
    if (trigger === undefined || trigger.disabled || !trigger.isConnected) {
      return;
    }
    pendingTopicFocusRef.current = null;
    trigger.focus();
  });

  useEffect(() => {
    if (openTopicTreeId === null) {
      return;
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        const active = document.activeElement;
        const restoreFocus =
          active instanceof Element &&
          active.closest('.dsh-learning-topic-options') !== null;
        setOpenTopicTreeId(null);
        if (restoreFocus) {
          topicTriggerRefs.current.get(openTopicTreeId)?.focus();
        }
      }
    };
    const closeWhenOutside = (event: MouseEvent | TouchEvent): void => {
      const target = event.target;
      if (
        target instanceof Element &&
        (target.closest('.dsh-learning-thread-topic') !== null ||
          target.closest('.dsh-learning-topic-options') !== null)
      ) {
        return;
      }
      setOpenTopicTreeId(null);
    };
    document.addEventListener('keydown', closeOnEscape, true);
    document.addEventListener('mousedown', closeWhenOutside);
    document.addEventListener('touchstart', closeWhenOutside);
    return () => {
      document.removeEventListener('keydown', closeOnEscape, true);
      document.removeEventListener('mousedown', closeWhenOutside);
      document.removeEventListener('touchstart', closeWhenOutside);
    };
  }, [openTopicTreeId]);

  if (data === undefined) {
    return (
      <section className="dsh-learning-view dsh-learning-threads-view" data-testid="threads-view">
        <h2 className="dsh-learning-view-title">学习脉络</h2>
        <p className="dsh-learning-empty">还没有学习脉络。</p>
      </section>
    );
  }

  const summaries = buildTreeSummaries(state);
  const hasThreads = summaries.length > 0;
  const resolvedFilter = resolveTopicFilter(state.topicFilter, data.topics);
  const visibleTrees = filterTreeSummaries(summaries, resolvedFilter);
  const activeFilter = topicFilterValue(resolvedFilter);
  const filterOptions = [
    { value: 'all', label: '全部' },
    { value: 'uncategorized', label: '未分类' },
    ...data.topics.map((topic) => ({ value: `topic:${topic.id}`, label: topic.name })),
  ];

  const generationRunning = state.generation?.phase === 'running';
  const writesBlocked =
    state.write !== null ||
    state.queuedWriteCount > 0 ||
    generationRunning ||
    state.importing ||
    state.importConfirm !== null;

  const selectFilter = (value: string): void => {
    setOpenTopicTreeId(null);
    actions.setTopicFilter(parseTopicFilterValue(value));
  };

  return (
    <section className="dsh-learning-view dsh-learning-threads-view" data-testid="threads-view">
      <div className="dsh-learning-page-head">
        <div className="dsh-learning-heading-row">
          <h2 id={listHeadingId} className="dsh-learning-view-title">
            学习脉络
          </h2>
          <InfoTip
            label="学习脉络说明"
            title="学习脉络说明"
            triggerTestId="tree-info-button"
            panelTestId="tree-info-panel"
          >
            <p className="dsh-learning-info-text">
              一条学习脉络从一个根问题出发，包含所有追问分支；每个节点一问一答。
            </p>
            <p className="dsh-learning-info-text">
              未解问题指尚未理解的节点；复习问题由节点生成，用于到期复习与盲测。
            </p>
          </InfoTip>
          {hasThreads ? (
            <span className="dsh-learning-page-count" data-testid="threads-count">
              {summaries.length} 条
            </span>
          ) : null}
        </div>
        {hasThreads ? (
          <button
            type="button"
            className="dsh-learning-text-link"
            onClick={() => actions.showTopics()}
            data-testid="threads-manage-topics"
          >
            管理分类
          </button>
        ) : null}
      </div>

      {hasThreads ? (
        <div className="dsh-learning-threads-toolbar">
          <div
            className="dsh-learning-topic-filter"
            role="group"
            aria-label="按分类筛选学习脉络"
            data-testid="topic-filter"
          >
            <span className="dsh-learning-topic-filter-label">分类</span>
            {filterOptions.map((option) => {
              const selected = activeFilter === option.value;
              const key = option.value.replace(/^topic:/, '');
              return (
                <button
                  key={option.value}
                  type="button"
                  className="dsh-learning-filter-chip"
                  aria-pressed={selected}
                  data-testid={`topic-filter-${key}`}
                  onClick={() => selectFilter(option.value)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <span
            className="dsh-learning-threads-count dsh-learning-visually-hidden"
            data-testid="tree-list-count"
          >
            显示 {visibleTrees.length} / {summaries.length} 条
          </span>
        </div>
      ) : null}

      {visibleTrees.length === 0 ? (
        !hasThreads ? (
          <div
            className="dsh-learning-thread-empty dsh-learning-thread-empty-plain"
            data-testid="threads-empty"
          >
            <p className="dsh-learning-empty" data-testid="tree-list-empty">
              还没有学习脉络。
            </p>
          </div>
        ) : (
          <div className="dsh-learning-thread-empty" data-testid="threads-filter-empty">
            <p className="dsh-learning-empty" data-testid="tree-list-empty">
              当前分类下没有学习脉络。
            </p>
            <button
              type="button"
              className="dsh-learning-button dsh-learning-button-quiet"
              onClick={() => {
                setOpenTopicTreeId(null);
                actions.setTopicFilter(TOPIC_FILTER_ALL);
              }}
              data-testid="threads-clear-filter"
            >
              查看全部学习脉络
            </button>
          </div>
        )
      ) : (
        <ul
          className="dsh-learning-thread-list"
          aria-labelledby={listHeadingId}
          data-testid="tree-list"
        >
          {visibleTrees.map((summary) => {
            const {
              tree,
              rootQuestion,
              unresolvedCount: treeUnresolved,
              dueCount: treeDue,
            } = summary;
            const topicName =
              data.topics.find((topic) => topic.id === tree.topicId)?.name ?? '未分类';
            const menuOpen = openTopicTreeId === tree.id;
            return (
              <li
                key={tree.id}
                className="dsh-learning-thread-item"
                data-testid={`tree-item-${tree.id}`}
                data-topic-id={tree.topicId ?? ''}
              >
                <div className="dsh-learning-thread-main">
                  <button
                    type="button"
                    className="dsh-learning-thread-open"
                    onClick={() => actions.openTree(tree.id)}
                    data-testid={`tree-open-${tree.id}`}
                  >
                    <span className="dsh-learning-thread-question">{rootQuestion}</span>
                    <ChevronRightIcon className="dsh-learning-thread-open-arrow" />
                  </button>
                  <p className="dsh-learning-thread-counts">
                    <span>
                      未解问题{' '}
                      <strong data-testid={`tree-unresolved-count-${tree.id}`}>
                        {treeUnresolved}
                      </strong>
                    </span>
                    <span>
                      到期复习{' '}
                      <strong data-testid={`tree-due-count-${tree.id}`}>{treeDue}</strong>
                    </span>
                  </p>
                </div>
                <div className="dsh-learning-thread-topic">
                  <button
                    type="button"
                    className="dsh-learning-topic-trigger dsh-learning-thread-topic-trigger"
                    aria-label={`设置分类：${rootQuestion}`}
                    aria-expanded={menuOpen}
                    aria-controls={`tree-topic-menu-${tree.id}`}
                    title="设置分类"
                    disabled={writesBlocked}
                    data-testid={`tree-topic-button-${tree.id}`}
                    ref={(element) => {
                      if (element === null) {
                        topicTriggerRefs.current.delete(tree.id);
                      } else {
                        topicTriggerRefs.current.set(tree.id, element);
                      }
                    }}
                    onClick={() =>
                      setOpenTopicTreeId((current) => (current === tree.id ? null : tree.id))
                    }
                  >
                    <TagIcon />
                    <span>{topicName}</span>
                    <ChevronDownIcon />
                  </button>
                  {menuOpen ? (
                    <div
                      id={`tree-topic-menu-${tree.id}`}
                      className="dsh-learning-topic-options dsh-learning-thread-topic-options"
                      role="group"
                      aria-label={`设置分类：${rootQuestion}`}
                      data-testid={`tree-topic-menu-${tree.id}`}
                    >
                      {[{ id: '', name: '未分类' }, ...data.topics].map((topic) => {
                        const selected =
                          topic.id === '' ? tree.topicId === null : tree.topicId === topic.id;
                        return (
                          <button
                            key={topic.id === '' ? '__none__' : topic.id}
                            type="button"
                            className="dsh-learning-topic-option"
                            aria-pressed={selected}
                            disabled={writesBlocked}
                            data-testid={`tree-topic-option-${tree.id}-${
                              topic.id === '' ? 'uncategorized' : topic.id
                            }`}
                            onClick={() => {
                              pendingTopicFocusRef.current = tree.id;
                              setOpenTopicTreeId(null);
                              void actions.assignTreeTopic(
                                tree.id,
                                topic.id === '' ? null : topic.id,
                              );
                            }}
                          >
                            {topic.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default ThreadsView;
