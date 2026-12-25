import { useId, useState, type FormEvent, type ReactElement } from 'react';
import type {
  LearningActions,
  LearningClientState,
  ReviewFeedbackView,
  ReviewPromptView,
  ReviewSessionState,
} from '../contracts';
import { selectReviewFeedback, selectReviewPrompt } from '../contracts';
import { DiagramFrame } from '../diagram';
import { Markdown } from '../markdown';
import { getVersionNumber } from './derive';
import { InfoTip } from './info-tip';
import {
  ANSWER_KIND_LABELS,
  dueStatusLabel,
  RATING_HINTS,
  RATING_LABELS,
  RATING_ORDER,
} from './labels';

/**
 * 到期复习会话。
 *
 * 提交作答前只挂载问题、到期信息、作答控件与「无法回忆」。参考答案、解释、图示、
 * 来源节点与所属学习脉络的投影只在 `revealed` 为真后由 `ReviewFeedbackView` 读取，
 * 会话组件在提交前不会收到任何答案信息。
 */
export function ReviewSessionView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const session = state.reviewSession;
  if (session === null) {
    return (
      <section className="dsh-learning-view dsh-learning-review-session" data-testid="review-session-view">
        <h2 className="dsh-learning-view-title">复习会话</h2>
        <p className="dsh-learning-empty">当前没有进行中的到期复习会话。</p>
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-primary"
          onClick={() => actions.showReviewCenter()}
        >
          返回复习
        </button>
      </section>
    );
  }

  const prompt = selectReviewPrompt(state);
  if (prompt === null) {
    return (
      <section className="dsh-learning-view dsh-learning-review-session" data-testid="review-session-view">
        <h2 className="dsh-learning-view-title">复习会话</h2>
        <p className="dsh-learning-empty">
          无法读取当前复习问题，可能数据已经更新。请返回复习重新打开。
        </p>
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-primary"
          onClick={() => actions.closeReviewSession()}
        >
          返回复习
        </button>
      </section>
    );
  }

  if (!session.revealed) {
    return (
      <ReviewAttempt
        state={state}
        actions={actions}
        prompt={prompt}
        session={session}
      />
    );
  }

  return <ReviewFeedback state={state} actions={actions} prompt={prompt} session={session} />;
}

/** 提交前的只读问题投影与作答控件。 */
function ReviewAttempt({
  state,
  actions,
  prompt,
  session,
}: {
  state: LearningClientState;
  actions: LearningActions;
  prompt: ReviewPromptView;
  session: ReviewSessionState;
}): ReactElement {
  const answerId = useId();
  const recallHintId = useId();
  const errorId = useId();
  const questionId = useId();
  const write = state.write;
  const ratingWrite =
    write !== null &&
    write.mutation.type === 'rate-review' &&
    write.mutation.questionId === session.questionId
      ? write
      : null;
  const importing = state.importing || state.importConfirm !== null;
  const answerDisabled = ratingWrite !== null || importing;
  const error = session.error;

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (answerDisabled) {
      return;
    }
    actions.revealReviewAnswer();
  };

  return (
    <section
      className="dsh-learning-view dsh-learning-review-session"
      aria-labelledby={questionId}
      data-testid="review-session-view"
      data-revealed="false"
      data-question-id={prompt.questionId}
    >
      <div className="dsh-learning-view-head">
        <h2 id={questionId} className="dsh-learning-review-question" data-testid="review-question">
          {prompt.question}
        </h2>
        <p className="dsh-learning-meta" data-testid="review-prompt-meta">
          到期日：{prompt.dueOn}（{dueStatusLabel(prompt.dueOn, prompt.today)}） · 今日：
          {prompt.today} · 分类：{prompt.topicName ?? '未分类'}
        </p>
      </div>

      <form className="dsh-learning-review-form" aria-label="作答并查看反馈" onSubmit={submit}>
        <label className="dsh-learning-field-label" htmlFor={answerId}>
          你的回答
        </label>
        <textarea
          id={answerId}
          className="dsh-learning-textarea"
          rows={6}
          placeholder="先不看答案，写下你自己的回答…"
          value={session.answerText}
          disabled={answerDisabled}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          data-testid="review-answer-input"
          onChange={(event) => actions.setReviewAnswer(event.target.value)}
        />
        <label
          className="dsh-learning-checkbox-row dsh-learning-cannot-recall"
          htmlFor={`${answerId}-cannot-recall`}
          title="选择后可不填写回答直接提交"
        >
          <input
            id={`${answerId}-cannot-recall`}
            type="checkbox"
            checked={session.cannotRecall}
            disabled={answerDisabled}
            aria-describedby={recallHintId}
            data-testid="review-cannot-recall"
            onChange={(event) => actions.setReviewCannotRecall(event.target.checked)}
          />
          <span>无法回忆</span>
        </label>
        <p
          id={recallHintId}
          className="dsh-learning-hint dsh-learning-cannot-recall-hint"
          data-testid="review-cannot-recall-hint"
        >
          勾选后可不填写回答，直接查看反馈。
        </p>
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
        <div className="dsh-learning-editor-actions">
          <button
            type="submit"
            className="dsh-learning-button dsh-learning-button-primary"
            disabled={answerDisabled}
            data-testid="review-submit-answer"
          >
            提交作答并查看反馈
          </button>
          <button
            type="button"
            className="dsh-learning-button"
            disabled={answerDisabled}
            onClick={() => actions.closeReviewSession()}
            data-testid="review-back"
          >
            返回复习
          </button>
        </div>
      </form>
    </section>
  );
}

/** 提交后的反馈与三档评分。 */
function ReviewFeedback({
  state,
  actions,
  prompt,
  session,
}: {
  state: LearningClientState;
  actions: LearningActions;
  prompt: ReviewPromptView;
  session: ReviewSessionState;
}): ReactElement {
  const headingId = useId();
  const write = state.write;
  const feedback: ReviewFeedbackView | null = selectReviewFeedback(state);
  const [collapsedDiagramIds, setCollapsedDiagramIds] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );

  if (feedback === null) {
    return (
      <section
        className="dsh-learning-view dsh-learning-review-session"
        data-testid="review-session-view"
        data-revealed="true"
      >
        <h2 className="dsh-learning-view-title">复习反馈不可用</h2>
        <p className="dsh-learning-empty">
          无法读取该复习问题的参考答案与来源。可能数据已经更新，请返回复习重新打开。
        </p>
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-primary"
          onClick={() => actions.closeReviewSession()}
        >
          返回复习
        </button>
      </section>
    );
  }

  const generationRunning = state.generation?.phase === 'running';
  const importing = state.importing || state.importConfirm !== null;
  const writeBusy = write !== null || state.queuedWriteCount > 0;
  const ratingWrite =
    write !== null &&
    write.mutation.type === 'rate-review' &&
    write.mutation.questionId === session.questionId
      ? write
      : null;
  const ratingLocked = writeBusy || generationRunning || importing;

  let ratingNote: string | null = null;
  if (ratingWrite !== null) {
    ratingNote =
      ratingWrite.status === 'unknown'
        ? '评分保存结果未知，请先在上方「查询确认」；反馈与评分选择已保留。'
        : ratingWrite.status === 'failed'
          ? '评分保存未完成，请先在上方重试或关闭保存提示；反馈与评分选择已保留。'
          : '正在保存评分，请稍候…';
  } else if (generationRunning) {
    ratingNote = '有生成任务正在进行，完成或取消后才能提交评分。';
  } else if (writeBusy) {
    ratingNote = '有保存操作正在进行，完成前暂时不能提交评分。';
  } else if (importing) {
    ratingNote = '导入进行中，完成或取消前暂时不能提交评分。';
  }

  const backDisabled = ratingWrite !== null;
  const error = session.error;
  const sourceVersionNumber = getVersionNumber(
    feedback.sourceNode,
    feedback.question.sourceAnswerVersionId,
  );
  const sourceVersion = feedback.sourceAnswerVersion;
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

  return (
    <section
      className="dsh-learning-view dsh-learning-review-session"
      aria-labelledby={headingId}
      data-testid="review-session-view"
      data-revealed="true"
      data-question-id={prompt.questionId}
    >
      <div className="dsh-learning-view-head">
        <h2 id={headingId} className="dsh-learning-review-question" data-testid="review-question">
          {prompt.question}
        </h2>
        <p className="dsh-learning-meta">
          到期日：{prompt.dueOn}（{dueStatusLabel(prompt.dueOn, prompt.today)}） · 今日：
          {prompt.today} · 分类：{prompt.topicName ?? '未分类'}
        </p>
      </div>

      <div className="dsh-learning-review-feedback" data-testid="review-feedback">
        <div className="dsh-learning-card dsh-learning-review-own-answer">
          <h3 className="dsh-learning-section-title">你的作答</h3>
          {session.cannotRecall ? (
            <p data-testid="review-own-answer">无法回忆</p>
          ) : session.answerText.trim().length === 0 ? (
            <p className="dsh-learning-hint" data-testid="review-own-answer">
              （未填写作答）
            </p>
          ) : (
            <p className="dsh-learning-pre-wrap" data-testid="review-own-answer">
              {session.answerText}
            </p>
          )}
        </div>

        <div className="dsh-learning-card">
          <h3 className="dsh-learning-section-title">参考答案</h3>
          <div data-testid="review-reference-answer">
            <Markdown markdown={feedback.question.referenceAnswer} />
          </div>
        </div>

        <div className="dsh-learning-card">
          <h3 className="dsh-learning-section-title">解释</h3>
          {feedback.question.explanation.trim().length === 0 ? (
            <p className="dsh-learning-hint" data-testid="review-explanation-empty">
              这道复习问题没有填写解释。
            </p>
          ) : (
            <div data-testid="review-explanation">
              <Markdown markdown={feedback.question.explanation} />
            </div>
          )}
        </div>

        {feedback.diagrams.length > 0 ? (
          <section
            className="dsh-learning-review-diagrams"
            aria-label="复习问题保存的图示"
            data-testid="review-diagrams"
          >
            <h3 className="dsh-learning-section-title">图示</h3>
            {feedback.diagrams.map((diagram) => (
              <div key={diagram.id} data-testid={`review-diagram-${diagram.id}`}>
                <DiagramFrame
                  diagram={diagram}
                  expanded={!collapsedDiagramIds.has(diagram.id)}
                  onToggle={() => toggleDiagram(diagram.id)}
                />
              </div>
            ))}
          </section>
        ) : null}

        <div className="dsh-learning-card dsh-learning-review-source" data-testid="review-source">
          <div className="dsh-learning-review-source-head">
            <h3 className="dsh-learning-section-title">来源节点</h3>
            <button
              type="button"
              className="dsh-learning-button dsh-learning-button-small"
              title="打开来源节点并定位到绑定的回答版本"
              onClick={() => actions.openReviewSourceNode()}
              data-testid="review-open-source"
            >
              打开来源节点
            </button>
          </div>
          <p data-testid="review-source-question">{feedback.sourceNode.question}</p>
          <p className="dsh-learning-meta">
            来源回答版本：第 {sourceVersionNumber === 0 ? '?' : sourceVersionNumber} 版（
            {ANSWER_KIND_LABELS[sourceVersion.kind]}）
            {feedback.question.sourceAnswerVersionId === feedback.sourceNode.activeAnswerVersionId
              ? ' · 活动回答'
              : ' · 历史回答版本'}
          </p>
          {feedback.rootQuestion !== null && feedback.sourceNode.parentId !== null ? (
            <p className="dsh-learning-meta" data-testid="review-source-root">
              所属学习脉络：{feedback.rootQuestion}
            </p>
          ) : null}
        </div>
      </div>

      <form
        className="dsh-learning-card dsh-learning-rating"
        aria-label="提交复习评分"
        data-testid="review-rating-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ratingLocked) {
            return;
          }
          void actions.submitReviewRating();
        }}
      >
        <fieldset className="dsh-learning-rating-fieldset" disabled={ratingLocked}>
          <legend className="dsh-learning-section-title">
            <span>本次评分</span>
            <InfoTip
              label="评分说明"
              title="评分说明"
              triggerTestId="review-rating-info-button"
              panelTestId="review-rating-info-panel"
            >
              <p className="dsh-learning-info-text">
                评分会更新下次到期日，并保存本次复习记录。
              </p>
            </InfoTip>
          </legend>
          <div className="dsh-learning-rating-options">
            {RATING_ORDER.map((rating) => (
              <label key={rating} className="dsh-learning-rating-option">
                <input
                  type="radio"
                  name={`review-rating-${session.questionId}`}
                  value={rating}
                  checked={session.rating === rating}
                  disabled={ratingLocked}
                  aria-label={RATING_LABELS[rating]}
                  data-testid={`review-rating-${rating}`}
                  onChange={() => actions.selectReviewRating(rating)}
                />
                <span className="dsh-learning-rating-label">{RATING_LABELS[rating]}</span>
                <span className="dsh-learning-rating-hint">{RATING_HINTS[rating]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {error === null ? null : (
          <p className="dsh-learning-error-text" role="alert" data-testid="review-error">
            {error}
          </p>
        )}
        {ratingNote === null ? null : (
          <p className="dsh-learning-hint" role="status" data-testid="review-rating-note">
            {ratingNote}
          </p>
        )}
        <div className="dsh-learning-editor-actions">
          <button
            type="submit"
            className="dsh-learning-button dsh-learning-button-primary"
            disabled={ratingLocked || session.rating === null}
            data-testid="review-submit-rating"
          >
            提交评分
          </button>
          <button
            type="button"
            className="dsh-learning-button"
            disabled={backDisabled}
            onClick={() => actions.closeReviewSession()}
            data-testid="review-back"
          >
            返回复习
          </button>
        </div>
      </form>
    </section>
  );
}

export default ReviewSessionView;
