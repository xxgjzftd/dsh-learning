import type { ReactElement } from 'react';
import {
  selectDueQuestions,
  selectLatestBlindResult,
  selectReviewQueue,
  selectReviewRecords,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import type { ReviewQuestion } from '../../shared/pure';
import { getReviewTopicName } from './derive';
import { dueStatusLabel, RATING_LABELS } from './labels';

/**
 * 复习中心。
 *
 * 到期列表与完整复习队列只显示问题、到期状态、主题与间隔等非答案信息。参考答案、
 * 解释、图示与来源节点只在到期复习会话提交作答后显示。复习记录位于队列条目内，
 * 按追加顺序展示每次评分、复习日、下次到期与间隔。
 */
export function ReviewCenterView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const data = state.snapshot?.data;
  const today = state.snapshot?.today ?? '';
  const due = selectDueQuestions(state);
  const queue = selectReviewQueue(state);
  const latestBlind = selectLatestBlindResult(state);
  const dueIds = new Set(due.map((question) => question.id));

  const topicOf = (question: ReviewQuestion): string =>
    data === undefined ? '未归类' : (getReviewTopicName(data, question) ?? '未归类');

  return (
    <section className="dsh-learning-view" data-testid="review-center-view">
      <div className="dsh-learning-view-head">
        <h2 className="dsh-learning-view-title">复习中心</h2>
        <p className="dsh-learning-view-lead">
          先独立回忆并作答，再查看参考答案、解释、图示与来源节点，最后选择三档评分安排下一次复习。
          到期列表与复习队列都只显示问题与到期信息。
        </p>
      </div>

      <section
        className="dsh-learning-review-section"
        aria-labelledby="dsh-learning-due-heading"
        data-testid="due-section"
      >
        <div className="dsh-learning-section-head">
          <h3 id="dsh-learning-due-heading" className="dsh-learning-section-title">
            到期复习 <span className="dsh-learning-count-badge">{due.length}</span>
          </h3>
          <p className="dsh-learning-hint" data-testid="due-today">
            今日：{today || '—'}
          </p>
        </div>
        {due.length === 0 ? (
          <p className="dsh-learning-empty" data-testid="due-empty">
            今天没有到期的复习问题。
            {queue.length > 0
              ? ' 未到期的复习问题会在到期日当天出现在这里。'
              : ' 可以先把已理解的节点转为复习问题。'}
          </p>
        ) : (
          <ul className="dsh-learning-due-list" data-testid="due-list">
            {due.map((question) => (
              <li
                key={question.id}
                className="dsh-learning-card dsh-learning-due-item"
                data-testid={`due-item-${question.id}`}
              >
                <button
                  type="button"
                  className="dsh-learning-due-open"
                  title="开始复习"
                  onClick={() => actions.openReviewQuestion(question.id)}
                  data-testid={`due-open-${question.id}`}
                >
                  {question.question}
                </button>
                <p className="dsh-learning-meta">
                  到期日：{question.dueOn} · {dueStatusLabel(question.dueOn, today)} · 主题：
                  {topicOf(question)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        className="dsh-learning-review-section"
        aria-labelledby="dsh-learning-queue-heading"
        data-testid="queue-section"
      >
        <div className="dsh-learning-section-head">
          <h3 id="dsh-learning-queue-heading" className="dsh-learning-section-title">
            复习队列 <span className="dsh-learning-count-badge">{queue.length}</span>
          </h3>
          <p className="dsh-learning-hint">
            全部已保存的复习问题，不受主题筛选与到期日影响。展开「复习记录」查看评分与下次到期日。
          </p>
        </div>
        {queue.length === 0 ? (
          <p className="dsh-learning-empty" data-testid="queue-empty">
            复习队列为空。打开一个已有回答的节点，点击「转为复习问题」，确认后问题会加入这里。
          </p>
        ) : (
          <ol className="dsh-learning-review-queue" data-testid="review-queue">
            {queue.map((question) => {
              const records = selectReviewRecords(state, question.id);
              const dueNow = dueIds.has(question.id);
              return (
                <li
                  key={question.id}
                  className="dsh-learning-card dsh-learning-queue-item"
                  data-testid={`queue-item-${question.id}`}
                  data-due={dueNow ? 'true' : undefined}
                >
                  <p className="dsh-learning-queue-question">{question.question}</p>
                  <p className="dsh-learning-meta">
                    到期日：{question.dueOn} · {dueStatusLabel(question.dueOn, today)} · 主题：
                    {topicOf(question)} · 当前间隔：{question.intervalDays} 天
                    {question.lastRating === null
                      ? ''
                      : ` · 上次评分：${RATING_LABELS[question.lastRating]}`}
                  </p>
                  <details
                    className="dsh-learning-review-records"
                    data-testid={`review-records-${question.id}`}
                  >
                    <summary
                      className="dsh-learning-review-records-summary"
                      data-testid={`review-records-summary-${question.id}`}
                    >
                      复习记录（{records.length}）
                    </summary>
                    {records.length === 0 ? (
                      <p className="dsh-learning-hint">
                        暂无评分记录。初始到期日为 {question.dueOn}，间隔 {question.intervalDays} 天。
                      </p>
                    ) : (
                      <ol className="dsh-learning-review-record-list">
                        {records.map((record) => (
                          <li
                            key={record.id}
                            className="dsh-learning-review-record"
                            data-testid={`review-record-${record.id}`}
                          >
                            <span className="dsh-learning-badge dsh-learning-badge-muted">
                              {RATING_LABELS[record.rating]}
                            </span>
                            <span>
                              复习日：<time dateTime={record.reviewedOn}>{record.reviewedOn}</time>
                            </span>
                            <span>下次到期：{record.dueOn}</span>
                            <span>间隔：{record.intervalDays} 天</span>
                            <span className="dsh-learning-meta">
                              （上次到期 {record.previousDueOn}，上次间隔{' '}
                              {record.previousIntervalDays} 天）
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </details>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section
        className="dsh-learning-review-section dsh-learning-review-blind"
        aria-labelledby="dsh-learning-review-blind-heading"
        data-testid="review-blind-info"
      >
        <h3 id="dsh-learning-review-blind-heading" className="dsh-learning-section-title">
          盲测
        </h3>
        <p className="dsh-learning-hint">
          盲测从全部复习问题中选择 3 至 5 道，只显示题目与进度，不显示参考答案、解释、图示、来源节点与 AI 提示。
        </p>
        <p data-testid="review-blind-summary">
          {latestBlind === null
            ? '还没有已保存的盲测结果。可以从导航点击「开始盲测」。'
            : `最近一次盲测：正确 ${latestBlind.correctCount} / ${latestBlind.totalCount}，错题 ${latestBlind.incorrectCount} 道。可以从导航查看「最近盲测结果」或「开始盲测」。`}
        </p>
      </section>
    </section>
  );
}

export default ReviewCenterView;
