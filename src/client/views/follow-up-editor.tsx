import { useEffect, useId, useRef, type FormEvent, type ReactElement } from 'react';
import type { FollowUpDraft, LearningActions, LearningClientState } from '../contracts';
import type { LearningNode } from '../../shared/pure';
import { InfoTip } from './info-tip';
import { ORIGIN_LABELS } from './labels';

/**
 * 追问编辑器，支持直接追问与带锚点的追问。
 *
 * 锚点来自选中的回答文本或可追问概念；直接追问不引用具体文本。建议追问来自回答版本，
 * 点击只填入可编辑问题而不自动提交。空问题由控制器校验并写回 `draft.error`。保存未完成
 * 或结果未知时草稿保持只读，由页面顶部的写队列提示提供重试或查询确认。
 */
export function FollowUpEditor({
  state,
  actions,
  node,
  draft,
}: {
  state: LearningClientState;
  actions: LearningActions;
  node: LearningNode;
  draft: FollowUpDraft;
}): ReactElement {
  const inputId = useId();
  const errorId = useId();
  const suggestionHeadingId = useId();
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    formRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  const write = state.write;
  const writeForDraft =
    write !== null &&
    write.mutation.type === 'create-follow-up' &&
    write.mutation.parentNodeId === node.id
      ? write
      : null;
  const generation = state.generation;
  const followUpRunning =
    generation?.phase === 'running' &&
    generation.task === 'answer-followup' &&
    generation.nodeId === node.id;
  const anyGenerationRunning = generation?.phase === 'running';
  const importing = state.importing || state.importConfirm !== null;
  const hasUnresolvedWrite = write !== null && write.status !== 'saving';

  const draftLocked = writeForDraft !== null || followUpRunning || importing;
  const textareaDisabled = draftLocked;
  const submitBlocked =
    draftLocked || anyGenerationRunning || hasUnresolvedWrite;
  const suggestionsDisabled = draftLocked || anyGenerationRunning || hasUnresolvedWrite;
  const discardDisabled = writeForDraft !== null || followUpRunning;
  const closeDisabled = false;

  const anchorAnswer =
    node.answers.find((answer) => answer.id === draft.anchor.answerVersionId) ??
    node.answers.find((answer) => answer.id === node.activeAnswerVersionId);
  const suggestions = anchorAnswer?.suggestedQuestions ?? [];
  const anchorStale = draft.anchor.answerVersionId !== node.activeAnswerVersionId;
  const isDirect = draft.anchor.origin === 'direct';
  const anchorVersionLabel =
    anchorAnswer === undefined
      ? ''
      : ` · 回答版本：第 ${node.answers.findIndex((answer) => answer.id === anchorAnswer.id) + 1} 版`;
  const error = draft.error;

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (submitBlocked) {
      return;
    }
    void actions.submitFollowUp();
  };

  let lockNote: string | null = null;
  if (writeForDraft !== null) {
    lockNote =
      writeForDraft.status === 'unknown'
        ? '追问保存结果未知，请先在上方「查询确认」；草稿暂时只读。'
        : writeForDraft.status === 'failed'
          ? '追问保存未完成，请先在上方重试；草稿暂时只读。'
          : '正在保存追问，草稿暂时只读。';
  } else if (anyGenerationRunning) {
    lockNote = '有生成任务正在进行，完成或取消后才能提交追问。';
  } else if (hasUnresolvedWrite) {
    lockNote = '有尚未处理的保存，请先在上方重试、查询确认或关闭后再提交追问。';
  }

  return (
    <form
      ref={formRef}
      className="dsh-learning-followup-editor"
      aria-label="追问编辑器"
      data-testid="followup-editor"
      onSubmit={submit}
    >
      <div className="dsh-learning-editor-head">
        <h3 className="dsh-learning-section-title">追问</h3>
        <span className="dsh-learning-badge">{isDirect ? '直接追问' : '锚点追问'}</span>
        <InfoTip
          label="追问操作说明"
          triggerTestId="followup-help-button"
          panelTestId="followup-help-panel"
        >
          <p className="dsh-learning-info-text">
            点击建议追问只填入问题，不会自动提交；可以继续编辑。
          </p>
          <p className="dsh-learning-info-text">
            选中文本或点击概念会带引用锚点；直接点击「追问」则不带引用。
          </p>
        </InfoTip>
      </div>

      {isDirect ? (
        <div className="dsh-learning-anchor-block" data-testid="followup-direct-note">
          <span className="dsh-learning-field-label">直接追问</span>
          <p className="dsh-learning-meta">
            未引用回答中的具体文本{anchorVersionLabel}
          </p>
        </div>
      ) : (
        <div className="dsh-learning-anchor-block">
          <span className="dsh-learning-field-label">锚点</span>
          <blockquote className="dsh-learning-anchor-quote" data-testid="followup-anchor-quote">
            {draft.anchor.quote}
          </blockquote>
          <p className="dsh-learning-meta">
            锚点来源：{ORIGIN_LABELS[draft.anchor.origin]}
            {anchorVersionLabel}
          </p>
          {draft.anchor.contextBefore === undefined && draft.anchor.contextAfter === undefined ? null : (
            <p className="dsh-learning-anchor-context">
              {draft.anchor.contextBefore === undefined ? '…' : `…${draft.anchor.contextBefore}`}
              <mark>{draft.anchor.quote}</mark>
              {draft.anchor.contextAfter === undefined ? '…' : `${draft.anchor.contextAfter}…`}
            </p>
          )}
        </div>
      )}

      {anchorStale ? (
        <p className="dsh-learning-hint" role="status">
          {isDirect
            ? '回答版本已更新，请关闭后重新发起追问。'
            : '锚点来自旧回答版本。请关闭编辑器并重新选择活动回答中的文本或概念后再追问。'}
        </p>
      ) : null}

      <label className="dsh-learning-field-label" htmlFor={inputId}>
        追问问题
      </label>
      <textarea
        id={inputId}
        className="dsh-learning-textarea"
        rows={3}
        autoFocus
        placeholder="写下你想追问的问题…"
        value={draft.question}
        disabled={textareaDisabled}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId}
        data-testid="followup-input"
        onChange={(event) => actions.setFollowUpQuestion(event.target.value)}
      />

      {error === null ? null : (
        <p
          id={errorId}
          className="dsh-learning-error-text"
          role="alert"
          data-testid="followup-error"
        >
          {error}
        </p>
      )}

      {suggestions.length > 0 ? (
        <fieldset
          className="dsh-learning-suggestions"
          aria-labelledby={suggestionHeadingId}
          data-testid="suggested-questions"
        >
          <legend id={suggestionHeadingId}>建议追问</legend>
          <ul>
            {suggestions.map((suggestion, index) => (
              <li key={`${suggestion}:${index}`}>
                <button
                  type="button"
                  className="dsh-learning-suggestion"
                  disabled={suggestionsDisabled}
                  data-testid={`suggested-question-${index + 1}`}
                  onClick={() => actions.applySuggestedQuestion(suggestion)}
                >
                  {suggestion}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}

      {lockNote === null ? null : (
        <p className="dsh-learning-hint" role="status" data-testid="followup-lock-note">
          {lockNote}
        </p>
      )}

      <div className="dsh-learning-editor-actions">
        <button
          type="submit"
          className="dsh-learning-button dsh-learning-button-primary"
          disabled={submitBlocked}
          data-testid="followup-submit"
        >
          提交追问
        </button>
        <button
          type="button"
          className="dsh-learning-button"
          disabled={closeDisabled}
          onClick={() => actions.closeFollowUpEditor()}
          data-testid="followup-close"
        >
          关闭追问编辑器
        </button>
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-quiet"
          disabled={discardDisabled || importing}
          onClick={() => actions.discardFollowUpDraft(node.id)}
          data-testid="followup-discard"
        >
          放弃追问草稿
        </button>
      </div>
    </form>
  );
}
