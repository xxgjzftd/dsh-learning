import { useId, useState, type ReactElement } from 'react';
import {
  selectBlindCandidates,
  selectBlindSessionPrompt,
  selectBlindSessionResult,
  selectLatestBlindResult,
  type BlindPromptView,
  type BlindResultView,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import { formatDateTime } from './labels';

/**
 * 盲测视图。
 *
 * 盲测选题与结果只显示问题、到期状态、主题与正确数量等非答案信息。盲测会话使用
 * 专注布局：页面只挂载 `BlindPromptPanel`，它只接收当前问题、进度与两个自评动作，
 * 不接收参考答案、解释、图示、来源节点、其他题目或 AI 提示。
 */

/** 盲测选题。候选来自完整复习队列，包含未到期问题，不受主题筛选影响。 */
export function BlindSelectView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const headingId = useId();
  const errorId = useId();
  const candidates = selectBlindCandidates(state);
  const selected = state.blindSelection;
  const selectedSet = new Set(selected);
  const count = selected.length;
  const error = state.blindSelectError;
  const atLimit = count >= 5;

  return (
    <section className="dsh-learning-view" data-testid="blind-select-view">
      <div className="dsh-learning-view-head">
        <h2 id={headingId} className="dsh-learning-view-title">
          盲测选题
        </h2>
        <p className="dsh-learning-view-lead">
          从复习队列中选择 3 至 5 道不重复的复习问题。盲测会话只显示当前问题、进度与自评控件，
          不显示参考答案、解释、图示、来源节点或 AI 提示；盲测不调用模型，也不会改变到期日与理解状态。
        </p>
      </div>

      <p
        className="dsh-learning-selection-count"
        role="status"
        aria-live="polite"
        data-testid="blind-selection-count"
      >
        已选择 {count} 道，须选择 3 至 5 道。
      </p>
      {error === null ? null : (
        <p
          id={errorId}
          className="dsh-learning-error-text"
          role="alert"
          data-testid="blind-select-error"
        >
          {error}
        </p>
      )}

      {candidates.length === 0 ? (
        <div className="dsh-learning-empty-card" data-testid="blind-select-empty">
          <p>复习队列为空，暂时没有可以用于盲测的问题。</p>
          <p className="dsh-learning-hint">
            先打开一个已有回答的节点，把它转为复习问题并确认保存，然后再来开始盲测。
          </p>
        </div>
      ) : (
        <ul className="dsh-learning-blind-candidates" data-testid="blind-select-list">
          {candidates.map((candidate) => {
            const checked = selectedSet.has(candidate.questionId);
            const limitHint = atLimit && !checked;
            return (
              <li
                key={candidate.questionId}
                className={`dsh-learning-card dsh-learning-blind-candidate${
                  checked ? ' dsh-learning-blind-candidate-selected' : ''
                }`}
                data-testid={`blind-candidate-${candidate.questionId}`}
              >
                <label className="dsh-learning-checkbox-row">
                  <input
                    type="checkbox"
                    checked={checked}
                    aria-label={candidate.question}
                    data-testid={`blind-checkbox-${candidate.questionId}`}
                    onChange={() => actions.toggleBlindQuestion(candidate.questionId)}
                  />
                  <span className="dsh-learning-blind-question">{candidate.question}</span>
                </label>
                <p className="dsh-learning-meta">
                  到期日：{candidate.dueOn} · {candidate.due ? '已到期' : '未到期'} · 主题：
                  {candidate.topicName ?? '未归类'}
                </p>
                {limitHint ? (
                  <p className="dsh-learning-hint">
                    已选满 5 道。取消其他题目后才能加入这道题。
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <div className="dsh-learning-editor-actions dsh-learning-blind-select-actions">
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-primary"
          onClick={() => actions.startBlindTest()}
          data-testid="blind-start"
        >
          开始盲测
        </button>
        <button
          type="button"
          className="dsh-learning-button"
          disabled={count === 0}
          onClick={() => actions.clearBlindSelection()}
          data-testid="blind-clear"
        >
          清空选择
        </button>
        <button
          type="button"
          className="dsh-learning-button dsh-learning-button-quiet"
          onClick={() => actions.showOverview()}
          data-testid="blind-back"
        >
          返回学习总览
        </button>
      </div>
      <p className="dsh-learning-hint">
        选够 3 道即可开始，最多 5 道；题目不会重复。中途退出盲测不会保存自评结果。
      </p>
    </section>
  );
}

/** 盲测会话中的当前题。只接收当前问题、进度与自评动作。 */
function BlindPromptPanel({
  prompt,
  pending,
  onAnswer,
  onExit,
}: {
  prompt: BlindPromptView;
  pending: boolean;
  onAnswer: (correct: boolean) => void;
  onExit: () => void;
}): ReactElement {
  return (
    <section
      className="dsh-learning-view dsh-learning-blind-session"
      aria-label="盲测当前题目"
      data-testid="blind-session-view"
      data-completed="false"
    >
      <div className="dsh-learning-blind-focus">
        <p className="dsh-learning-eyebrow">盲测 · 独立回忆</p>
        <p
          className="dsh-learning-blind-progress"
          role="status"
          aria-live="polite"
          data-testid="blind-progress"
        >
          进度：{prompt.position}/{prompt.total}
        </p>
        <h2 className="dsh-learning-blind-question" data-testid="blind-question">
          {prompt.question}
        </h2>
        <p className="dsh-learning-hint">
          先在心里或纸上作答，再如实自评。盲测只显示当前问题、进度与自评控件，不显示答案、解释、
          图示、来源节点与 AI 提示。
        </p>
        <div
          className="dsh-learning-blind-answer-actions"
          role="group"
          aria-label="自评当前题目"
        >
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-primary dsh-learning-blind-answer"
            disabled={pending}
            onClick={() => onAnswer(true)}
            data-testid="blind-correct"
          >
            回答正确
          </button>
          <button
            type="button"
            className="dsh-learning-button dsh-learning-blind-answer"
            disabled={pending}
            onClick={() => onAnswer(false)}
            data-testid="blind-incorrect"
          >
            回答错误
          </button>
        </div>
        <div className="dsh-learning-editor-actions">
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-quiet"
            onClick={onExit}
            data-testid="blind-exit"
          >
            退出盲测
          </button>
        </div>
        <p className="dsh-learning-hint">中途退出不会保存本次自评，也不会产生盲测记录。</p>
      </div>
    </section>
  );
}

/** 盲测结果内容：正确数与错题列表。不包含答案、解释、来源或提示。 */
function BlindResultContent({ result }: { result: BlindResultView }): ReactElement {
  return (
    <div className="dsh-learning-blind-result-content" data-testid="blind-result-content">
      <div className="dsh-learning-blind-score-card">
        <p className="dsh-learning-blind-score" data-testid="blind-score">
          正确数：
          <strong data-testid="blind-correct-count">{result.correctCount}</strong> /{' '}
          {result.totalCount}
        </p>
        <p className="dsh-learning-hint">
          共 {result.totalCount} 题，答对 {result.correctCount} 题，答错 {result.incorrectCount} 题。
          盲测不改变复习问题、到期日、理解状态与复习记录。
        </p>
      </div>
      <section aria-labelledby="dsh-learning-blind-wrong-heading">
        <h3
          id="dsh-learning-blind-wrong-heading"
          className="dsh-learning-section-title"
        >
          回答错误的复习问题（错题）
        </h3>
        {result.incorrectQuestions.length === 0 ? (
          <p className="dsh-learning-empty" data-testid="blind-no-wrong">
            本次没有错题。
          </p>
        ) : (
          <ul className="dsh-learning-blind-wrong-list" data-testid="blind-wrong-list">
            {result.incorrectQuestions.map((item) => (
              <li
                key={item.questionId}
                className="dsh-learning-card dsh-learning-blind-wrong-item"
                data-testid={`blind-wrong-item-${item.questionId}`}
              >
                {item.question ?? '题目文本已不可用'}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** 盲测会话。未完成时只挂载当前问题面板。完成但尚未保存成功时显示本次结果。 */
export function BlindSessionView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const [pending, setPending] = useState(false);
  const session = state.blindSession;

  if (session === null) {
    return (
      <section className="dsh-learning-view dsh-learning-blind-session" data-testid="blind-session-view">
        <h2 className="dsh-learning-view-title">盲测</h2>
        <p className="dsh-learning-empty">当前没有进行中的盲测。</p>
        <div className="dsh-learning-editor-actions">
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-primary"
            onClick={() => actions.openBlindSelect()}
            data-testid="blind-open-select"
          >
            去盲测选题
          </button>
          <button
            type="button"
            className="dsh-learning-button"
            onClick={() => actions.showOverview()}
          >
            返回学习总览
          </button>
        </div>
      </section>
    );
  }

  if (session.completed) {
    const result = selectBlindSessionResult(state);
    const write = state.write;
    const saveWrite =
      write !== null && write.mutation.type === 'save-blind-test' ? write : null;
    let saveNote: string;
    if (saveWrite?.status === 'saving') {
      saveNote = '正在保存盲测结果，保存成功后才会显示为最近一次盲测。';
    } else if (saveWrite?.status === 'failed') {
      saveNote =
        '盲测结果保存失败，本次结果尚未成为最近一次。请在上方重试保存；关闭保存提示后可以退出并放弃本次结果。';
    } else if (saveWrite?.status === 'unknown') {
      saveNote =
        '盲测结果保存结果未知，请先在上方「查询确认」。确认前本次结果不会显示为最近一次。';
    } else {
      saveNote = '本次盲测结果尚未保存，不会成为最近一次；退出后结果将丢弃。';
    }
    const saveBusy = saveWrite !== null;
    return (
      <section
        className="dsh-learning-view dsh-learning-blind-session"
        data-testid="blind-session-view"
        data-completed="true"
      >
        <div className="dsh-learning-view-head">
          <p className="dsh-learning-eyebrow">盲测 · 本次结果</p>
          <h2 className="dsh-learning-view-title">盲测结果</h2>
          <p
            className="dsh-learning-hint"
            role={saveWrite?.status === 'failed' || saveWrite?.status === 'unknown' ? 'alert' : 'status'}
            data-testid="blind-local-save-note"
          >
            {saveNote}
          </p>
        </div>
        {result === null ? (
          <p className="dsh-learning-empty">无法读取本次盲测结果，请稍后重试。</p>
        ) : (
          <div data-testid="blind-local-result">
            <BlindResultContent result={result} />
          </div>
        )}
        <div className="dsh-learning-editor-actions">
          <button
            type="button"
            className="dsh-learning-button"
            disabled={saveBusy}
            onClick={() => actions.exitBlindTest()}
            data-testid="blind-exit"
          >
            退出盲测
          </button>
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-quiet"
            disabled={saveBusy}
            onClick={() => actions.showOverview()}
            data-testid="blind-back"
          >
            返回学习总览
          </button>
        </div>
      </section>
    );
  }

  const prompt = selectBlindSessionPrompt(state);
  if (prompt === null) {
    return (
      <section className="dsh-learning-view dsh-learning-blind-session" data-testid="blind-session-view">
        <h2 className="dsh-learning-view-title">盲测</h2>
        <p className="dsh-learning-empty">
          无法读取当前盲测题目，可能所选复习问题已经不存在。请退出后重新选题。
        </p>
        <div className="dsh-learning-editor-actions">
          <button
            type="button"
            className="dsh-learning-button"
            onClick={() => actions.exitBlindTest()}
            data-testid="blind-exit"
          >
            退出盲测
          </button>
        </div>
      </section>
    );
  }

  const answer = async (correct: boolean): Promise<void> => {
    if (pending) {
      return;
    }
    setPending(true);
    try {
      await actions.answerBlindQuestion(correct);
    } finally {
      setPending(false);
    }
  };

  return (
    <BlindPromptPanel
      prompt={prompt}
      pending={pending}
      onAnswer={(correct) => {
        void answer(correct);
      }}
      onExit={() => actions.exitBlindTest()}
    />
  );
}

/** 已保存的最近一次盲测结果。保存成功后才出现在这里。 */
export function BlindResultView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const result = selectLatestBlindResult(state);
  return (
    <section className="dsh-learning-view" data-testid="blind-result-view">
      <div className="dsh-learning-view-head">
        <h2 className="dsh-learning-view-title">最近一次盲测结果</h2>
        <p className="dsh-learning-view-lead">
          这里只展示最近一次已保存盲测的正确数与错题列表。未保存成功的结果不会显示为最近一次。
        </p>
      </div>
      {result === null ? (
        <div className="dsh-learning-empty-card" data-testid="blind-result-empty">
          <p>还没有已保存的盲测结果。</p>
          <p className="dsh-learning-hint">
            可以在左侧导航点击「开始盲测」，选择 3 至 5 道复习问题完成自评，保存后会在这里显示。
          </p>
          <div className="dsh-learning-editor-actions">
            <button
              type="button"
              className="dsh-learning-button dsh-learning-button-primary"
              onClick={() => actions.openBlindSelect()}
              data-testid="blind-result-open-select"
            >
              去盲测选题
            </button>
            <button
              type="button"
              className="dsh-learning-button"
              onClick={() => actions.showOverview()}
            >
              返回学习总览
            </button>
          </div>
        </div>
      ) : (
        <>
          {result.createdAt === null ? null : (
            <p className="dsh-learning-meta">
              完成时间：<time dateTime={result.createdAt}>{formatDateTime(result.createdAt)}</time>
            </p>
          )}
          <BlindResultContent result={result} />
          <div className="dsh-learning-editor-actions">
            <button
              type="button"
              className="dsh-learning-button dsh-learning-button-primary"
              onClick={() => actions.openBlindSelect()}
              data-testid="blind-again"
            >
              再测一次
            </button>
            <button
              type="button"
              className="dsh-learning-button"
              onClick={() => actions.showOverview()}
              data-testid="blind-result-back"
            >
              返回学习总览
            </button>
          </div>
        </>
      )}
    </section>
  );
}
