import {
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
} from 'react';
import type { LearningActions, LearningClientState } from '../contracts';

/**
 * 分类创建、重命名与删除确认。
 *
 * 名称非空校验由控制器完成，视图呈现 `topicDraft.error` 与 `renameTopicDraft.error`。
 * 删除采用行内确认，确认说明关联学习脉络会归入「未分类」，节点、回答与复习问题保留。
 * 重命名输入框与删除确认的取消按钮自动获得焦点。取消重命名或删除确认、重命名成功后，
 * 焦点回到该行的「重命名」或「删除」按钮；删除确认打开时 Escape 只取消确认，不穿透到
 * 抽屉等其他 Escape 行为。
 */
export function TopicManager({
  state,
  actions,
  writesBlocked,
}: {
  state: LearningClientState;
  actions: LearningActions;
  writesBlocked: boolean;
}): ReactElement {
  const topics = state.snapshot?.data.topics ?? [];
  const trees = state.snapshot?.data.trees ?? [];
  const createInputId = useId();
  const createErrorId = useId();
  const renameInputId = useId();
  const createError = state.topicDraft.error;
  const renameDraft = state.renameTopicDraft;
  const pendingFocusRef = useRef<{ kind: 'rename' | 'delete'; topicId: string } | null>(null);
  const renameButtonsRef = useRef(new Map<string, HTMLButtonElement>());
  const deleteButtonsRef = useRef(new Map<string, HTMLButtonElement>());

  const rememberButton = (
    map: Map<string, HTMLButtonElement>,
    topicId: string,
    element: HTMLButtonElement | null,
  ): void => {
    if (element === null) {
      map.delete(topicId);
    } else {
      map.set(topicId, element);
    }
  };

  // 行内操作会重渲染该行或整张列表，等目标按钮重新出现并可用后再恢复焦点。
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (pending === null) {
      return;
    }
    const button =
      pending.kind === 'rename'
        ? renameButtonsRef.current.get(pending.topicId)
        : deleteButtonsRef.current.get(pending.topicId);
    if (button === undefined || button.disabled || !button.isConnected) {
      return;
    }
    pendingFocusRef.current = null;
    button.focus();
  });

  // 删除确认的 Escape 在捕获阶段处理，阻止目录抽屉等外层 Escape 行为。
  const deleteConfirmId = state.deleteTopicConfirmId;
  useEffect(() => {
    if (deleteConfirmId === null) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return;
      }
      if (document.querySelector('[data-testid="import-dialog"]') !== null) {
        return;
      }
      if (document.querySelector('[data-testid="rename-topic-input"]') !== null) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      pendingFocusRef.current = { kind: 'delete', topicId: deleteConfirmId };
      actions.cancelDeleteTopic();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [deleteConfirmId, actions]);

  const treeCountByTopic = new Map<string, number>();
  for (const tree of trees) {
    if (tree.topicId !== null) {
      treeCountByTopic.set(tree.topicId, (treeCountByTopic.get(tree.topicId) ?? 0) + 1);
    }
  }

  const submitCreate = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (writesBlocked) {
      return;
    }
    void actions.createTopic();
  };

  const submitRename = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (writesBlocked || renameDraft === null) {
      return;
    }
    pendingFocusRef.current = { kind: 'rename', topicId: renameDraft.topicId };
    void actions.renameTopic();
  };

  const cancelRenameOnEscape = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Escape' || writesBlocked || renameDraft === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    pendingFocusRef.current = { kind: 'rename', topicId: renameDraft.topicId };
    actions.cancelRenameTopic();
  };

  return (
    <div className="dsh-learning-topic-manager" data-testid="topic-manager">
      <form className="dsh-learning-topic-create" onSubmit={submitCreate} aria-label="创建分类">
        <label className="dsh-learning-field-label" htmlFor={createInputId}>
          新分类名称
        </label>
        <div className="dsh-learning-inline-row">
          <input
            id={createInputId}
            className="dsh-learning-input"
            type="text"
            value={state.topicDraft.name}
            placeholder="例如：网络基础"
            autoComplete="off"
            disabled={writesBlocked}
            aria-invalid={createError !== null}
            aria-describedby={createError === null ? undefined : createErrorId}
            data-testid="topic-name-input"
            onChange={(event) => actions.setTopicNameDraft(event.target.value)}
          />
          <button
            type="submit"
            className="dsh-learning-button dsh-learning-button-primary"
            disabled={writesBlocked}
            data-testid="topic-create-button"
          >
            创建分类
          </button>
        </div>
        {createError === null ? null : (
          <p
            id={createErrorId}
            className="dsh-learning-error-text"
            role="alert"
            data-testid="topic-create-error"
          >
            {createError}
          </p>
        )}
      </form>

      {topics.length === 0 ? (
        <p className="dsh-learning-empty dsh-learning-empty-small" data-testid="topic-empty">
          还没有分类。
        </p>
      ) : (
        <ul className="dsh-learning-topic-list" data-testid="topic-list">
          {topics.map((topic) => {
            const renaming = renameDraft !== null && renameDraft.topicId === topic.id;
            const confirmingDelete = state.deleteTopicConfirmId === topic.id;
            const treeCount = treeCountByTopic.get(topic.id) ?? 0;
            return (
              <li
                key={topic.id}
                className={`dsh-learning-topic-item${
                  renaming ? ' dsh-learning-topic-item-editing' : ''
                }`}
                data-testid={`topic-item-${topic.id}`}
              >
                {renaming && renameDraft !== null ? (
                  <form
                    className="dsh-learning-topic-rename"
                    onSubmit={submitRename}
                    aria-label={`重命名分类：${topic.name}`}
                  >
                    <label className="dsh-learning-field-label" htmlFor={renameInputId}>
                      重命名分类
                    </label>
                    <div className="dsh-learning-inline-row">
                      <input
                        id={renameInputId}
                        className="dsh-learning-input"
                        type="text"
                        value={renameDraft.name}
                        autoComplete="off"
                        autoFocus
                        disabled={writesBlocked}
                        aria-invalid={renameDraft.error !== null}
                        aria-describedby={
                          renameDraft.error === null ? undefined : `${renameInputId}-error`
                        }
                        data-testid="rename-topic-input"
                        onChange={(event) => actions.setRenameTopicName(event.target.value)}
                        onKeyDown={cancelRenameOnEscape}
                      />
                      <button
                        type="submit"
                        className="dsh-learning-button dsh-learning-button-primary"
                        disabled={writesBlocked}
                        data-testid="rename-topic-save"
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        className="dsh-learning-button dsh-learning-button-quiet"
                        disabled={writesBlocked}
                        onClick={() => {
                          if (writesBlocked) {
                            return;
                          }
                          pendingFocusRef.current = {
                            kind: 'rename',
                            topicId: topic.id,
                          };
                          actions.cancelRenameTopic();
                        }}
                        data-testid="rename-topic-cancel"
                      >
                        取消
                      </button>
                    </div>
                    {renameDraft.error === null ? null : (
                      <p
                        id={`${renameInputId}-error`}
                        className="dsh-learning-error-text"
                        role="alert"
                        data-testid="rename-topic-error"
                      >
                        {renameDraft.error}
                      </p>
                    )}
                  </form>
                ) : (
                  <div className="dsh-learning-topic-row">
                    <span className="dsh-learning-topic-name">{topic.name}</span>
                    <span className="dsh-learning-topic-tree-count">
                      {treeCount} 条学习脉络
                    </span>
                    <button
                      ref={(element) =>
                        rememberButton(renameButtonsRef.current, topic.id, element)
                      }
                      type="button"
                      className="dsh-learning-button dsh-learning-button-small dsh-learning-topic-action"
                      aria-label={`重命名分类：${topic.name}`}
                      disabled={writesBlocked}
                      onClick={() => actions.beginRenameTopic(topic.id)}
                      data-testid={`topic-rename-button-${topic.id}`}
                    >
                      重命名
                    </button>
                    <button
                      ref={(element) =>
                        rememberButton(deleteButtonsRef.current, topic.id, element)
                      }
                      type="button"
                      className="dsh-learning-button dsh-learning-button-small dsh-learning-topic-action"
                      aria-label={`删除分类：${topic.name}`}
                      disabled={writesBlocked}
                      onClick={() => actions.requestDeleteTopic(topic.id)}
                      data-testid={`topic-delete-button-${topic.id}`}
                    >
                      删除
                    </button>
                  </div>
                )}
                {confirmingDelete ? (
                  <div
                    className="dsh-learning-delete-confirm"
                    role="group"
                    aria-label={`删除分类确认：${topic.name}`}
                    data-testid="delete-topic-confirm"
                  >
                    <p>
                      确认删除分类「{topic.name}」？关联学习脉络将归入「未分类」，节点、回答与复习问题保留。
                      此操作不可撤销。
                    </p>
                    <div className="dsh-learning-inline-row">
                      <button
                        type="button"
                        className="dsh-learning-button"
                        disabled={writesBlocked}
                        autoFocus
                        onClick={() => {
                          if (writesBlocked) {
                            return;
                          }
                          pendingFocusRef.current = {
                            kind: 'delete',
                            topicId: topic.id,
                          };
                          actions.cancelDeleteTopic();
                        }}
                        data-testid="delete-topic-cancel-button"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="dsh-learning-button dsh-learning-button-danger"
                        disabled={writesBlocked}
                        onClick={() => void actions.confirmDeleteTopic()}
                        data-testid="delete-topic-confirm-button"
                      >
                        确认删除
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default TopicManager;
