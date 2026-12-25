import { useId, type FormEvent, type ReactElement } from 'react';
import type { LearningNode, RetellRecord } from '../../shared/pure';
import type {
  LearningActions,
  LearningClientState,
  RetellSessionState,
} from '../contracts';
import { getVersionNumber } from './derive';
import { InfoTip } from './info-tip';
import {
  ANSWER_KIND_LABELS,
  formatDateTime,
  ISSUE_KIND_LABELS,
  VERDICT_LABELS,
} from './labels';

/**
 * 复述讲解模式。
 *
 * `RetellHiddenView` 只在复述尚未保存成功时渲染：回答版本、图示、节点来源、补充区与
 * 旧复述记录都不挂载，页面只显示当前问题、根问题上下文、讲解输入与退出入口。
 * 保存成功后由 `RetellResultPanel` 呈现评判，并恢复节点回答区。
 */

/** 评判结论、依据与问题遗漏。只描述评判结果，不包含 AI 代写的讲解。 */
function RetellEvaluationDetails({ record }: { record: RetellRecord }): ReactElement {
  const errors = record.issues.filter((issue) => issue.kind === 'error');
  const omissions = record.issues.filter((issue) => issue.kind === 'omission');
  return (
    <div className="dsh-learning-retell-evaluation" data-testid="retell-evaluation">
      <p className="dsh-learning-retell-verdict-row">
        <span className="dsh-learning-field-label">结论</span>
        <strong
          className={`dsh-learning-badge ${
            record.verdict === 'correct'
              ? 'dsh-learning-badge-success'
              : record.verdict === 'partially_correct'
                ? 'dsh-learning-badge-warn'
                : 'dsh-learning-badge-danger'
          }`}
          data-testid="retell-verdict"
        >
          {VERDICT_LABELS[record.verdict]}
        </strong>
      </p>
      <p className="dsh-learning-retell-basis">
        <span className="dsh-learning-field-label">依据</span>
        <span data-testid="retell-basis">{record.basis}</span>
      </p>
      {record.insufficientEvidence ? (
        <p className="dsh-learning-notice-warn" role="note" data-testid="retell-insufficient">
          依据不足：当前讲解提供的信息不足以完整判断，请结合上面的依据复核讲解内容。
        </p>
      ) : null}
      {errors.length > 0 ? (
        <div className="dsh-learning-retell-issues" data-testid="retell-errors">
          <h4 className="dsh-learning-subsection-title">{ISSUE_KIND_LABELS.error}</h4>
          <ul>
            {errors.map((issue, index) => (
              <li key={`error:${index}`}>{issue.detail}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {omissions.length > 0 ? (
        <div className="dsh-learning-retell-issues" data-testid="retell-omissions">
          <h4 className="dsh-learning-subsection-title">{ISSUE_KIND_LABELS.omission}</h4>
          <ul>
            {omissions.map((issue, index) => (
              <li key={`omission:${index}`}>{issue.detail}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {record.issues.length === 0 ? (
        <p className="dsh-learning-hint" data-testid="retell-no-issues">
          没有发现问题或遗漏。
        </p>
      ) : null}
    </div>
  );
}

/**
 * 复述进行中的专注界面。
 *
 * 只渲染当前问题、根问题上下文、讲解输入与退出入口。回答、图示、锚点与来源父节点、
 * 补充摘要、最近一次复述记录均不在此分支中挂载。
 */
export function RetellHiddenView({
  state,
  actions,
  node,
  rootQuestion,
  session,
}: {
  state: LearningClientState;
  actions: LearningActions;
  node: LearningNode;
  rootQuestion: string | null;
  session: RetellSessionState;
}): ReactElement {
  const inputId = useId();
  const errorId = useId();
  const generation = state.generation;
  const retellRunning =
    generation?.phase === 'running' &&
    generation.task === 'retell-evaluate' &&
    generation.nodeId === node.id;
  const anyGenerationRunning = generation?.phase === 'running';
  const write = state.write;
  const retellWrite =
    write !== null && write.mutation.type === 'save-retell' && write.mutation.nodeId === node.id
      ? write
      : null;
  const hasUnresolvedWrite = write !== null && write.status !== 'saving';
  const importing = state.importing || state.importConfirm !== null;

  const textareaDisabled = retellRunning || retellWrite !== null || importing;
  const submitDisabled =
    retellRunning ||
    retellWrite !== null ||
    anyGenerationRunning ||
    hasUnresolvedWrite ||
    importing;
  const exitDisabled = retellWrite !== null;
  const error = session.error;

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (submitDisabled) {
      return;
    }
    void actions.submitRetell();
  };

  let lockNote: string | null = null;
  if (retellWrite !== null) {
    lockNote =
      retellWrite.status === 'unknown'
        ? '复述保存结果未知，请先在上方「查询确认」；讲解暂时只读。'
        : retellWrite.status === 'failed'
          ? '复述保存未完成，请先在上方重试；讲解暂时只读。'
          : '正在保存复述评判，讲解暂时只读。';
  } else if (anyGenerationRunning) {
    lockNote = '有生成任务正在进行，完成或取消后才能提交复述讲解。';
  } else if (hasUnresolvedWrite) {
    lockNote = '有尚未处理的保存，请先在上方重试、查询确认或关闭后再提交复述讲解。';
  }

  return (
    <section
      className="dsh-learning-retell dsh-learning-retell-hidden"
      aria-labelledby={`${inputId}-heading`}
      data-testid="retell-hidden-view"
      data-node-id={node.id}
    >
      <div className="dsh-learning-editor-head">
        <h2 id={`${inputId}-heading`} className="dsh-learning-view-title">
          复述讲解
        </h2>
        <span className="dsh-learning-badge dsh-learning-badge-accent">回答已隐藏</span>
        <InfoTip
          label="复述讲解说明"
          title="复述讲解说明"
          triggerTestId="retell-help-button"
          panelTestId="retell-help-panel"
        >
          <p className="dsh-learning-info-text">
            复述期间隐藏回答、图示、来源与已有复述记录；提交并保存成功后显示评判。
          </p>
          <p className="dsh-learning-info-text">复述评判不会自动改变理解状态。</p>
        </InfoTip>
      </div>

      {node.parentId !== null && rootQuestion !== null ? (
        <div className="dsh-learning-context-block" data-testid="retell-root-context">
          <span className="dsh-learning-field-label">根问题</span>
          <p>{rootQuestion}</p>
        </div>
      ) : null}

      <div className="dsh-learning-context-block">
        <span className="dsh-learning-field-label">当前问题</span>
        <p className="dsh-learning-retell-question" data-testid="retell-current-question">
          {node.question}
        </p>
      </div>

      <form className="dsh-learning-retell-form" aria-label="提交复述讲解" onSubmit={submit}>
        <label className="dsh-learning-field-label" htmlFor={inputId}>
          我的讲解
        </label>
        <textarea
          id={inputId}
          className="dsh-learning-textarea"
          rows={8}
          autoFocus
          placeholder="用自己的语言复述这个问题的答案…"
          value={session.explanation}
          disabled={textareaDisabled}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          data-testid="retell-input"
          onChange={(event) => actions.setRetellExplanation(event.target.value)}
        />
        {error === null ? null : (
          <p
            id={errorId}
            className="dsh-learning-error-text"
            role="alert"
            data-testid="retell-error"
          >
            {error}
          </p>
        )}
        {lockNote === null ? null : (
          <p className="dsh-learning-hint" role="status" data-testid="retell-lock-note">
            {lockNote}
          </p>
        )}
        <div className="dsh-learning-editor-actions">
          <button
            type="submit"
            className="dsh-learning-button dsh-learning-button-primary"
            disabled={submitDisabled}
            data-testid="retell-submit"
          >
            提交讲解
          </button>
          <button
            type="button"
            className="dsh-learning-button"
            disabled={exitDisabled}
            onClick={() => actions.closeRetell()}
            data-testid="retell-exit"
          >
            退出复述
          </button>
        </div>
      </form>
    </section>
  );
}

/**
 * 复述保存成功后的评判区域。
 *
 * 评判结果区只包含结论、依据、问题与遗漏。用户讲解文本位于下方的可编辑输入框，
 * 可以修改后重新提交。此时节点回答、来源与图示恢复正常显示。
 */
export function RetellResultPanel({
  state,
  actions,
  node,
  session,
}: {
  state: LearningClientState;
  actions: LearningActions;
  node: LearningNode;
  session: RetellSessionState;
}): ReactElement {
  const inputId = useId();
  const errorId = useId();
  const record = node.retell;
  const generation = state.generation;
  const retellRunning =
    generation?.phase === 'running' &&
    generation.task === 'retell-evaluate' &&
    generation.nodeId === node.id;
  const anyGenerationRunning = generation?.phase === 'running';
  const write = state.write;
  const retellWrite =
    write !== null && write.mutation.type === 'save-retell' && write.mutation.nodeId === node.id
      ? write
      : null;
  const hasUnresolvedWrite = write !== null && write.status !== 'saving';
  const importing = state.importing || state.importConfirm !== null;

  const textareaDisabled = retellRunning || retellWrite !== null || importing;
  const submitDisabled =
    retellRunning ||
    anyGenerationRunning ||
    retellWrite !== null ||
    hasUnresolvedWrite ||
    importing;
  const exitDisabled = retellWrite !== null;
  const error = session.error;

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (submitDisabled) {
      return;
    }
    void actions.submitRetell();
  };

  let lockNote: string | null = null;
  if (retellWrite !== null) {
    lockNote =
      retellWrite.status === 'unknown'
        ? '复述保存结果未知，请先在上方「查询确认」；讲解暂时只读。'
        : retellWrite.status === 'failed'
          ? '复述保存未完成，请先在上方重试；讲解暂时只读。'
          : '正在保存复述评判，讲解暂时只读。';
  } else if (anyGenerationRunning) {
    lockNote = '有生成任务正在进行，完成或取消后才能重新提交复述讲解。';
  } else if (hasUnresolvedWrite) {
    lockNote = '有尚未处理的保存，请先在上方重试、查询确认或关闭后再重新提交。';
  }

  return (
    <section
      className="dsh-learning-retell dsh-learning-retell-result"
      aria-labelledby={`${inputId}-heading`}
      data-testid="retell-result"
    >
      <div className="dsh-learning-editor-head">
        <h3 id={`${inputId}-heading`} className="dsh-learning-section-title">
          复述评判结果
        </h3>
        <span className="dsh-learning-badge dsh-learning-badge-success">已保存</span>
        <InfoTip
          label="复述评判说明"
          title="复述评判说明"
          triggerTestId="retell-result-help-button"
          panelTestId="retell-result-help-panel"
        >
          <p className="dsh-learning-info-text">
            复述评判不会自动改变理解状态；可以修改讲解后重新提交。
          </p>
        </InfoTip>
      </div>
      {record === null ? (
        <p className="dsh-learning-hint">尚未读取到复述记录，请刷新学习数据后重试。</p>
      ) : (
        <RetellEvaluationDetails record={record} />
      )}
      <form className="dsh-learning-retell-form" aria-label="修改并重新提交复述讲解" onSubmit={submit}>
        <label className="dsh-learning-field-label" htmlFor={inputId}>
          我的讲解
        </label>
        <textarea
          id={inputId}
          className="dsh-learning-textarea"
          rows={5}
          value={session.explanation}
          disabled={textareaDisabled}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          data-testid="retell-input"
          onChange={(event) => actions.setRetellExplanation(event.target.value)}
        />
        {error === null ? null : (
          <p
            id={errorId}
            className="dsh-learning-error-text"
            role="alert"
            data-testid="retell-error"
          >
            {error}
          </p>
        )}
        {lockNote === null ? null : (
          <p className="dsh-learning-hint" role="status" data-testid="retell-lock-note">
            {lockNote}
          </p>
        )}
        <div className="dsh-learning-editor-actions">
          <button
            type="submit"
            className="dsh-learning-button dsh-learning-button-primary"
            disabled={submitDisabled}
            data-testid="retell-submit"
          >
            重新提交讲解
          </button>
          <button
            type="button"
            className="dsh-learning-button"
            disabled={exitDisabled}
            onClick={() => actions.closeRetell()}
            data-testid="retell-exit"
          >
            退出复述
          </button>
        </div>
      </form>
    </section>
  );
}

/** 退出复述讲解后展示的最近一次复述记录。 */
export function RetellRecordSection({ node }: { node: LearningNode }): ReactElement | null {
  const record = node.retell;
  if (record === null) {
    return null;
  }
  const versionNumber = getVersionNumber(node, record.answerVersionId);
  const boundToActive = record.answerVersionId === node.activeAnswerVersionId;
  return (
    <section
      className="dsh-learning-card dsh-learning-retell-record"
      aria-labelledby="dsh-learning-retell-record-heading"
      data-testid="retell-record"
    >
      <h3 id="dsh-learning-retell-record-heading" className="dsh-learning-section-title">
        最近一次复述记录
      </h3>
      <div className="dsh-learning-context-block">
        <span className="dsh-learning-field-label">我的讲解</span>
        <p className="dsh-learning-pre-wrap" data-testid="retell-record-explanation">
          {record.explanation}
        </p>
      </div>
      <RetellEvaluationDetails record={record} />
      <p className="dsh-learning-meta">
        绑定回答版本：第 {versionNumber === 0 ? '?' : versionNumber} 版（
        {ANSWER_KIND_LABELS[node.answers.find((answer) => answer.id === record.answerVersionId)?.kind ?? 'initial']}）
        {boundToActive ? ' · 活动回答' : ' · 历史回答版本'}
        {record.createdAt.length > 0 ? ` · 记录时间：${formatDateTime(record.createdAt)}` : ''}
      </p>
      {boundToActive ? null : (
        <p className="dsh-learning-meta" data-testid="retell-record-version-note">
          记录绑定历史回答版本；重新解释不会删除该记录。
        </p>
      )}
    </section>
  );
}
