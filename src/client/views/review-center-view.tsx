import { useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import {
  selectDueQuestions,
  selectReviewQueue,
  selectReviewRecords,
  type LearningActions,
  type LearningClientState,
} from '../contracts';
import type { ReviewQuestion, ReviewRecord } from '../../shared/pure';
import { getReviewTopicName } from './derive';
import { ChevronRightIcon } from './icons';
import { InfoTip } from './info-tip';
import { dueStatusLabel, RATING_LABELS } from './labels';

type ReviewTab = 'due' | 'all';

const DUE_TAB_ID = 'dsh-learning-review-tab-due';
const ALL_TAB_ID = 'dsh-learning-review-tab-all';
const DUE_PANEL_ID = 'dsh-learning-review-panel-due';
const ALL_PANEL_ID = 'dsh-learning-review-panel-all';

function previousRecordNote(record: ReviewRecord): string | null {
  const parts: string[] = [];
  if (record.previousDueOn !== record.reviewedOn) {
    parts.push(`上次到期 ${record.previousDueOn}`);
  }
  if (record.previousIntervalDays !== record.intervalDays) {
    parts.push(`上次间隔 ${record.previousIntervalDays} 天`);
  }
  return parts.length === 0 ? null : `（${parts.join('，')}）`;
}

/**
 * 复习页。
 *
 * 到期复习与全部复习问题使用同级 tabs，默认显示到期；两个面板都保留在 DOM 中，非活动
 * 面板使用 `hidden`。列表只显示问题、到期状态、分类与间隔等非答案信息；参考答案、
 * 解释、图示与来源节点只在复习会话提交作答后显示。复习记录位于全部复习问题条目内。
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
  const dueIds = new Set(due.map((question) => question.id));
  const [tab, setTab] = useState<ReviewTab>('due');
  const dueTabRef = useRef<HTMLButtonElement | null>(null);
  const allTabRef = useRef<HTMLButtonElement | null>(null);

  const topicOf = (question: ReviewQuestion): string =>
    data === undefined ? '未分类' : (getReviewTopicName(data, question) ?? '未分类');

  const selectTab = (next: ReviewTab, moveFocus: boolean = false): void => {
    setTab(next);
    if (moveFocus) {
      (next === 'due' ? dueTabRef : allTabRef).current?.focus();
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    let next: ReviewTab | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = tab === 'due' ? 'all' : 'due';
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = tab === 'due' ? 'all' : 'due';
    } else if (event.key === 'Home') {
      next = 'due';
    } else if (event.key === 'End') {
      next = 'all';
    }
    if (next === null) {
      return;
    }
    event.preventDefault();
    selectTab(next, true);
  };

  return (
    <section className="dsh-learning-view dsh-learning-review-center" data-testid="review-center-view">
      <div className="dsh-learning-page-head">
        <div className="dsh-learning-heading-row">
          <h2 className="dsh-learning-view-title">复习</h2>
          <InfoTip
            label="复习说明"
            title="复习说明"
            triggerTestId="review-center-info-button"
            panelTestId="review-center-info-panel"
          >
            <p className="dsh-learning-info-text">
              先回忆再评分：独立回忆并作答，再查看参考答案、解释与图示，最后选择评分。
            </p>
            <p className="dsh-learning-info-text">
              到期复习是今天到期的复习问题；全部复习问题包含所有已保存的复习问题，不受到期日影响。
            </p>
          </InfoTip>
        </div>
      </div>

      <div
        className="dsh-learning-review-tabs"
        role="tablist"
        aria-label="复习列表"
        data-testid="review-tabs"
      >
        <button
          ref={dueTabRef}
          type="button"
          role="tab"
          id={DUE_TAB_ID}
          className="dsh-learning-review-tab"
          aria-selected={tab === 'due'}
          aria-controls={DUE_PANEL_ID}
          tabIndex={tab === 'due' ? 0 : -1}
          onClick={() => selectTab('due')}
          onKeyDown={handleTabKeyDown}
          data-testid="review-tab-due"
        >
          <span>到期复习</span>
          <span className="dsh-learning-review-tab-count" data-testid="review-tab-due-count">
            {due.length}
          </span>
        </button>
        <button
          ref={allTabRef}
          type="button"
          role="tab"
          id={ALL_TAB_ID}
          className="dsh-learning-review-tab"
          aria-selected={tab === 'all'}
          aria-controls={ALL_PANEL_ID}
          tabIndex={tab === 'all' ? 0 : -1}
          onClick={() => selectTab('all')}
          onKeyDown={handleTabKeyDown}
          data-testid="review-tab-all"
        >
          <span>全部复习问题</span>
          <span className="dsh-learning-review-tab-count" data-testid="review-tab-all-count">
            {queue.length}
          </span>
        </button>
      </div>

      <section
        role="tabpanel"
        id={DUE_PANEL_ID}
        aria-labelledby={DUE_TAB_ID}
        className="dsh-learning-review-panel"
        data-testid="due-section"
        hidden={tab !== 'due'}
      >
        <div className="dsh-learning-review-panel-meta">
          <p className="dsh-learning-hint" data-testid="due-today">
            今日：{today || '—'}
          </p>
        </div>
        {due.length === 0 ? (
          <div className="dsh-learning-empty-card dsh-learning-review-empty">
            <p className="dsh-learning-empty" data-testid="due-empty">
              今天没有到期的复习问题。
            </p>
            {queue.length > 0 ? (
              <button
                type="button"
                className="dsh-learning-button dsh-learning-button-quiet"
                onClick={() => selectTab('all', true)}
                data-testid="due-view-all"
              >
                查看全部复习问题
              </button>
            ) : null}
          </div>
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
                  <span className="dsh-learning-due-question">{question.question}</span>
                  <span className="dsh-learning-meta">
                    分类：{topicOf(question)} · 到期日：{question.dueOn} ·{' '}
                    {dueStatusLabel(question.dueOn, today)}
                  </span>
                  <ChevronRightIcon className="dsh-learning-due-arrow" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        role="tabpanel"
        id={ALL_PANEL_ID}
        aria-labelledby={ALL_TAB_ID}
        className="dsh-learning-review-panel"
        data-testid="queue-section"
        hidden={tab !== 'all'}
      >
        {queue.length === 0 ? (
          <div className="dsh-learning-empty-card dsh-learning-review-empty">
            <p className="dsh-learning-empty" data-testid="queue-empty">
              还没有复习问题。
            </p>
          </div>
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
                    分类：{topicOf(question)} · 到期日：{question.dueOn} ·{' '}
                    {dueStatusLabel(question.dueOn, today)} · 当前间隔：{question.intervalDays} 天
                    {question.lastRating === null
                      ? ''
                      : ` · 上次评分：${RATING_LABELS[question.lastRating]}`}
                  </p>
                  {records.length === 0 ? (
                    <p
                      className="dsh-learning-hint"
                      data-testid={`review-records-empty-${question.id}`}
                    >
                      暂无复习记录
                    </p>
                  ) : (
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
                      <ol className="dsh-learning-review-record-list">
                        {records.map((record) => {
                          const previousNote = previousRecordNote(record);
                          return (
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
                              {previousNote === null ? null : (
                                <span className="dsh-learning-meta">{previousNote}</span>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </section>
  );
}

export default ReviewCenterView;
