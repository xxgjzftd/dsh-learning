import type { ReactElement } from 'react';
import {
  selectCurrentNode,
  selectCurrentPath,
  selectCurrentTree,
  selectIsViewingHistoricalAnswer,
  selectRetellMode,
  selectRootQuestion,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import { AnswerSection } from './answer-section';
import {
  getNodeTopicName,
  getParentNode,
  getVersionNumber,
  nodeHasReviewQuestions,
} from './derive';
import { ReviewDraftEditor, SummaryDraftEditor } from './draft-editors';
import { FullTree } from './node-tree';
import {
  ANSWER_KIND_LABELS,
  formatDateTime,
  ORIGIN_LABELS,
  UNDERSTANDING_HINTS,
  UNDERSTANDING_LABELS,
  UNDERSTANDING_ORDER,
} from './labels';
import { RetellHiddenView, RetellRecordSection, RetellResultPanel } from './retell-session';

/**
 * 节点工作区。
 *
 * 默认显示根问题、根到当前节点的路径、当前问题、活动回答、完整追问树与节点操作。
 * 复述保存成功前切换到只显示问题与输入的专注分支。保存成功后恢复节点内容并显示评判。
 * 历史回答只读展示，不提供追问、图示、复述、摘要或复习问题的生成入口。
 */
export function NodeWorkspace({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const data = state.snapshot?.data;
  const node = selectCurrentNode(state);
  const tree = selectCurrentTree(state);
  const path = selectCurrentPath(state);
  const rootQuestion = selectRootQuestion(state);
  const retellMode = selectRetellMode(state);
  const isHistorical = selectIsViewingHistoricalAnswer(state);

  if (data === undefined || node === null) {
    return (
      <section className="dsh-learning-view dsh-learning-node-view" data-testid="node-view-empty">
        <h2 className="dsh-learning-view-title">当前没有打开的节点</h2>
        <p className="dsh-learning-empty">
          请从追问树列表选择一棵树，或返回学习总览查看现有内容。
        </p>
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-primary"
          onClick={() => actions.showOverview()}
        >
          返回学习总览
        </button>
      </section>
    );
  }

  if (retellMode.active && retellMode.hidden && retellMode.session !== null) {
    return (
      <RetellHiddenView
        state={state}
        actions={actions}
        node={node}
        rootQuestion={rootQuestion}
        session={retellMode.session}
      />
    );
  }

  const parent = getParentNode(data, node);
  const anchor = node.anchor;
  const anchorVersionNumber =
    parent !== null && anchor !== null
      ? getVersionNumber(parent, anchor.answerVersionId)
      : 0;
  const anchorVersion = parent?.answers.find((answer) => answer.id === anchor?.answerVersionId);
  const anchorIsActive =
    parent !== null && anchor !== null && parent.activeAnswerVersionId === anchor.answerVersionId;
  const hasReviewQuestions = nodeHasReviewQuestions(data, node.id);
  const topicName = getNodeTopicName(data, node);

  const generationRunning = state.generation?.phase === 'running';
  const importing = state.importing || state.importConfirm !== null;
  const writeBusy = state.write !== null || state.queuedWriteCount > 0;
  const understandingDisabled = isHistorical || generationRunning || writeBusy || importing;

  let understandingNote: string | null = null;
  if (isHistorical) {
    understandingNote = '正在只读查看历史回答，返回活动回答后可切换理解状态。';
  } else if (generationRunning) {
    understandingNote = '有生成任务正在进行，完成或取消后可切换理解状态。';
  } else if (state.write?.status === 'unknown' || state.write?.status === 'failed') {
    understandingNote = '有尚未处理的保存，请先在上方重试、查询确认或关闭后再切换理解状态。';
  } else if (writeBusy || importing) {
    understandingNote = '当前有保存或导入操作进行中，完成后可切换理解状态。';
  }

  const supplements = node.supplements;

  return (
    <section
      className="dsh-learning-view dsh-learning-node-view"
      data-testid="node-view"
      data-node-id={node.id}
      data-tree-id={tree?.id ?? ''}
    >
      <div className="dsh-learning-node-main">
        <div className="dsh-learning-node-head">
          <div className="dsh-learning-context-block" data-testid="node-root-question-block">
            <span className="dsh-learning-field-label">根问题</span>
            <p className="dsh-learning-root-question" data-testid="node-root-question">
              {rootQuestion ?? '根问题缺失'}
            </p>
          </div>

          <nav
            className="dsh-learning-node-path"
            aria-label={`当前路径：${path.map((item) => item.question).join(' → ')}`}
            data-testid="node-path"
            data-path={path.map((item) => item.question).join(' → ')}
          >
            <span className="dsh-learning-field-label">当前路径</span>
            <ol className="dsh-learning-path-list">
              {path.map((item, index) => {
                const current = item.id === node.id;
                return (
                  <li
                    key={item.id}
                    className={`dsh-learning-path-item${current ? ' dsh-learning-path-item-current' : ''}`}
                    data-current-path="true"
                    data-current={current ? 'true' : undefined}
                    aria-current={current ? 'page' : undefined}
                  >
                    {index > 0 ? (
                      <span className="dsh-learning-path-sep" aria-hidden="true">
                        →
                      </span>
                    ) : null}
                    <span className="dsh-learning-path-question">{item.question}</span>
                    {current ? (
                      <span className="dsh-learning-badge dsh-learning-badge-current">当前</span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="dsh-learning-current-question">
            <span className="dsh-learning-field-label">当前问题</span>
            <h2
              id="dsh-learning-current-question-heading"
              className="dsh-learning-node-question"
              data-testid="node-current-question"
            >
              {node.question}
            </h2>
            <div className="dsh-learning-node-badges">
              <span
                className="dsh-learning-badge"
                data-testid="node-understanding-badge"
              >
                {UNDERSTANDING_LABELS[node.understanding]}
              </span>
              {hasReviewQuestions ? (
                <span
                  className="dsh-learning-badge dsh-learning-badge-accent"
                  data-testid="added-to-review"
                >
                  已加入复习
                </span>
              ) : null}
              {topicName === null ? null : (
                <span className="dsh-learning-badge dsh-learning-badge-muted">
                  主题：{topicName}
                </span>
              )}
              {retellMode.active ? (
                <span className="dsh-learning-badge dsh-learning-badge-accent">复述讲解中</span>
              ) : null}
            </div>
          </div>

          {parent !== null && anchor !== null ? (
            <section
              className="dsh-learning-node-source"
              aria-labelledby="dsh-learning-node-source-heading"
              data-testid="node-source"
            >
              <h3
                id="dsh-learning-node-source-heading"
                className="dsh-learning-subsection-title"
              >
                来源
              </h3>
              <div className="dsh-learning-anchor-block">
                <span className="dsh-learning-field-label">锚点</span>
                <blockquote className="dsh-learning-anchor-quote" data-testid="node-anchor-quote">
                  {anchor.quote}
                </blockquote>
                <p className="dsh-learning-meta">
                  锚点来源：{ORIGIN_LABELS[anchor.origin]}
                  {anchorVersionNumber > 0
                    ? ` · 锚定回答版本：第 ${anchorVersionNumber} 版${
                        anchorVersion === undefined
                          ? ''
                          : `（${ANSWER_KIND_LABELS[anchorVersion.kind]}）`
                      }${anchorIsActive ? ' · 活动回答' : ' · 历史回答版本'}`
                    : ''}
                </p>
                {anchor.contextBefore === undefined && anchor.contextAfter === undefined ? null : (
                  <p className="dsh-learning-anchor-context">
                    {anchor.contextBefore === undefined ? '…' : `…${anchor.contextBefore}`}
                    <mark>{anchor.quote}</mark>
                    {anchor.contextAfter === undefined ? '…' : `${anchor.contextAfter}…`}
                  </p>
                )}
              </div>
              <p className="dsh-learning-source-parent">
                来源父节点：
                <span data-testid="node-source-parent-question">{parent.question}</span>
              </p>
              <div className="dsh-learning-node-source-actions">
                <button
                  type="button"
                  className="dsh-learning-button dsh-learning-button-small"
                  onClick={() => actions.openNode(parent.id)}
                  data-testid="node-open-parent"
                >
                  打开来源父节点
                </button>
              </div>
            </section>
          ) : null}

          <div className="dsh-learning-node-actions">
            <div
              className="dsh-learning-understanding"
              role="group"
              aria-label="理解状态"
              data-testid="node-understanding"
              data-understanding={node.understanding}
            >
              <span className="dsh-learning-field-label">理解状态</span>
              <span className="dsh-learning-understanding-current" aria-live="polite">
                当前：{UNDERSTANDING_LABELS[node.understanding]}
              </span>
              <div className="dsh-learning-understanding-options">
                {UNDERSTANDING_ORDER.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="dsh-learning-button dsh-learning-understanding-option"
                    aria-pressed={node.understanding === value}
                    disabled={understandingDisabled}
                    title={UNDERSTANDING_HINTS[value]}
                    onClick={() => {
                      if (understandingDisabled || node.understanding === value) {
                        return;
                      }
                      void actions.setUnderstanding(node.id, value);
                    }}
                    data-testid={`understanding-option-${value}`}
                  >
                    {UNDERSTANDING_LABELS[value]}
                  </button>
                ))}
              </div>
              {understandingNote === null ? null : (
                <p className="dsh-learning-hint" data-testid="understanding-note">
                  {understandingNote}
                </p>
              )}
            </div>
            <div className="dsh-learning-node-actions-nav">
              <button
                type="button"
                className="dsh-learning-button"
                disabled={node.parentId === null}
                title={
                  node.parentId === null
                    ? '当前已经是根节点。'
                    : '返回当前追问树的根节点，保留所有理解状态。'
                }
                onClick={() => actions.returnToRoot()}
                data-testid="return-to-root"
              >
                返回主线
              </button>
            </div>
          </div>
        </div>

        {retellMode.active && retellMode.session !== null ? (
          <RetellResultPanel
            state={state}
            actions={actions}
            node={node}
            session={retellMode.session}
          />
        ) : null}

        {state.summaryDraft !== null && state.summaryDraft.nodeId === node.id ? (
          <SummaryDraftEditor key={`summary:${node.id}`} state={state} actions={actions} node={node} />
        ) : null}

        {state.reviewDraft !== null && state.reviewDraft.nodeId === node.id ? (
          <ReviewDraftEditor key={`review:${node.id}`} state={state} actions={actions} node={node} />
        ) : null}

        <AnswerSection state={state} actions={actions} node={node} />

        {retellMode.active ? null : <RetellRecordSection node={node} />}

        {supplements.length > 0 ? (
          <section
            className="dsh-learning-card dsh-learning-supplements"
            aria-labelledby="dsh-learning-supplements-heading"
            data-testid="supplements"
          >
            <h3
              id="dsh-learning-supplements-heading"
              className="dsh-learning-section-title"
            >
              补充摘要
            </h3>
            <p className="dsh-learning-hint">
              来自子节点的摘要回写。父节点原回答不被改写，摘要保留其绑定的回答版本。
            </p>
            <ul className="dsh-learning-supplement-list">
              {supplements.map((supplement) => {
                const source = data.nodes.find(
                  (item) => item.id === supplement.sourceNodeId,
                );
                const sourceVersionNumber =
                  source === undefined
                    ? 0
                    : getVersionNumber(source, supplement.sourceAnswerVersionId);
                return (
                  <li
                    key={supplement.id}
                    className="dsh-learning-supplement"
                    data-testid={`supplement-${supplement.id}`}
                    data-source-node-id={supplement.sourceNodeId}
                    data-source-answer-version-id={supplement.sourceAnswerVersionId}
                  >
                    <p
                      className="dsh-learning-pre-wrap dsh-learning-supplement-text"
                      data-testid={`supplement-text-${supplement.id}`}
                    >
                      {supplement.text}
                    </p>
                    <p className="dsh-learning-meta">
                      来源节点：
                      {source === undefined ? '（来源节点不存在）' : source.question}
                      {sourceVersionNumber > 0
                        ? ` · 绑定回答版本：第 ${sourceVersionNumber} 版`
                        : ''}
                      {supplement.createdAt.length > 0
                        ? ` · ${formatDateTime(supplement.createdAt)}`
                        : ''}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>

      <aside className="dsh-learning-node-side" aria-label="追问树导航">
        <FullTree state={state} actions={actions} />
      </aside>
    </section>
  );
}

export default NodeWorkspace;
