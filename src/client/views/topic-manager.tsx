import { useId, type FormEvent, type ReactElement } from 'react';
import type { LearningActions, LearningClientState } from '../contracts';

/**
 * 主题创建、重命名与删除确认。
 *
 * 名称非空校验由控制器完成，视图呈现 `topicDraft.error` 与 `renameTopicDraft.error`。
 * 删除采用行内确认，确认说明关联追问树会归入「未归类」，节点与复习问题保留。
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
  const createInputId = useId();
  const createErrorId = useId();
  const renameInputId = useId();
  const createError = state.topicDraft.error;
  const renameDraft = state.renameTopicDraft;

  const submitCreate = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (writesBlocked) {
      return;
    }
    void actions.createTopic();
  };

  const submitRename = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (writesBlocked) {
      return;
    }
    void actions.renameTopic();
  };

  return (
    <div className="dsh-learning-topic-manager" data-testid="topic-manager">
      <form className="dsh-learning-topic-create" onSubmit={submitCreate} aria-label="创建主题">
        <label className="dsh-learning-field-label" htmlFor={createInputId}>
          新主题名称
        </label>
        <div className="dsh-learning-inline-row">
          <input
            id={createInputId}
            className="dsh-learning-input"
            type="text"
            value={state.topicDraft.name}
            placeholder="例如：网络"
            autoComplete="off"
            disabled={writesBlocked}
            aria-invalid={createError !== null}
            aria-describedby={createError === null ? undefined : createErrorId}
            data-testid="topic-name-input"
            onChange={(event) => actions.setTopicNameDraft(event.target.value)}
          />
          <button
            type="submit"
            className="dsh-learning-button"
            disabled={writesBlocked}
            data-testid="topic-create-button"
          >
            创建主题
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
        <p className="dsh-learning-empty dsh-learning-empty-small">
          还没有主题。创建主题后可以把追问树归类。
        </p>
      ) : (
        <ul className="dsh-learning-topic-list" data-testid="topic-list">
          {topics.map((topic) => {
            const renaming = renameDraft !== null && renameDraft.topicId === topic.id;
            const confirmingDelete = state.deleteTopicConfirmId === topic.id;
            return (
              <li key={topic.id} className="dsh-learning-topic-item" data-testid={`topic-item-${topic.id}`}>
                {renaming && renameDraft !== null ? (
                  <form
                    className="dsh-learning-topic-rename"
                    onSubmit={submitRename}
                    aria-label={`重命名主题：${topic.name}`}
                  >
                    <label className="dsh-learning-field-label" htmlFor={renameInputId}>
                      重命名主题
                    </label>
                    <div className="dsh-learning-inline-row">
                      <input
                        id={renameInputId}
                        className="dsh-learning-input"
                        type="text"
                        value={renameDraft.name}
                        autoComplete="off"
                        disabled={writesBlocked}
                        aria-invalid={renameDraft.error !== null}
                        aria-describedby={
                          renameDraft.error === null ? undefined : `${renameInputId}-error`
                        }
                        data-testid="rename-topic-input"
                        onChange={(event) => actions.setRenameTopicName(event.target.value)}
                      />
                      <button
                        type="submit"
                        className="dsh-learning-button"
                        disabled={writesBlocked}
                        data-testid="rename-topic-save"
                      >
                        保存名称
                      </button>
                      <button
                        type="button"
                        className="dsh-learning-button dsh-learning-button-quiet"
                        disabled={writesBlocked}
                        onClick={() => actions.cancelRenameTopic()}
                        data-testid="rename-topic-cancel"
                      >
                        取消重命名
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
                    <button
                      type="button"
                      className="dsh-learning-button dsh-learning-button-small"
                      aria-label={`重命名主题：${topic.name}`}
                      disabled={writesBlocked}
                      onClick={() => actions.beginRenameTopic(topic.id)}
                      data-testid={`topic-rename-button-${topic.id}`}
                    >
                      重命名
                    </button>
                    <button
                      type="button"
                      className="dsh-learning-button dsh-learning-button-small"
                      aria-label={`删除主题：${topic.name}`}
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
                    aria-label={`删除主题确认：${topic.name}`}
                    data-testid="delete-topic-confirm"
                  >
                    <p>
                      确认删除主题「{topic.name}」？关联追问树将归入「未归类」，节点、回答与复习问题保留。
                      此操作不可撤销。
                    </p>
                    <div className="dsh-learning-inline-row">
                      <button
                        type="button"
                        className="dsh-learning-button dsh-learning-button-danger"
                        disabled={writesBlocked}
                        onClick={() => void actions.confirmDeleteTopic()}
                        data-testid="delete-topic-confirm-button"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        className="dsh-learning-button"
                        disabled={writesBlocked}
                        onClick={() => actions.cancelDeleteTopic()}
                        data-testid="delete-topic-cancel-button"
                      >
                        取消删除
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
