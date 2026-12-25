import { useId, type FormEvent, type KeyboardEvent, type ReactElement } from 'react';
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
import { TopicManager } from './topic-manager';

/**
 * 常驻学习导航。
 *
 * 包含根问题提问区、全局未解与到期计数入口、主题筛选与追问树列表、主题管理、
 * 盲测入口与导入导出。主题筛选只作用于追问树列表，不改变全局计数与待复习数据。
 * 复习会话与盲测会话使用专注布局，不渲染本导航，避免在作答与会话期间暴露来源问题。
 */
export function Navigation({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement | null {
  const data = state.snapshot?.data;
  const rootInputId = useId();
  const rootErrorId = useId();
  const filterId = useId();
  const importId = useId();
  const questionHeadingId = useId();
  const treeHeadingId = useId();
  const topicHeadingId = useId();
  const dataHeadingId = useId();

  if (data === undefined) {
    return null;
  }

  const summaries = buildTreeSummaries(state);
  const resolvedFilter = resolveTopicFilter(state.topicFilter, data.topics);
  const visibleTrees = filterTreeSummaries(summaries, resolvedFilter);
  const unresolvedCount = selectUnresolvedNodes(state).length;
  const dueCount = selectDueQuestions(state).length;

  const generationRunning = state.generation?.phase === 'running';
  const rootRunning =
    generationRunning === true && state.generation?.task === 'answer-initial';
  const unresolvedWrite = state.write !== null && state.write.status !== 'saving';
  const canGenerate =
    !generationRunning &&
    !state.importing &&
    state.importConfirm === null &&
    !unresolvedWrite;
  const rootLocked = rootRunning || state.importing || state.importConfirm !== null;
  const writesBlocked =
    state.write !== null ||
    state.queuedWriteCount > 0 ||
    generationRunning ||
    state.importing ||
    state.importConfirm !== null;
  const rootError = state.rootQuestionError;

  const submitRoot = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!canGenerate) {
      return;
    }
    void actions.submitRootQuestion();
  };

  const handleRootKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (canGenerate && !rootLocked) {
        void actions.submitRootQuestion();
      }
    }
  };

  const handleImportFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const input = event.currentTarget;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (file === null) {
      return;
    }
    void actions.beginImport(file, file.name);
  };

  return (
    <nav className="dsh-learning-nav" aria-label="学习导航" data-testid="learning-nav">
      <div className="dsh-learning-nav-top">
        <button
          type="button"
          className="dsh-learning-nav-home"
          aria-current={state.view === 'overview' ? 'page' : undefined}
          onClick={() => actions.showOverview()}
          data-testid="nav-overview"
        >
          学习总览
        </button>
      </div>

      <section className="dsh-learning-nav-section" aria-labelledby={questionHeadingId}>
        <h2 id={questionHeadingId} className="dsh-learning-nav-heading">
          提问
        </h2>
        <form className="dsh-learning-root-form" onSubmit={submitRoot} aria-label="提交根问题">
          <label className="dsh-learning-field-label" htmlFor={rootInputId}>
            根问题
          </label>
          <textarea
            id={rootInputId}
            className="dsh-learning-textarea"
            rows={3}
            placeholder="输入你想弄懂的问题…"
            value={state.rootQuestionDraft}
            disabled={rootLocked}
            aria-invalid={rootError !== null}
            aria-describedby={rootError === null ? undefined : rootErrorId}
            data-testid="root-question-input"
            onChange={(event) => actions.setRootQuestionDraft(event.target.value)}
            onKeyDown={handleRootKeyDown}
          />
          {rootError === null ? null : (
            <p
              id={rootErrorId}
              className="dsh-learning-error-text"
              role="alert"
              data-testid="root-question-error"
            >
              {rootError}
            </p>
          )}
          <div className="dsh-learning-root-form-actions">
            <button
              type="submit"
              className="dsh-learning-button dsh-learning-button-primary"
              disabled={!canGenerate}
              data-testid="root-question-submit"
            >
              {rootRunning ? '正在生成回答…' : '提交问题'}
            </button>
            <span className="dsh-learning-hint">Ctrl + Enter 提交</span>
          </div>
        </form>
      </section>

      <div className="dsh-learning-nav-counts" role="group" aria-label="全局学习计数">
        <button
          type="button"
          className="dsh-learning-nav-count"
          aria-current={state.view === 'unresolved' ? 'page' : undefined}
          onClick={() => actions.showUnresolved()}
          data-testid="nav-unresolved"
        >
          <span>未解问题</span>
          <strong data-testid="nav-unresolved-count">{unresolvedCount}</strong>
        </button>
        <button
          type="button"
          className="dsh-learning-nav-count"
          aria-current={state.view === 'review-center' ? 'page' : undefined}
          onClick={() => actions.showReviewCenter()}
          data-testid="nav-due"
        >
          <span>到期复习</span>
          <strong data-testid="nav-due-count">{dueCount}</strong>
        </button>
      </div>

      <section className="dsh-learning-nav-section" aria-labelledby={treeHeadingId}>
        <h2 id={treeHeadingId} className="dsh-learning-nav-heading">
          追问树
        </h2>
        <div className="dsh-learning-filter">
          <label className="dsh-learning-field-label" htmlFor={filterId}>
            主题筛选
          </label>
          <select
            id={filterId}
            className="dsh-learning-select"
            value={topicFilterValue(resolvedFilter)}
            data-testid="topic-filter"
            onChange={(event) =>
              actions.setTopicFilter(parseTopicFilterValue(event.target.value))
            }
          >
            <option value="all">全部主题</option>
            <option value="uncategorized">未归类</option>
            {data.topics.map((topic) => (
              <option key={topic.id} value={`topic:${topic.id}`}>
                {topic.name}
              </option>
            ))}
          </select>
          <span className="dsh-learning-hint" data-testid="tree-list-count">
            显示 {visibleTrees.length} / {summaries.length} 棵追问树
          </span>
        </div>
        {visibleTrees.length === 0 ? (
          <p className="dsh-learning-empty dsh-learning-empty-small" data-testid="tree-list-empty">
            {summaries.length === 0
              ? '还没有追问树。在提问区输入根问题，开始记录你的学习路径。'
              : '当前主题筛选下没有追问树。可以切换到其他主题。'}
          </p>
        ) : (
          <ul className="dsh-learning-nav-tree-list" data-testid="tree-list">
            {visibleTrees.map((summary) => {
              const { tree, rootQuestion, unresolvedCount: treeUnresolved, dueCount: treeDue } = summary;
              const current = state.view === 'node' && state.currentTreeId === tree.id;
              return (
                <li
                  key={tree.id}
                  className={`dsh-learning-nav-tree-item${current ? ' dsh-learning-nav-tree-item-current' : ''}`}
                  data-testid={`tree-item-${tree.id}`}
                  data-topic-id={tree.topicId ?? ''}
                >
                  <button
                    type="button"
                    className="dsh-learning-nav-tree-open"
                    aria-current={current ? 'true' : undefined}
                    onClick={() => actions.openTree(tree.id)}
                    data-testid={`tree-open-${tree.id}`}
                  >
                    {rootQuestion}
                  </button>
                  <p className="dsh-learning-nav-tree-counts">
                    <span>
                      未解问题 <strong data-testid={`tree-unresolved-count-${tree.id}`}>{treeUnresolved}</strong>
                    </span>
                    <span>
                      到期复习 <strong data-testid={`tree-due-count-${tree.id}`}>{treeDue}</strong>
                    </span>
                  </p>
                  <div className="dsh-learning-nav-tree-topic">
                    <span className="dsh-learning-field-label" aria-hidden="true">
                      归类
                    </span>
                    <select
                      className="dsh-learning-select dsh-learning-select-small"
                      aria-label={`主题归类：${rootQuestion}`}
                      value={tree.topicId ?? ''}
                      disabled={writesBlocked}
                      data-testid={`tree-topic-select-${tree.id}`}
                      onChange={(event) => {
                        const value = event.target.value;
                        void actions.assignTreeTopic(tree.id, value === '' ? null : value);
                      }}
                    >
                      <option value="">未归类</option>
                      {data.topics.map((topic) => (
                        <option key={topic.id} value={topic.id}>
                          {topic.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="dsh-learning-nav-section" aria-labelledby={topicHeadingId}>
        <h2 id={topicHeadingId} className="dsh-learning-nav-heading">
          主题
        </h2>
        <TopicManager state={state} actions={actions} writesBlocked={writesBlocked} />
      </section>

      <section className="dsh-learning-nav-section" aria-labelledby={dataHeadingId}>
        <h2 id={dataHeadingId} className="dsh-learning-nav-heading">
          盲测与数据
        </h2>
        <div className="dsh-learning-nav-actions">
          {state.view === 'blind-select' ? null : (
            <button
              type="button"
              className="dsh-learning-button"
              onClick={() => actions.openBlindSelect()}
              data-testid="nav-blind-start"
            >
              开始盲测
            </button>
          )}
          <button
            type="button"
            className="dsh-learning-button"
            aria-current={state.view === 'blind-result' ? 'page' : undefined}
            onClick={() => actions.openBlindResult()}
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
          <p className="dsh-learning-hint">
            选择 ZIP 后先显示确认弹窗；取消或按 Escape 不会发送导入请求。
          </p>
        </div>
      </section>
    </nav>
  );
}

export default Navigation;
