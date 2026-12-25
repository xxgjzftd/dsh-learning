import { useId, useState, type ReactElement } from 'react';
import {
  selectBlindCandidates,
  selectBlindSessionPrompt,
  selectBlindSessionResult,
  selectBlindResults,
  type BlindPromptView,
  type BlindResultView,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import { InfoTip } from './info-tip';
import { formatDateTime } from './labels';

/**
 * 盲测视图。
 *
 * 盲测选题与记录只显示问题、到期状态、分类与正确数量等非答案信息。盲测会话使用
 * 专注布局：页面只挂载 `BlindPromptPanel`，它只接收当前问题、进度与两个自评动作，
 * 不接收参考答案、解释、图示、来源节点、其他题目或 AI 提示。
 */

/** 盲测选题。候选来自全部复习问题，包含未到期问题，不受分类筛选影响。 */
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
  const canStart = candidates.length > 0 && count >= 3 && count <= 5;
  const selectionText = `已选择 ${count} 道复习问题，须选择 3 至 5 道。`;

  return (
    <section className="dsh-learning-view" data-testid="blind-select-view">
      <div className="dsh-learning-page-head">
        <h2 id={headingId} className="dsh-learning-view-title">
          选择盲测复习问题
        </h2>
        <button
          type="button"
          className="dsh-learning-text-link"
          onClick={() => actions.openBlindResult()}
          data-testid="blind-select-records"
        >
          盲测记录
        </button>
      </div>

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
          <p>还没有可用于盲测的复习问题。</p>
        </div>
      ) : (
        <ul className="dsh-learning-blind-candidates" data-testid="blind-select-list">
          {candidates.map((candidate) => {
            const checked = selectedSet.has(candidate.questionId);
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
                    disabled={atLimit && !checked}
                    aria-label={candidate.question}
                    data-testid={`blind-checkbox-${candidate.questionId}`}
                    onChange={() => actions.toggleBlindQuestion(candidate.questionId)}
                  />
                  <span className="dsh-learning-blind-question">{candidate.question}</span>
                </label>
                <p className="dsh-learning-meta">
                  到期日：{candidate.dueOn} · {candidate.due ? '已到期' : '未到期'} · 分类：
                  {candidate.topicName ?? '未分类'}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <div className="dsh-learning-blind-select-bar" data-testid="blind-select-bar">
        {candidates.length === 0 ? null : (
          <div className="dsh-learning-blind-select-status">
            <p
              className="dsh-learning-selection-count"
              role="status"
              aria-live="polite"
              data-testid="blind-selection-count"
            >
              {selectionText}
            </p>
            {atLimit ? (
              <p className="dsh-learning-hint" data-testid="blind-limit-hint">
                已选满 5 道复习问题。取消一道后才能加入。
              </p>
            ) : null}
            {candidates.length < 3 ? (
              <p className="dsh-learning-hint" data-testid="blind-shortage-hint">
                当前只有 {candidates.length} 道复习问题，至少需要 3 道才能开始盲测。
              </p>
            ) : null}
          </div>
        )}
        <div className="dsh-learning-editor-actions dsh-learning-blind-select-actions">
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-primary"
            disabled={!canStart}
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
      </div>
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
        <div
          className="dsh-learning-blind-answer-actions"
          role="group"
          aria-label="自评当前题目"
        >
          <button
            type="button"
            className="dsh-learning-button dsh-learning-blind-answer"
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
            title="退出后不保存本次自测，返回盲测选题"
            onClick={onExit}
            data-testid="blind-exit"
          >
            退出盲测
          </button>
          <span className="dsh-learning-hint dsh-learning-blind-exit-note">
            退出后不保存本次自测，返回盲测选题。
          </span>
        </div>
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
      </div>
      <section aria-labelledby="dsh-learning-blind-wrong-heading">
        <h3
          id="dsh-learning-blind-wrong-heading"
          className="dsh-learning-section-title"
        >
          错题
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
            开始盲测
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
      saveNote = '正在保存盲测结果，保存成功后才会出现在盲测记录中。';
    } else if (saveWrite?.status === 'failed') {
      saveNote =
        '盲测结果保存失败，本次结果尚未出现在盲测记录中。请在上方重试保存；关闭保存提示后可以退出并放弃本次结果。';
    } else if (saveWrite?.status === 'unknown') {
      saveNote =
        '盲测结果保存结果未知，请先在上方「查询确认」。确认前本次结果不会出现在盲测记录中。';
    } else {
      saveNote = '本次盲测结果尚未保存，不会出现在盲测记录中；退出后结果将丢弃。';
    }
    const saveBusy = saveWrite !== null;
    return (
      <section
        className="dsh-learning-view dsh-learning-blind-session"
        data-testid="blind-session-view"
        data-completed="true"
      >
        <div className="dsh-learning-view-head">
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
            title="退出后不保存尚未写入的盲测结果"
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

/** 一条较早的已保存盲测记录：时间、正确数与错题。 */
function BlindHistoryItem({ result }: { result: BlindResultView }): ReactElement {
  const id = result.blindTestId ?? 'unknown';
  const wrongText =
    result.incorrectQuestions.length === 0
      ? '无'
      : result.incorrectQuestions
          .map((item) => item.question ?? '题目文本已不可用')
          .join('；');
  return (
    <li
      className="dsh-learning-card dsh-learning-blind-history-item"
      data-testid={`blind-history-item-${id}`}
    >
      <div className="dsh-learning-blind-history-meta">
        <span className="dsh-learning-badge dsh-learning-badge-muted">历史</span>
        {result.createdAt === null ? null : (
          <span>
            完成时间：
            <time dateTime={result.createdAt}>{formatDateTime(result.createdAt)}</time>
          </span>
        )}
      </div>
      <p
        className="dsh-learning-blind-history-score"
        data-testid={`blind-history-score-${id}`}
      >
        正确数：
        <strong data-testid={`blind-history-correct-${id}`}>{result.correctCount}</strong> /{' '}
        {result.totalCount}
      </p>
      <p
        className="dsh-learning-blind-history-wrong"
        data-testid={`blind-history-wrong-${id}`}
      >
        错题：{wrongText}
      </p>
    </li>
  );
}

/** 盲测记录页：最近一次突出显示，其余已保存记录按完成时间倒序列在历史区。 */
export function BlindResultView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const results = selectBlindResults(state);
  const result = results[0] ?? null;
  const history = results.slice(1);
  return (
    <section className="dsh-learning-view" data-testid="blind-result-view">
      <div className="dsh-learning-page-head">
        <div className="dsh-learning-heading-row">
          <h2 className="dsh-learning-view-title">盲测记录</h2>
          <InfoTip
            label="盲测记录说明"
            title="盲测记录说明"
            triggerTestId="blind-result-info-button"
            panelTestId="blind-result-info-panel"
          >
            <p className="dsh-learning-info-text">
              这里列出全部已保存的盲测记录：最近一次显示在上方，其余按完成时间倒序列在历史记录中；每条包含完成时间、正确数与错题。盲测不改变复习问题、到期日、理解状态与复习记录。
            </p>
          </InfoTip>
        </div>
      </div>
      {result === null ? (
        <div className="dsh-learning-empty-card" data-testid="blind-result-empty">
          <p>还没有盲测记录。</p>
          <div className="dsh-learning-editor-actions">
            <button
              type="button"
              className="dsh-learning-button dsh-learning-button-primary"
              onClick={() => actions.openBlindSelect()}
              data-testid="blind-result-open-select"
            >
              开始盲测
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
          <p className="dsh-learning-meta dsh-learning-blind-latest-meta">
            <span className="dsh-learning-badge dsh-learning-badge-muted">最近一次</span>
            {result.createdAt === null ? null : (
              <span>
                完成时间：
                <time dateTime={result.createdAt}>{formatDateTime(result.createdAt)}</time>
              </span>
            )}
          </p>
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
          {history.length > 0 ? (
            <section
              className="dsh-learning-blind-history"
              aria-labelledby="dsh-learning-blind-history-heading"
              data-testid="blind-history"
            >
              <h3
                id="dsh-learning-blind-history-heading"
                className="dsh-learning-section-title"
              >
                历史记录
              </h3>
              <ul className="dsh-learning-blind-history-list" data-testid="blind-history-list">
                {history.map((item) => (
                  <BlindHistoryItem
                    key={item.blindTestId ?? `${item.createdAt ?? 'unknown'}-${item.totalCount}`}
                    result={item}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </section>
  );
}
