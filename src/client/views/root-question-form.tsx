import {
  useId,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { LearningActions, LearningClientState } from '../contracts';
import { ArrowUpIcon } from './icons';

/**
 * 根问题提问表单。
 *
 * 只渲染在首页的居中 composer 中。Ctrl+Enter 或 Cmd+Enter 保留为快捷提交；info icon
 * 由 `leadingInfo` 传入并放在卡片底栏左侧，主按钮在空闲时显示发送图标，生成期间显示
 * spinner 与短文字。
 */
export function RootQuestionForm({
  state,
  actions,
  leadingInfo,
}: {
  state: LearningClientState;
  actions: LearningActions;
  /** 首页输入卡片底栏左侧的说明入口。 */
  leadingInfo?: ReactNode;
}): ReactElement {
  const inputId = useId();
  const errorId = useId();
  const generation = state.generation;
  const generationRunning = generation?.phase === 'running';
  const rootRunning = generationRunning === true && generation.task === 'answer-initial';
  const unresolvedWrite = state.write !== null && state.write.status !== 'saving';
  const canGenerate =
    !generationRunning &&
    !state.importing &&
    state.importConfirm === null &&
    !unresolvedWrite;
  const rootLocked = rootRunning || state.importing || state.importConfirm !== null;
  const rootError = state.rootQuestionError;

  const submitCurrentDraft = (): void => {
    if (!canGenerate) {
      return;
    }
    void actions.submitRootQuestion();
  };

  const submitRoot = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    submitCurrentDraft();
  };

  const handleRootKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (canGenerate && !rootLocked) {
        submitCurrentDraft();
      }
    }
  };

  return (
    <form
      className="dsh-learning-root-form dsh-learning-hero-form"
      onSubmit={submitRoot}
      aria-label="提交根问题"
    >
      <label className="dsh-learning-visually-hidden" htmlFor={inputId}>
        根问题
      </label>
      <textarea
        id={inputId}
        className="dsh-learning-textarea dsh-learning-hero-input"
        rows={2}
        placeholder="输入你想弄懂的问题…"
        value={state.rootQuestionDraft}
        disabled={rootLocked}
        aria-invalid={rootError !== null}
        aria-describedby={rootError === null ? undefined : errorId}
        data-testid="root-question-input"
        onChange={(event) => actions.setRootQuestionDraft(event.target.value)}
        onKeyDown={handleRootKeyDown}
      />
      {rootError === null ? null : (
        <p
          id={errorId}
          className="dsh-learning-error-text dsh-learning-root-error"
          role="alert"
          data-testid="root-question-error"
        >
          {rootError}
        </p>
      )}
      <div className="dsh-learning-hero-form-foot">
        <div className="dsh-learning-composer-lead">{leadingInfo}</div>
        <button
          type="submit"
          className="dsh-learning-composer-send"
          disabled={!canGenerate}
          aria-busy={rootRunning}
          aria-label="开始追问"
          title="开始追问（Ctrl/Cmd+Enter）"
          data-testid="root-question-submit"
        >
          {rootRunning ? (
            <>
              <span className="dsh-learning-spinner" aria-hidden="true" />
              <span className="dsh-learning-send-label">生成中</span>
            </>
          ) : (
            <ArrowUpIcon />
          )}
        </button>
      </div>
    </form>
  );
}

export default RootQuestionForm;
