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
 * 首页使用居中的 composer 外观，学习目录抽屉使用紧凑外观；两处共用同一份草稿、校验错误
 * 与提交流程。Ctrl+Enter 或 Cmd+Enter 保留为快捷提交。首页的 info icon 由 `leadingInfo`
 * 传入并放在卡片底栏左侧，主按钮只显示发送图标，生成期间显示 spinner 与短文字。
 */
export function RootQuestionForm({
  state,
  actions,
  variant,
  onSubmitted,
  leadingInfo,
}: {
  state: LearningClientState;
  actions: LearningActions;
  variant: 'hero' | 'compact';
  /** 非空草稿成功交给控制器后调用，用于收起抽屉等界面动作。 */
  onSubmitted?: () => void;
  /** 首页输入卡片底栏左侧的说明入口。 */
  leadingInfo?: ReactNode;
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
      {hero ? (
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
      ) : (
        <div className="dsh-learning-root-form-actions">
          <button
            type="submit"
            className="dsh-learning-button dsh-learning-button-primary dsh-learning-root-submit"
            disabled={!canGenerate}
            aria-busy={rootRunning}
            data-testid="root-question-submit"
          >
            {rootRunning ? '生成中' : '提交问题'}
          </button>
        </div>
      )}
    </form>
  );
}

export default RootQuestionForm;
