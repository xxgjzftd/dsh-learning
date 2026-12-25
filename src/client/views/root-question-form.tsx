import { useId, type FormEvent, type KeyboardEvent, type ReactElement } from 'react';
import type { LearningActions, LearningClientState } from '../contracts';
import { ArrowRightIcon } from './icons';

/**
 * 根问题提问表单。
 *
 * 首页使用居中的 hero 外观，学习目录抽屉使用紧凑外观；两处共用同一份草稿、校验错误
 * 与提交流程。Ctrl+Enter 或 Cmd+Enter 保留为快捷提交，主按钮在生成期间显示进行中状态。
 */
export function RootQuestionForm({
  state,
  actions,
  variant,
  onSubmitted,
}: {
  state: LearningClientState;
  actions: LearningActions;
  variant: 'hero' | 'compact';
  /** 非空草稿成功交给控制器后调用，用于收起抽屉等界面动作。 */
  onSubmitted?: () => void;
}): ReactElement {
  const inputId = useId();
  const errorId = useId();
  const hero = variant === 'hero';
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
    const hasQuestion = state.rootQuestionDraft.trim().length > 0;
    void actions.submitRootQuestion();
    if (hasQuestion) {
      onSubmitted?.();
    }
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
      className={`dsh-learning-root-form${
        hero ? ' dsh-learning-hero-form' : ' dsh-learning-root-form-compact'
      }`}
      onSubmit={submitRoot}
      aria-label="提交根问题"
    >
      <label className="dsh-learning-visually-hidden" htmlFor={inputId}>
        根问题
      </label>
      <textarea
        id={inputId}
        className={`dsh-learning-textarea${
          hero ? ' dsh-learning-hero-input' : ' dsh-learning-compact-root-input'
        }`}
        rows={hero ? 3 : 2}
        placeholder={hero ? '写下你想弄懂的问题…' : '输入你想弄懂的问题…'}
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
      {hero ? (
        <div className="dsh-learning-hero-form-foot">
          <span className="dsh-learning-hero-shortcut">
            <kbd>Ctrl</kbd>
            <span aria-hidden="true">+</span>
            <kbd>Enter</kbd>
            <span>提交</span>
          </span>
          <button
            type="submit"
            className="dsh-learning-cta dsh-learning-hero-submit"
            disabled={!canGenerate}
            aria-busy={rootRunning}
            data-testid="root-question-submit"
          >
            {rootRunning ? <span className="dsh-learning-spinner" aria-hidden="true" /> : null}
            <span>{rootRunning ? '正在生成回答…' : '开始追问'}</span>
            {rootRunning ? null : <ArrowRightIcon className="dsh-learning-cta-icon" />}
          </button>
        </div>
      ) : (
        <div className="dsh-learning-root-form-actions">
          <button
            type="submit"
            className="dsh-learning-button dsh-learning-button-primary dsh-learning-root-submit"
            disabled={!canGenerate}
            aria-busy={rootRunning}
            data-testid="root-question-submit"
          >
            {rootRunning ? '正在生成回答…' : '提交问题'}
          </button>
        </div>
      )}
    </form>
  );
}

export default RootQuestionForm;
