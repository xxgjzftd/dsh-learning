import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { LearningNode } from '../../shared/pure';
import {
  selectIsViewingHistoricalAnswer,
  selectOpenFollowUpDraft,
  selectRetellMode,
  selectViewedAnswerVersion,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import { DiagramFrame } from '../diagram';
import { Markdown } from '../markdown';
import { ReviewDraftEditor, SummaryDraftEditor } from './draft-editors';
import { FollowUpEditor } from './follow-up-editor';
import { getVersionNumber } from './derive';
import { InfoTip } from './info-tip';
import { ANSWER_KIND_LABELS, formatDateTime } from './labels';

/**
 * 节点回答区。
 *
 * 默认展示活动回答，历史版本可展开为只读内容。选择回答文本或点击可追问概念只建立
 * 锚点并打开追问编辑器。建议追问只在编辑器内、已有锚点时出现。图示使用 `DiagramFrame`
 * 渲染，折叠只是视图状态。复述讲解保存成功前，本组件不会挂载。
 */

interface SelectionContext {
  contextBefore?: string;
  contextAfter?: string;
}

/** 读取当前窗口选择中位于回答容器内的非空原文。 */
function readAnswerSelection(container: HTMLElement | null): string | null {
  if (container === null || typeof window === 'undefined') {
    return null;
  }
  if (typeof window.getSelection !== 'function') {
    return null;
  }
  let selection: Selection | null = null;
  try {
    selection = window.getSelection();
  } catch {
    return null;
  }
  if (selection === null || selection.rangeCount === 0) {
    return null;
  }
  let quote = '';
  try {
    quote = selection.toString();
  } catch {
    return null;
  }
  if (quote.trim().length === 0) {
    return null;
  }
  const anchor = selection.anchorNode;
  const focus = selection.focusNode;
  const inside = (node: Node | null): boolean =>
    node !== null && (node === container || container.contains(node));
  if (anchor === null || focus === null || !inside(anchor) || !inside(focus)) {
    return null;
  }
  return quote;
}

/** 按回答可见文本尽量取选中文本前后的上下文。 */
function readSelectionContext(
  container: HTMLElement | null,
  quote: string,
): SelectionContext {
  const text = container?.textContent ?? '';
  if (text.length === 0 || quote.length === 0) {
    return {};
  }
  const index = text.indexOf(quote);
  if (index < 0) {
    return {};
  }
  const before = text.slice(Math.max(0, index - 40), index).trim();
  const after = text.slice(index + quote.length, index + quote.length + 40).trim();
  return {
    ...(before.length > 0 ? { contextBefore: before } : {}),
    ...(after.length > 0 ? { contextAfter: after } : {}),
  };
}

/** 节点回答区。 */
export function AnswerSection({
  state,
  actions,
  node,
}: {
  state: LearningClientState;
  actions: LearningActions;
  node: LearningNode;
}): ReactElement {
  const viewedAnswer = selectViewedAnswerVersion(state);
  const isHistorical = selectIsViewingHistoricalAnswer(state);
  const retellMode = selectRetellMode(state);
  const markdownRef = useRef<HTMLDivElement | null>(null);
  const [selectionHint, setSelectionHint] = useState<string | null>(null);
  const [collapsedDiagramIds, setCollapsedDiagramIds] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );
  const viewedAnswerId = viewedAnswer?.id ?? null;

  useEffect(() => {
    setSelectionHint(null);
  }, [node.id, viewedAnswerId]);

  if (viewedAnswer === null) {
    return (
      <section className="dsh-learning-answer-section" data-testid="answer-section">
        <p className="dsh-learning-empty">当前节点没有可显示的回答版本。</p>
      </section>
    );
  }

  const viewingActive = viewedAnswer.id === node.activeAnswerVersionId;
  const versionNumber = getVersionNumber(node, viewedAnswer.id);
  const olderAnswers = node.answers.filter(
    (answer) => answer.id !== node.activeAnswerVersionId,
  );

  const generation = state.generation;
  const generationRunning = generation?.phase === 'running';
  const unresolvedWrite = state.write !== null && state.write.status !== 'saving';
  const importing = state.importing || state.importConfirm !== null;
  const canStartGeneration =
    !generationRunning && !importing && !unresolvedWrite;

  const followUpWrite =
    state.write !== null &&
    state.write.mutation.type === 'create-follow-up' &&
    state.write.mutation.parentNodeId === node.id;
  const followUpRunning =
    generationRunning === true &&
    generation?.task === 'answer-followup' &&
    generation.nodeId === node.id;
  const followUpBlocked = generationRunning || importing || followUpWrite || followUpRunning;

  const summaryDraftOpen = state.summaryDraft?.nodeId === node.id;
  const reviewDraftOpen = state.reviewDraft?.nodeId === node.id;
  const retellWriteActive =
    state.write !== null &&
    state.write.mutation.type === 'save-retell' &&
    state.write.mutation.nodeId === node.id;

  const openDraft = selectOpenFollowUpDraft(state);
  const closedDraft =
    state.followUpEditorNodeId === node.id ? undefined : state.followUpDrafts[node.id];

  const beginSelectionFollowUp = (): void => {
    if (followUpBlocked) {
      return;
    }
    const quote = readAnswerSelection(markdownRef.current);
    if (quote === null) {
      setSelectionHint('请先在回答中选中非空文本，或点击下方的可追问概念。');
      return;
    }
    setSelectionHint(null);
    const context = readSelectionContext(markdownRef.current, quote);
    actions.beginFollowUp({
      nodeId: node.id,
      answerVersionId: viewedAnswer.id,
      origin: 'selection',
      quote,
      ...context,
    });
  };

  const beginConceptFollowUp = (concept: string): void => {
    if (followUpBlocked) {
      return;
    }
    setSelectionHint(null);
    actions.beginFollowUp({
      nodeId: node.id,
      answerVersionId: viewedAnswer.id,
      origin: 'concept',
      quote: concept,
    });
  };

  const requestDiagram = (): void => {
    if (!canStartGeneration) {
      return;
    }
    const quote = readAnswerSelection(markdownRef.current);
    setSelectionHint(null);
    if (quote === null) {
      void actions.requestDiagram({
        nodeId: node.id,
        answerVersionId: viewedAnswer.id,
        focus: null,
      });
      return;
    }
    const context = readSelectionContext(markdownRef.current, quote);
    void actions.requestDiagram({
      nodeId: node.id,
      answerVersionId: viewedAnswer.id,
      focus: { quote, ...context },
    });
  };

  const toggleDiagram = (diagramId: string): void => {
    setCollapsedDiagramIds((current) => {
      const next = new Set(current);
      if (next.has(diagramId)) {
        next.delete(diagramId);
      } else {
        next.add(diagramId);
      }
      return next;
    });
  };

  const summaryAvailability = (() => {
    if (node.parentId === null) {
      return { render: false, disabled: true, title: '根节点不能生成摘要。' };
    }
    if (node.understanding !== 'understood') {
      return {
        render: true,
        disabled: true,
        title: '将节点标记为「已理解」后才能生成摘要。',
      };
    }
    if (summaryDraftOpen) {
      return {
        render: true,
        disabled: true,
        title: '请先完成或取消当前摘要草稿。',
      };
    }
    return {
      render: true,
      disabled: !canStartGeneration,
      title: canStartGeneration ? '根据父节点问题、锚点与活动回答生成摘要草稿。' : '当前暂不能发起生成。',
    };
  })();

  const reviewTitle = reviewDraftOpen
    ? '请先完成或取消当前复习问题草稿。'
    : canStartGeneration
      ? '根据活动回答生成可编辑的复习问题草稿。'
      : '当前暂不能发起生成。';

  const showToolbar = !isHistorical && viewingActive;
  const notice = state.diagramNotice;

  return (
    <section
      className="dsh-learning-answer-section"
      aria-label="回答"
      data-testid="answer-section"
      data-answer-active={viewingActive ? 'true' : 'false'}
      data-viewed-answer-version-id={viewedAnswer.id}
    >
      <div className="dsh-learning-answer-head">
        <h3 className="dsh-learning-section-title">
          {isHistorical ? '历史回答（只读）' : '活动回答'}
        </h3>
        {isHistorical ? (
          <InfoTip
            label="历史回答说明"
            title="历史回答说明"
            triggerTestId="answer-historical-info"
            panelTestId="answer-historical-hint"
          >
            <p className="dsh-learning-info-text">
              历史回答只读；新追问、图示、复述、摘要与复习问题只作用于活动回答。
            </p>
          </InfoTip>
        ) : null}
        <p className="dsh-learning-meta" data-testid="answer-version-meta">
          回答版本 {versionNumber} / {node.answers.length} ·{' '}
          {ANSWER_KIND_LABELS[viewedAnswer.kind]}
          {viewingActive ? ' · 活动回答' : ' · 只读历史版本'}
        </p>
        {isHistorical ? (
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-small"
            onClick={() => actions.selectAnswerVersion(null)}
            data-testid="answer-return-active"
          >
            返回活动回答
          </button>
        ) : null}
      </div>

      <div
        ref={markdownRef}
        className="dsh-learning-answer-markdown"
        data-testid="answer-markdown"
      >
        <Markdown markdown={viewedAnswer.markdown} />
      </div>

      {showToolbar ? (
        <div className="dsh-learning-answer-tools" data-testid="answer-toolbar">
          <div className="dsh-learning-toolbar-row">
            <button
              type="button"
              className="dsh-learning-button"
              disabled={followUpBlocked}
              title="先在回答中选中文本，再点击追问；也可以直接点击可追问概念。"
              onMouseDown={(event) => event.preventDefault()}
              onClick={beginSelectionFollowUp}
              data-testid="followup-button"
            >
              追问
            </button>
            <button
              type="button"
              className="dsh-learning-button"
              disabled={!canStartGeneration}
              title="选中句子时针对选中句生成图示；未选中时针对整段回答生成。"
              onMouseDown={(event) => event.preventDefault()}
              onClick={requestDiagram}
              data-testid="diagram-button"
            >
              图示解释
            </button>
            {retellMode.active ? null : (
              <button
                type="button"
                className="dsh-learning-button"
                disabled={!canStartGeneration || retellWriteActive}
                title="隐藏回答与来源，用自己的话讲解当前问题。"
                onClick={() => actions.startRetell(node.id)}
                data-testid="retell-button"
              >
                复述讲解
              </button>
            )}
            <button
              type="button"
              className="dsh-learning-button"
              disabled={!canStartGeneration}
              onClick={() => void actions.requestReexplain(node.id)}
              data-testid="reexplain-button"
            >
              重新解释
            </button>
            {summaryAvailability.render ? (
              <button
                type="button"
                className="dsh-learning-button"
                disabled={summaryAvailability.disabled}
                title={summaryAvailability.title}
                onClick={() => void actions.requestSummary(node.id)}
                data-testid="summary-button"
              >
                生成摘要
              </button>
            ) : null}
            <button
              type="button"
              className="dsh-learning-button"
              disabled={!canStartGeneration || reviewDraftOpen}
              title={reviewTitle}
              onClick={() => void actions.requestReviewDraft(node.id)}
              data-testid="review-question-button"
            >
              转为复习问题
            </button>
            <InfoTip
              label="回答操作说明"
              title="回答操作说明"
              align="end"
              className="dsh-learning-toolbar-infotip"
              triggerTestId="answer-help-button"
              panelTestId="answer-help-panel"
            >
              <p className="dsh-learning-info-text">
                选中回答文字后点击「追问」或「图示解释」；未选中时「图示解释」按整段回答生成。
              </p>
              <p className="dsh-learning-info-text">
                点击可追问概念打开追问编辑器；建议追问只填入问题，不自动提交。
              </p>
            </InfoTip>
          </div>
          {selectionHint === null ? null : (
            <p
              className="dsh-learning-error-text"
              role="alert"
              data-testid="selection-hint"
            >
              {selectionHint}
            </p>
          )}
        </div>
      ) : null}

      {showToolbar && viewedAnswer.concepts.length > 0 ? (
        <div className="dsh-learning-concepts" data-testid="concepts">
          <span className="dsh-learning-field-label">可追问概念</span>
          <ul className="dsh-learning-concept-list">
            {viewedAnswer.concepts.map((concept, index) => (
              <li key={`${concept}:${index}`}>
                <button
                  type="button"
                  className="dsh-learning-concept"
                  disabled={followUpBlocked}
                  title="点击后以该概念为锚点打开追问编辑器。"
                  onClick={() => beginConceptFollowUp(concept)}
                  data-testid={`concept-${index + 1}`}
                >
                  {concept}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {showToolbar && closedDraft !== undefined ? (
        <div className="dsh-learning-followup-pending" data-testid="followup-pending">
          <p>有一份未提交的追问草稿，锚点为「{closedDraft.anchor.quote}」。</p>
          <div className="dsh-learning-inline-row">
            <button
              type="button"
              className="dsh-learning-button"
              onClick={() => actions.openFollowUpEditor()}
              data-testid="followup-reopen"
            >
              继续追问
            </button>
            <button
              type="button"
              className="dsh-learning-button dsh-learning-button-quiet"
              disabled={followUpBlocked}
              onClick={() => actions.discardFollowUpDraft(node.id)}
              data-testid="followup-pending-discard"
            >
              放弃追问草稿
            </button>
          </div>
        </div>
      ) : null}

      {showToolbar && openDraft !== null ? (
        <FollowUpEditor key={node.id} state={state} actions={actions} node={node} draft={openDraft} />
      ) : null}

      {state.summaryDraft !== null && state.summaryDraft.nodeId === node.id ? (
        <SummaryDraftEditor key={`summary:${node.id}`} state={state} actions={actions} node={node} />
      ) : null}

      {state.reviewDraft !== null && state.reviewDraft.nodeId === node.id ? (
        <ReviewDraftEditor key={`review:${node.id}`} state={state} actions={actions} node={node} />
      ) : null}

      {viewedAnswer.diagrams.length > 0 ? (
        <section
          className="dsh-learning-answer-diagrams"
          aria-label="回答图示"
          data-testid="answer-diagrams"
        >
          <h4 className="dsh-learning-subsection-title">图示</h4>
          {viewedAnswer.diagrams.map((diagram) => (
            <div
              key={diagram.id}
              className="dsh-learning-answer-diagram"
              data-testid={`answer-diagram-${diagram.id}`}
            >
              <DiagramFrame
                diagram={diagram}
                nodeQuestion={node.question}
                expanded={!collapsedDiagramIds.has(diagram.id)}
                onToggle={() => toggleDiagram(diagram.id)}
              />
            </div>
          ))}
        </section>
      ) : null}

      {notice !== null && notice.nodeId === node.id ? (
        <div className="dsh-learning-diagram-notice" role="status" data-testid="diagram-notice">
          <p>
            <strong>未生成图示：</strong>
            {notice.reason}
          </p>
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-small"
            onClick={() => actions.dismissDiagramNotice()}
            data-testid="diagram-notice-dismiss"
          >
            关闭图示说明
          </button>
        </div>
      ) : null}

      {olderAnswers.length > 0 ? (
        <details className="dsh-learning-history" data-testid="history-answers">
          <summary
            className="dsh-learning-history-summary"
            data-testid="history-answers-summary"
          >
            历史回答（{olderAnswers.length}）
          </summary>
          <ol className="dsh-learning-history-list">
            {olderAnswers.map((answer) => {
              const index = getVersionNumber(node, answer.id);
              const viewingThis = viewedAnswer.id === answer.id;
              return (
                <li
                  key={answer.id}
                  className="dsh-learning-history-item"
                  data-testid={`history-version-${answer.id}`}
                >
                  <div className="dsh-learning-history-meta">
                    <span>
                      回答版本 {index} · {ANSWER_KIND_LABELS[answer.kind]}
                    </span>
                    <time dateTime={answer.createdAt}>{formatDateTime(answer.createdAt)}</time>
                  </div>
                  {viewingThis ? (
                    <p className="dsh-learning-hint" data-testid={`history-viewing-${answer.id}`}>
                      当前主回答区正在只读查看此版本。
                    </p>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="dsh-learning-button dsh-learning-button-small"
                        onClick={() => actions.selectAnswerVersion(answer.id)}
                        data-testid={`history-open-${answer.id}`}
                      >
                        只读查看此版本
                      </button>
                      <div className="dsh-learning-history-markdown">
                        <Markdown markdown={answer.markdown} />
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        </details>
      ) : null}

    </section>
  );
}

export default AnswerSection;
