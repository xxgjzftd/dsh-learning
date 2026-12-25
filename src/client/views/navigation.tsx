import { useEffect, useId, useState, type ReactElement } from 'react';
import {
  selectDueQuestions,
  selectUnresolvedNodes,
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
import { ChevronDownIcon, HomeIcon, TagIcon } from './icons';
import { InfoTip } from './info-tip';
import { RootQuestionForm } from './root-question-form';
import { TopicManager } from './topic-manager';

/**
 * 学习目录内容。
 *
 * 渲染在右侧抽屉中：学习总览、非首页时的根问题提问区、全局未解与到期入口、主题筛选与
 * 追问树列表，以及默认收起的主题管理与盲测及数据操作。主题筛选只作用于追问树列表，
 * 不改变全局计数与待复习数据；切换视图的控件在动作后通知外层收起抽屉。
 */
export function Navigation({
  state,
  actions,
  showComposer,
  onNavigate,
}: {
  state: LearningClientState;
  actions: LearningActions;
  /** 首页由 hero 输入承担提问，目录内不再重复渲染根问题表单。 */
  showComposer: boolean;
  /** 视图跳转或提交根问题后调用，用于收起抽屉。 */
  onNavigate?: () => void;
}): ReactElement | null {
  const data = state.snapshot?.data;
  const importId = useId();
  const composerHeadingId = useId();
  const treeHeadingId = useId();
  const [openTopicTreeId, setOpenTopicTreeId] = useState<string | null>(null);

  useEffect(() => {
    setOpenTopicTreeId(null);
  }, [state.view]);

  useEffect(() => {
    if (openTopicTreeId === null) {
      return;
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        setOpenTopicTreeId(null);
      }
    };
    const closeWhenOutside = (event: MouseEvent | TouchEvent): void => {
      const target = event.target;
      if (
        target instanceof Element &&
        (target.closest('.dsh-learning-nav-tree-topic') !== null ||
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
    return null;
  }

  const summaries = buildTreeSummaries(state);
  const resolvedFilter = resolveTopicFilter(state.topicFilter, data.topics);
  const visibleTrees = filterTreeSummaries(summaries, resolvedFilter);
  const activeFilter = topicFilterValue(resolvedFilter);
  const filterOptions = [
    { value: 'all', label: '全部' },
    { value: 'uncategorized', label: '未归类' },
    ...data.topics.map((topic) => ({ value: `topic:${topic.id}`, label: topic.name })),
  ];
  const unresolvedCount = selectUnresolvedNodes(state).length;
  const dueCount = selectDueQuestions(state).length;

  const generationRunning = state.generation?.phase === 'running';
  const writesBlocked =
    state.write !== null ||
    state.queuedWriteCount > 0 ||
    generationRunning ||
    state.importing ||
    state.importConfirm !== null;

  const handleImportFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const input = event.currentTarget;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (file === null) {
      return;
    }
    void actions.beginImport(file, file.name);
  };

  const navigate = (action: () => void): void => {
    action();
    onNavigate?.();
  };

  return (
    <nav className="dsh-learning-nav" aria-label="学习导航" data-testid="learning-nav">
      <div className="dsh-learning-nav-top">
        <button
          type="button"
          className="dsh-learning-nav-home"
          aria-current={state.view === 'overview' ? 'page' : undefined}
          onClick={() => navigate(() => actions.showOverview())}
          data-testid="nav-overview"
        >
          <HomeIcon className="dsh-learning-nav-home-icon" />
          <span>学习总览</span>
        </button>
      </div>

      {showComposer ? (
        <section
          className="dsh-learning-nav-section dsh-learning-nav-ask"
          aria-labelledby={composerHeadingId}
        >
          <h3 id={composerHeadingId} className="dsh-learning-nav-heading">
            开启新追问
          </h3>
          <RootQuestionForm
            state={state}
            actions={actions}
            variant="compact"
            onSubmitted={onNavigate}
          />
        </section>
      ) : null}

      <div className="dsh-learning-nav-counts" role="group" aria-label="全局学习计数">
        <button
          type="button"
          className="dsh-learning-nav-count"
          aria-current={state.view === 'unresolved' ? 'page' : undefined}
          onClick={() => navigate(() => actions.showUnresolved())}
          data-testid="nav-unresolved"
        >
          <span className="dsh-learning-nav-count-label">未解问题</span>
          <strong data-testid="nav-unresolved-count">{unresolvedCount}</strong>
        </button>
        <button
          type="button"
          className="dsh-learning-nav-count"
          aria-current={state.view === 'review-center' ? 'page' : undefined}
          onClick={() => navigate(() => actions.showReviewCenter())}
          data-testid="nav-due"
        >
          <span className="dsh-learning-nav-count-label">到期复习</span>
          <strong data-testid="nav-due-count">{dueCount}</strong>
        </button>
      </div>

      <section className="dsh-learning-nav-section" aria-labelledby={treeHeadingId}>
        <div className="dsh-learning-nav-section-head">
          <div className="dsh-learning-heading-row">
            <h3 id={treeHeadingId} className="dsh-learning-nav-heading">
              追问树
            </h3>
            <InfoTip
              label="追问树说明"
              title="追问树说明"
              triggerTestId="tree-info-button"
              panelTestId="tree-info-panel"
              panelClassName="dsh-learning-home-info"
            >
              <p className="dsh-learning-info-text">
                追问树从一个根问题出发，连同它的所有追问分支组成完整的学习脉络。每个节点是一问一答。
              </p>
              <p className="dsh-learning-info-text">
                未解问题指树中尚未理解的节点。复习问题由节点生成，到期后进入复习中心，也可用于盲测。
              </p>
            </InfoTip>
          </div>
          <span className="dsh-learning-tree-count-hint" data-testid="tree-list-count">
            显示 {visibleTrees.length} / {summaries.length} 棵
          </span>
        </div>
        <div
          className="dsh-learning-topic-filter"
          role="group"
          aria-label="按主题筛选追问树"
          data-testid="topic-filter"
        >
          <span className="dsh-learning-topic-filter-label">主题</span>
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
                onClick={() => actions.setTopicFilter(parseTopicFilterValue(option.value))}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {visibleTrees.length === 0 ? (
          <p className="dsh-learning-empty dsh-learning-empty-small" data-testid="tree-list-empty">
            {summaries.length === 0 ? '还没有追问树。' : '当前主题筛选下没有追问树。'}
          </p>
        ) : (
          <ul className="dsh-learning-nav-tree-list" data-testid="tree-list">
            {visibleTrees.map((summary) => {
              const {
                tree,
                rootQuestion,
                unresolvedCount: treeUnresolved,
                dueCount: treeDue,
              } = summary;
              const current = state.view === 'node' && state.currentTreeId === tree.id;
              return (
                <li
                  key={tree.id}
                  className={`dsh-learning-nav-tree-item${
                    current ? ' dsh-learning-nav-tree-item-current' : ''
                  }`}
                  data-testid={`tree-item-${tree.id}`}
                  data-topic-id={tree.topicId ?? ''}
                >
                  <button
                    type="button"
                    className="dsh-learning-nav-tree-open"
                    aria-current={current ? 'true' : undefined}
                    onClick={() => navigate(() => actions.openTree(tree.id))}
                    data-testid={`tree-open-${tree.id}`}
                  >
                    {rootQuestion}
                  </button>
                  <div className="dsh-learning-nav-tree-meta">
                    <p className="dsh-learning-nav-tree-counts">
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
                    <div className="dsh-learning-nav-tree-topic">
                      <button
                        type="button"
                        className="dsh-learning-topic-trigger"
                        aria-label={`设置主题归类：${rootQuestion}`}
                        aria-expanded={openTopicTreeId === tree.id}
                        aria-controls={`tree-topic-menu-${tree.id}`}
                        title="设置主题归类"
                        disabled={writesBlocked}
                        data-testid={`tree-topic-button-${tree.id}`}
                        onClick={() =>
                          setOpenTopicTreeId((current) =>
                            current === tree.id ? null : tree.id,
                          )
                        }
                      >
                        <TagIcon />
                        <span>
                          {data.topics.find((topic) => topic.id === tree.topicId)?.name ??
                            '未归类'}
                        </span>
                        <ChevronDownIcon />
                      </button>
                    </div>
                  </div>
                  {openTopicTreeId === tree.id ? (
                    <div
                      id={`tree-topic-menu-${tree.id}`}
                      className="dsh-learning-topic-options"
                      role="group"
                      aria-label={`设置主题归类：${rootQuestion}`}
                      data-testid={`tree-topic-menu-${tree.id}`}
                    >
                      {[{ id: '', name: '未归类' }, ...data.topics].map((topic) => {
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
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <details className="dsh-learning-nav-details" data-testid="nav-topic-details">
        <summary className="dsh-learning-nav-details-summary">主题管理</summary>
        <div className="dsh-learning-nav-details-body">
          <TopicManager state={state} actions={actions} writesBlocked={writesBlocked} />
        </div>
      </details>

      <details className="dsh-learning-nav-details" data-testid="nav-data-details">
        <summary className="dsh-learning-nav-details-summary">盲测与数据</summary>
        <div className="dsh-learning-nav-details-body">
          <div className="dsh-learning-nav-actions">
            {state.view === 'blind-select' ? null : (
              <button
                type="button"
                className="dsh-learning-button"
                onClick={() => navigate(() => actions.openBlindSelect())}
                data-testid="nav-blind-start"
              >
                开始盲测
              </button>
            )}
            <button
              type="button"
              className="dsh-learning-button"
              aria-current={state.view === 'blind-result' ? 'page' : undefined}
              onClick={() => navigate(() => actions.openBlindResult())}
              data-testid="nav-blind-result"
            >
              最近盲测结果
            </button>
          </div>
          <div className="dsh-learning-data-actions">
            <button
              type="button"
              className="dsh-learning-button"
              disabled={state.exporting || state.importing || state.importConfirm !== null}
              aria-busy={state.exporting}
              onClick={() => void actions.exportArchive()}
              data-testid="export-button"
            >
              <span role="status" aria-live="polite">
                {state.exporting ? '正在导出…' : '导出学习数据'}
              </span>
            </button>
            <label className="dsh-learning-field-label" htmlFor={importId}>
              导入学习数据（ZIP）
            </label>
            <input
              id={importId}
              className="dsh-learning-file-input"
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed"
              disabled={state.importing || state.exporting || state.importConfirm !== null}
              data-testid="import-input"
              onChange={handleImportFile}
            />
          </div>
        </div>
      </details>
    </nav>
  );
}

export default Navigation;
