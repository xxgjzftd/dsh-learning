import { useEffect, useId, useRef, type FormEvent, type ReactElement } from 'react';
import type { LearningNode } from '../../shared/pure';
import type { LearningActions, LearningClientState } from '../contracts';
import { InfoTip } from './info-tip';

/**
 * 摘要草稿与复习问题草稿编辑器。
 *
 * 字段值来自控制器保存的草稿。空值校验与错误信息由控制器写回 `error`。保存未完成、
 * 结果未知或有生成任务进行时，草稿保持只读并禁用确认与取消，避免重复写入。
 */

interface DraftLock {
  locked: boolean;
  note: string | null;
}

function draftLock(
  state: LearningClientState,
  kind: 'summary' | 'review',
  nodeId: string,
): DraftLock {
  const write = state.write;
  const writeForDraft =
    write !== null &&
    ((kind === 'summary' &&
      write.mutation.type === 'append-summary' &&
      write.mutation.nodeId === nodeId) ||
      (kind === 'review' &&
        write.mutation.type === 'create-review-question' &&
        write.mutation.nodeId === nodeId));
  if (writeForDraft && write !== null) {
    return {
      locked: true,
      note:
        write.status === 'unknown'
          ? '保存结果未知，请先在上方「查询确认」；草稿暂时只读。'
          : write.status === 'failed'
            ? '保存未完成，请先在上方重试或关闭保存提示；草稿暂时只读。'
            : '正在保存，草稿暂时只读。',
    };
  }
  if (state.generation?.phase === 'running') {
    return { locked: true, note: '有生成任务正在进行，完成或取消前草稿暂时只读。' };
  }
  if (state.importing || state.importConfirm !== null) {
    return { locked: true, note: '导入进行中，完成或取消前草稿暂时只读。' };
  }
  if (state.write !== null || state.queuedWriteCount > 0) {
    return { locked: true, note: '有保存操作正在进行，完成前草稿暂时只读。' };
  }
  return { locked: false, note: null };
}

function useEditorReveal() {
  const ref = useRef<HTMLFormElement | null>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return ref;
}

/** 摘要草稿编辑器。确认后向父节点追加补充摘要。 */
export function SummaryDraftEditor({
  state,
  actions,
  node,
}: {
  state: LearningClientState;
  actions: LearningActions;
  node: LearningNode;
}): ReactElement | null {
  const inputId = useId();
  const errorId = useId();
  const formRef = useEditorReveal();
  const draft = state.summaryDraft;
  const parentNode =
    node.parentId === null || state.snapshot === null
      ? undefined
      : state.snapshot.data.nodes.find((item) => item.id === node.parentId);
  if (draft === null || draft.nodeId !== node.id) {
    return null;
  }
  const { locked, note } = draftLock(state, 'summary', node.id);
  const error = draft.error;

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (locked) {
      return;
    }
    void actions.confirmSummaryDraft();
  };

  return (
    <form
      ref={formRef}
      className="dsh-learning-draft dsh-learning-summary-draft"
      aria-label="摘要草稿"
      data-testid="summary-draft"
      onSubmit={submit}
    >
      <div className="dsh-learning-editor-head">
        <h3 className="dsh-learning-section-title">摘要草稿</h3>
        <span className="dsh-learning-badge dsh-learning-badge-accent">待确认</span>
        <InfoTip
          label="摘要草稿说明"
          title="摘要草稿说明"
          triggerTestId="summary-help-button"
          panelTestId="summary-help-panel"
        >
          <p className="dsh-learning-info-text">
            {parentNode === undefined
              ? '确认后追加到父节点的补充摘要，不改写父节点原回答。'
              : `确认后追加到父节点「${parentNode.question}」的补充摘要，不改写父节点原回答。`}
          </p>
        </InfoTip>
      </div>
      <p className="dsh-learning-meta" data-testid="summary-target">
        {parentNode === undefined
          ? '将追加到父节点的补充摘要'
          : `将追加到父节点「${parentNode.question}」的补充摘要`}
      </p>
      <label className="dsh-learning-field-label" htmlFor={inputId}>
        摘要内容
      </label>
      <textarea
        id={inputId}
        className="dsh-learning-textarea"
        rows={4}
        autoFocus
        value={draft.text}
        disabled={locked}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId}
        data-testid="summary-input"
        onChange={(event) => actions.setSummaryDraftText(event.target.value)}
      />
      {error === null ? null : (
        <p
          id={errorId}
          className="dsh-learning-error-text"
          role="alert"
          data-testid="summary-error"
        >
          {error}
        </p>
      )}
      {note === null ? null : (
        <p className="dsh-learning-hint" role="status" data-testid="summary-lock-note">
          {note}
        </p>
      )}
      <div className="dsh-learning-editor-actions">
        <button
          type="submit"
          className="dsh-learning-button dsh-learning-button-primary"
          disabled={locked}
          data-testid="summary-save"
        >
          保存摘要
        </button>
        <button
          type="button"
          className="dsh-learning-button"
          disabled={locked}
          onClick={() => actions.cancelSummaryDraft()}
          data-testid="summary-cancel"
        >
          取消摘要
        </button>
      </div>
    </form>
  );
}

/** 复习问题草稿编辑器。确认后加入全部复习问题并冻结来源回答版本与图示集合。 */
export function ReviewDraftEditor({
  state,
  actions,
  node,
}: {
  state: LearningClientState;
  actions: LearningActions;
  node: LearningNode;
}): ReactElement | null {
  const questionId = useId();
  const referenceId = useId();
  const explanationId = useId();
  const errorId = useId();
  const formRef = useEditorReveal();
  const draft = state.reviewDraft;
  if (draft === null || draft.nodeId !== node.id) {
    return null;
  }
  const { locked, note } = draftLock(state, 'review', node.id);
  const error = draft.error;

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (locked) {
      return;
    }
    void actions.confirmReviewDraft();
  };

  return (
    <form
      ref={formRef}
      className="dsh-learning-draft dsh-learning-review-draft"
      aria-label="复习问题草稿"
      data-testid="review-draft"
      onSubmit={submit}
    >
      <div className="dsh-learning-editor-head">
        <h3 className="dsh-learning-section-title">复习问题草稿</h3>
        <span className="dsh-learning-badge dsh-learning-badge-accent">待确认</span>
        <InfoTip
          label="复习问题草稿说明"
          title="复习问题草稿说明"
          triggerTestId="review-draft-help-button"
          panelTestId="review-draft-help-panel"
        >
          <p className="dsh-learning-info-text">
            确认后加入全部复习问题，初始间隔 1 天、次日到期；来源回答版本与已有图示随问题保存。取消不会保存复习问题。
          </p>
        </InfoTip>
      </div>
      <p className="dsh-learning-meta" data-testid="review-draft-target">
        保存后加入全部复习问题（初始 1 天，次日到期）
      </p>

      <label className="dsh-learning-field-label" htmlFor={questionId}>
        复习问题
      </label>
      <textarea
        id={questionId}
        className="dsh-learning-textarea"
        rows={2}
        autoFocus
        value={draft.question}
        disabled={locked}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId}
        data-testid="review-question-input"
        onChange={(event) => actions.setReviewDraftField('question', event.target.value)}
      />

      <label className="dsh-learning-field-label" htmlFor={referenceId}>
        参考答案
      </label>
      <textarea
        id={referenceId}
        className="dsh-learning-textarea"
        rows={4}
        value={draft.referenceAnswer}
        disabled={locked}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId}
        data-testid="review-reference-input"
        onChange={(event) =>
          actions.setReviewDraftField('referenceAnswer', event.target.value)
        }
      />

      <label className="dsh-learning-field-label" htmlFor={explanationId}>
        解释（可选）
      </label>
      <textarea
        id={explanationId}
        className="dsh-learning-textarea"
        rows={3}
        value={draft.explanation}
        disabled={locked}
        aria-describedby={error === null ? undefined : errorId}
        data-testid="review-explanation-input"
        onChange={(event) =>
          actions.setReviewDraftField('explanation', event.target.value)
        }
      />

      {error === null ? null : (
        <p
          id={errorId}
          className="dsh-learning-error-text"
          role="alert"
          data-testid="review-error"
        >
          {error}
        </p>
      )}
      {note === null ? null : (
        <p className="dsh-learning-hint" role="status" data-testid="review-lock-note">
          {note}
        </p>
      )}
      <div className="dsh-learning-editor-actions">
        <button
          type="submit"
          className="dsh-learning-button dsh-learning-button-primary"
          disabled={locked}
          data-testid="review-save"
        >
          保存复习问题
        </button>
        <button
          type="button"
          className="dsh-learning-button"
          disabled={locked}
          onClick={() => actions.cancelReviewDraft()}
          data-testid="review-cancel"
        >
          取消复习问题
        </button>
      </div>
    </form>
  );
}
