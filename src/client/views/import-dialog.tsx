import { useEffect, useId, useRef, type ReactElement } from 'react';
import type { LearningActions, LearningClientState } from '../contracts';
import { CloseIcon } from './icons';
import { importErrorGuidance } from './labels';

/**
 * 导入确认弹窗。
 *
 * 弹窗展示控制器锁定的数据版本与摘要。打开期间的后台刷新不会改变这里的基准。
 * 取消、关闭与 Escape 只关闭弹窗，不发送导入请求。确认说明明确列出会被清除的
 * 未保存草稿与进行中的生成。
 */
export function ImportDialog({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement | null {
  const confirmation = state.importConfirm;
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const importingRef = useRef<boolean>(state.importing);
  importingRef.current = state.importing;

  useEffect(() => {
    if (confirmation === null) {
      return;
    }
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!importingRef.current) {
          actions.cancelImport();
        }
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const dialog = dialogRef.current;
      if (dialog === null) {
        return;
      }
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null || element === document.activeElement);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) {
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || active === dialog || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previous !== null && previous.isConnected) {
        previous.focus();
      }
    };
  }, [confirmation, actions]);

  if (confirmation === null) {
    return null;
  }

  const importing = state.importing;
  const error = state.importError;
  const unknown = error?.unknownOutcome === true;
  const verification = confirmation.verification;
  const summary = confirmation.summary;

  return (
    <div
      className="dsh-learning-dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !importing) {
          actions.cancelImport();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="dsh-learning-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={importing}
        tabIndex={-1}
        data-testid="import-dialog"
      >
        <div className="dsh-learning-dialog-head">
          <h2 id={titleId} className="dsh-learning-dialog-title">
            {confirmation.reconfirmed ? '重新确认导入学习数据' : '确认导入学习数据'}
          </h2>
          <button
            type="button"
            className="dsh-learning-dialog-close"
            aria-label="关闭导入确认"
            disabled={importing}
            onClick={() => actions.cancelImport()}
            data-testid="import-close-button"
          >
            <CloseIcon />
          </button>
        </div>

        <p id={descriptionId} className="dsh-learning-dialog-warning">
          导入将替换当前全部学习数据，包括主题、追问树、节点、回答版本、图示、复述记录、复习问题与盲测记录。
          当前未保存的草稿、编辑器中的内容与进行中的生成会在导入成功后清除，旧复习会话与旧盲测会话也会清空。
          此操作不可撤销。
        </p>

        {confirmation.notice === null ? null : (
          <p className="dsh-learning-dialog-notice" role="alert" data-testid="import-notice">
            {confirmation.notice}
          </p>
        )}

        <section className="dsh-learning-dialog-summary" aria-label="锁定的待替换数据摘要">
          <h3>锁定时的当前数据</h3>
          <p className="dsh-learning-dialog-file">
            所选文件：
            <strong data-testid="import-file-name">
              {confirmation.fileName ?? '未命名 ZIP 文件'}
            </strong>
          </p>
          <p data-testid="import-summary" className="dsh-learning-dialog-digest">
            {summary.text}
          </p>
          <dl className="dsh-learning-summary-grid">
            <div>
              <dt>数据版本</dt>
              <dd data-testid="import-expected-revision">{confirmation.expectedRevision}</dd>
            </div>
            <div>
              <dt>今日</dt>
              <dd>{summary.today}</dd>
            </div>
            <div>
              <dt>主题</dt>
              <dd>{summary.topicCount}</dd>
            </div>
            <div>
              <dt>追问树</dt>
              <dd>{summary.treeCount}</dd>
            </div>
            <div>
              <dt>节点</dt>
              <dd>{summary.nodeCount}</dd>
            </div>
            <div>
              <dt>复习问题</dt>
              <dd>{summary.reviewQuestionCount}</dd>
            </div>
            <div>
              <dt>到期复习</dt>
              <dd>{summary.dueCount}</dd>
            </div>
            <div>
              <dt>盲测记录</dt>
              <dd>{summary.blindTestCount}</dd>
            </div>
          </dl>
          {confirmation.reconfirmed ? (
            <p className="dsh-learning-hint">
              已按冲突后的最新刷新重新确认版本与摘要。
            </p>
          ) : (
            <p className="dsh-learning-hint">
              摘要与数据版本在弹窗打开时锁定，后台刷新不会改变此基准。
            </p>
          )}
        </section>

        {error === null ? null : (
          <div className="dsh-learning-dialog-error" role="alert" data-testid="import-dialog-error">
            <p>{error.message}</p>
            <p className="dsh-learning-hint">{importErrorGuidance(error)}</p>
            {unknown ? (
              <p className="dsh-learning-hint" data-testid="import-retry-hint">
                再次点击「确认导入」会沿用同一请求标识与锁定版本重试；若上一次导入已经生效，不会重复写入。
              </p>
            ) : null}
          </div>
        )}

        {verification === null ? null : (
          <section
            className="dsh-learning-dialog-summary"
            aria-label="查询确认后的最新数据"
            data-testid="import-verification"
          >
            <h3>查询确认后的最新数据</h3>
            <p data-testid="import-verification-summary" className="dsh-learning-dialog-digest">
              {verification.summary.text}
            </p>
            <p className="dsh-learning-hint" data-testid="import-verification-hint">
              {verification.outcome === 'unchanged'
                ? '学习数据仍为锁定版本，本次导入尚未生效。可再次确认导入，沿用同一请求标识重试。'
                : '学习数据版本或内容已有更新。若这就是所选归档的内容，说明导入已经生效，请取消导入；若不能确定，也可再次确认导入，同一请求标识不会重复写入。'}
            </p>
          </section>
        )}

        {importing ? (
          <p className="dsh-learning-dialog-progress" role="status" data-testid="import-progress">
            正在导入学习数据，请稍候…
          </p>
        ) : null}

        <div className="dsh-learning-dialog-actions">
          {unknown && !importing ? (
            <button
              type="button"
              className="dsh-learning-button"
              onClick={() => void actions.checkImportOutcome()}
              data-testid="import-check-button"
            >
              查询确认
            </button>
          ) : null}
          <button
            ref={cancelRef}
            type="button"
            className="dsh-learning-button"
            disabled={importing}
            onClick={() => actions.cancelImport()}
            data-testid="import-cancel-button"
          >
            取消导入
          </button>
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-danger"
            disabled={importing}
            onClick={() => void actions.confirmImport()}
            data-testid="import-confirm-button"
          >
            {importing ? '正在导入…' : '确认导入'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ImportDialog;
