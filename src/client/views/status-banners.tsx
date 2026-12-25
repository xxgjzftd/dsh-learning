import { useState, type ReactElement } from 'react';
import type { LearningActions, LearningClientState } from '../contracts';
import {
  GENERATION_RUNNING_LABELS,
  generationBadge,
  importErrorGuidance,
  MUTATION_LABELS,
  problemGuidance,
  taskLabel,
} from './labels';

/**
 * 页面级状态区域。
 *
 * 生成、保存、导入与通用反馈都通过 live region 呈现，并说明当前数据状态与下一步。
 * 有未处理保存时，错误提示不会被普通反馈覆盖。结果未知的保存必须查询确认或沿用原请求重试。
 */

/** 生成任务状态。运行中提供取消，失败时按可否重试提供重试。 */
export function GenerationBanner({
  state,
  actions,
  compact = false,
}: {
  state: LearningClientState;
  actions: LearningActions;
  /** 专注布局只保留状态与操作，省略通用说明。 */
  compact?: boolean;
}): ReactElement | null {
  const generation = state.generation;
  if (generation === null) {
    return null;
  }
  const badge = generationBadge(generation);
  if (generation.phase === 'running') {
    return (
      <div
        className="dsh-learning-banner dsh-learning-banner-progress"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="generation-banner"
        data-phase="running"
        data-task={generation.task}
      >
        <span className="dsh-learning-banner-badge">{badge}</span>
        <div className="dsh-learning-banner-body">
          <p className="dsh-learning-banner-title">
            {GENERATION_RUNNING_LABELS[generation.task]}
          </p>
        </div>
        <div className="dsh-learning-banner-actions">
          <button
            type="button"
            className="dsh-learning-button"
            onClick={() => actions.cancelGeneration()}
          >
            取消
          </button>
        </div>
      </div>
    );
  }
  const error = generation.error;
  return (
    <div
      className="dsh-learning-banner dsh-learning-banner-error"
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      data-testid="generation-banner"
      data-phase="failed"
      data-task={generation.task}
    >
      <span className="dsh-learning-banner-badge">{badge}</span>
      <div className="dsh-learning-banner-body">
        <p className="dsh-learning-banner-title" data-testid="generation-error">
          {taskLabel(generation.task)}失败：{error?.message ?? '生成失败，请重试。'}
        </p>
        {compact ? null : (
          <p className="dsh-learning-hint">
            本次生成没有写入学习数据，已保存的内容保持不变。
            {problemGuidance(error, generation.retryable)}
          </p>
        )}
      </div>
      <div className="dsh-learning-banner-actions">
        {generation.retryable ? (
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-primary"
            onClick={() => void actions.retryGeneration()}
          >
            重试
          </button>
        ) : null}
        <button
          type="button"
          className="dsh-learning-button"
          onClick={() => actions.cancelGeneration()}
        >
          关闭生成提示
        </button>
      </div>
    </div>
  );
}

/** 单一写队列的保存状态。失败可重试或关闭，结果未知必须查询确认。 */
export function WriteBanner({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement | null {
  const [pending, setPending] = useState<'retry' | 'confirm' | null>(null);
  const write = state.write;
  const queued = state.queuedWriteCount;

  if (write === null) {
    if (queued > 0) {
      return (
        <div
          className="dsh-learning-banner dsh-learning-banner-progress"
          role="status"
          aria-live="polite"
          data-testid="write-banner"
          data-status="queued"
        >
          <span className="dsh-learning-banner-badge">保存中</span>
          <div className="dsh-learning-banner-body">
            <p className="dsh-learning-banner-title">
              还有 {queued} 项修改等待保存，请稍候…
            </p>
          </div>
        </div>
      );
    }
    return null;
  }

  const label = MUTATION_LABELS[write.mutation.type];

  if (write.status === 'saving') {
    return (
      <div
        className="dsh-learning-banner dsh-learning-banner-progress"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="write-banner"
        data-status="saving"
      >
        <span className="dsh-learning-banner-badge">保存中</span>
        <div className="dsh-learning-banner-body">
          <p className="dsh-learning-banner-title">
            正在保存：{label}…{queued > 0 ? ` 还有 ${queued} 项修改等待保存。` : ''}
          </p>
        </div>
      </div>
    );
  }

  if (write.status === 'failed') {
    const retry = async (): Promise<void> => {
      setPending('retry');
      try {
        await actions.retryWrite();
      } finally {
        setPending(null);
      }
    };
    return (
      <div
        className="dsh-learning-banner dsh-learning-banner-error"
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        data-testid="write-banner"
        data-status="failed"
      >
        <span className="dsh-learning-banner-badge">保存失败</span>
        <div className="dsh-learning-banner-body">
          <p className="dsh-learning-banner-title" data-testid="write-error">
            {write.error?.message ?? '保存失败，请重试。'}
          </p>
          <p className="dsh-learning-hint">
            本次修改尚未写入学习数据，页面仍显示上次保存成功的状态。可以重试保存；
            关闭此提示会放弃本次保存并继续后续操作。
          </p>
        </div>
        <div className="dsh-learning-banner-actions">
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-primary"
            disabled={pending !== null}
            onClick={() => void retry()}
          >
            重试
          </button>
          <button
            type="button"
            className="dsh-learning-button"
            disabled={pending !== null}
            onClick={() => actions.dismissFailedWrite()}
          >
            关闭保存提示
          </button>
        </div>
      </div>
    );
  }

  const confirm = async (): Promise<void> => {
    setPending('confirm');
    try {
      await actions.confirmWrite();
    } finally {
      setPending(null);
    }
  };
  const retryUnknown = async (): Promise<void> => {
    setPending('retry');
    try {
      await actions.retryWrite();
    } finally {
      setPending(null);
    }
  };
  return (
    <div
      className="dsh-learning-banner dsh-learning-banner-error"
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      data-testid="write-banner"
      data-status="unknown"
    >
      <span className="dsh-learning-banner-badge">保存结果未知</span>
      <div className="dsh-learning-banner-body">
        <p className="dsh-learning-banner-title" data-testid="write-error">
          保存结果未知：{write.error?.message ?? '无法确认本次修改是否已经保存。'}
        </p>
        <p className="dsh-learning-hint">
          本次修改可能已经保存，也可能没有保存。请先点击「查询确认」；确认已保存后会自动收尾，
          确认未写入后再重试。不要更换请求重复提交。
        </p>
      </div>
      <div className="dsh-learning-banner-actions">
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-primary"
          disabled={pending !== null}
          onClick={() => void confirm()}
        >
          查询确认
        </button>
        <button
          type="button"
          className="dsh-learning-button"
          disabled={pending !== null}
          onClick={() => void retryUnknown()}
        >
          重试
        </button>
      </div>
    </div>
  );
}

/** 通用动作反馈。错误与成功使用可读文本与 live region。 */
export function FeedbackBanner({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement | null {
  const feedback = state.feedback;
  if (feedback === null) {
    return null;
  }
  if (
    state.importError !== null &&
    feedback.kind === 'error' &&
    feedback.message === state.importError.message
  ) {
    return null;
  }
  const isError = feedback.kind === 'error';
  return (
    <div
      className={`dsh-learning-banner ${
        isError
          ? 'dsh-learning-banner-error'
          : feedback.kind === 'success'
            ? 'dsh-learning-banner-success'
            : 'dsh-learning-banner-info'
      }`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      aria-atomic="true"
      data-testid="feedback-banner"
      data-kind={feedback.kind}
    >
      <span className="dsh-learning-banner-badge">
        {isError ? '操作未完成' : feedback.kind === 'success' ? '已完成' : '提示'}
      </span>
      <div className="dsh-learning-banner-body">
        <p className="dsh-learning-banner-title" data-testid="feedback-message">
          {feedback.message}
        </p>
      </div>
      <div className="dsh-learning-banner-actions">
        <button
          type="button"
          className="dsh-learning-button"
          onClick={() => actions.dismissFeedback()}
        >
          关闭反馈
        </button>
      </div>
    </div>
  );
}

/** 已保存但因上下文变化未自动打开的结果入口。 */
export function CompletedResultBanner({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement | null {
  const notice = state.completedResult;
  if (notice === null) {
    return null;
  }
  return (
    <div
      className="dsh-learning-banner dsh-learning-banner-info"
      role="status"
      aria-live="polite"
      data-testid="completed-result-banner"
    >
      <span className="dsh-learning-banner-badge">结果已保存</span>
      <div className="dsh-learning-banner-body">
        <p className="dsh-learning-banner-title">
          {notice.message || '生成结果已保存。'} 当前已离开原来的位置，可打开结果查看。
        </p>
      </div>
      <div className="dsh-learning-banner-actions">
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-primary"
          onClick={() => actions.openCompletedResult()}
        >
          查看结果
        </button>
        <button
          type="button"
          className="dsh-learning-button"
          onClick={() => actions.dismissCompletedResult()}
        >
          关闭提示
        </button>
      </div>
    </div>
  );
}

/** 已有快照时刷新失败的提示，保留旧快照并允许重试。 */
export function LoadErrorBanner({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement | null {
  const error = state.loadError;
  if (error === null || state.snapshot === null) {
    return null;
  }
  return (
    <div
      className="dsh-learning-banner dsh-learning-banner-error"
      role="alert"
      aria-live="assertive"
      data-testid="load-error-banner"
    >
      <span className="dsh-learning-banner-badge">刷新失败</span>
      <div className="dsh-learning-banner-body">
        <p className="dsh-learning-banner-title">{error.message}</p>
        <p className="dsh-learning-hint">
          当前显示的是上次成功加载的数据，可能不是最新状态。请检查与 DSH 的连接后重新加载。
        </p>
      </div>
      <div className="dsh-learning-banner-actions">
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-primary"
          disabled={state.loading}
          onClick={() => void actions.load()}
        >
          {state.loading ? '正在加载…' : '重新加载'}
        </button>
      </div>
    </div>
  );
}

/** 导入失败且确认弹窗已关闭时的提示。 */
export function ImportErrorBanner({
  state,
}: {
  state: LearningClientState;
}): ReactElement | null {
  const error = state.importError;
  if (error === null || state.importConfirm !== null) {
    return null;
  }
  return (
    <div
      className="dsh-learning-banner dsh-learning-banner-error"
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      data-testid="import-error-banner"
    >
      <span className="dsh-learning-banner-badge">导入失败</span>
      <div className="dsh-learning-banner-body">
        <p className="dsh-learning-banner-title" data-testid="import-error-message">
          {error.message}
        </p>
        <p className="dsh-learning-hint">{importErrorGuidance(error)}</p>
      </div>
    </div>
  );
}

/** 确认导入后、弹窗已关闭时的导入进行中提示。 */
export function ImportingBanner({ state }: { state: LearningClientState }): ReactElement | null {
  if (!state.importing || state.importConfirm !== null) {
    return null;
  }
  return (
    <div
      className="dsh-learning-banner dsh-learning-banner-progress"
      role="status"
      aria-live="polite"
      data-testid="importing-banner"
    >
      <span className="dsh-learning-banner-badge">导入中</span>
      <div className="dsh-learning-banner-body">
        <p className="dsh-learning-banner-title">正在导入学习数据，请稍候…</p>
      </div>
    </div>
  );
}
