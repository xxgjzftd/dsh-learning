import type { ReactElement } from 'react';
import type { LearningClientState, LearningPageProps } from '../contracts';
import { diagramCss } from '../diagram';
import { markdownCss } from '../markdown';
import { refinedCss } from '../refined-styles';
import { learningCss } from '../styles';
import { BlindResultView, BlindSelectView, BlindSessionView } from './blind-views';
import { ImportDialog } from './import-dialog';
import { Navigation } from './navigation';
import { NodeWorkspace } from './node-workspace';
import { OverviewView } from './overview-view';
import { ReviewCenterView } from './review-center-view';
import { ReviewSessionView } from './review-session-view';
import {
  CompletedResultBanner,
  FeedbackBanner,
  GenerationBanner,
  ImportErrorBanner,
  ImportingBanner,
  LoadErrorBanner,
  WriteBanner,
} from './status-banners';
import { UnresolvedView } from './unresolved-view';

/**
 * 学习视图根组件。
 *
 * 页面根节点注入合并后的页面样式、图示样式与安全 Markdown 样式。状态通过注入的
 * `useLearning` 选择器读取，动作只经 `actions` 调用。组件不持有控制器，不直接
 * 访问网络，也不修改状态对象。复习会话与盲测会话采用专注布局，不渲染常驻导航，
 * 避免在作答期间暴露其他问题与来源信息。
 */

const pageStyles = [learningCss, refinedCss, diagramCss, markdownCss].join('\n');

/** 稳定恒等选择器：把整个状态切片交给根组件，再由纯选择器派生只读视图数据。 */
function selectWholeState(state: LearningClientState): LearningClientState {
  return state;
}

function Workspace({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningPageProps['actions'];
}): ReactElement {
  switch (state.view) {
    case 'node':
      return <NodeWorkspace state={state} actions={actions} />;
    case 'unresolved':
      return <UnresolvedView state={state} actions={actions} />;
    case 'review-center':
      return <ReviewCenterView state={state} actions={actions} />;
    case 'blind-select':
      return <BlindSelectView state={state} actions={actions} />;
    case 'blind-result':
      return <BlindResultView state={state} actions={actions} />;
    case 'overview':
    default:
      return <OverviewView state={state} actions={actions} />;
  }
}

/** 学习视图。 */
export function LearningPage(props: LearningPageProps): ReactElement {
  const { useLearning, actions } = props;
  const state = useLearning(selectWholeState);
  const snapshot = state.snapshot;
  const focused =
    state.view === 'review-session' ||
    state.view === 'blind-session' ||
    state.view === 'blind-select';
  const focusedTitle = state.view === 'review-session' ? '到期复习' : '盲测';
  const showRefresh = !focused;

  let mainBody: ReactElement;
  if (snapshot === null) {
    if (state.loadError !== null) {
      mainBody = (
        <section
          className="dsh-learning-view dsh-learning-load-panel"
          aria-labelledby="dsh-learning-load-error-heading"
          data-testid="load-error-panel"
        >
          <h2 id="dsh-learning-load-error-heading" className="dsh-learning-view-title">
            学习数据加载失败
          </h2>
          <p className="dsh-learning-error-text" role="alert">
            {state.loadError.message}
          </p>
          <p className="dsh-learning-hint">
            尚未加载到学习数据，可能是 Host 暂时不可用或网络中断。当前页面没有显示任何学习内容；
            请检查与 DSH 的连接后重试。
          </p>
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-primary"
            disabled={state.loading}
            onClick={() => void actions.load()}
            data-testid="load-retry"
          >
            {state.loading ? '正在加载…' : '重新加载'}
          </button>
        </section>
      );
    } else if (state.loading) {
      mainBody = (
        <section
          className="dsh-learning-view dsh-learning-load-panel"
          role="status"
          aria-live="polite"
          data-testid="loading-panel"
        >
          <h2 className="dsh-learning-view-title">正在加载学习数据</h2>
          <p className="dsh-learning-hint">正在从本机 DSH 读取学习快照，请稍候…</p>
        </section>
      );
    } else {
      mainBody = (
        <section
          className="dsh-learning-view dsh-learning-load-panel"
          data-testid="load-empty-panel"
        >
          <h2 className="dsh-learning-view-title">尚未加载学习数据</h2>
          <p className="dsh-learning-hint">
            页面还没有读取到学习快照。点击下方按钮加载；若加载失败，会显示可读的错误与下一步。
          </p>
          <button
            type="button"
            className="dsh-learning-button dsh-learning-button-primary"
            onClick={() => void actions.load()}
            data-testid="load-start"
          >
            加载学习数据
          </button>
        </section>
      );
    }
  } else if (focused) {
    mainBody = (
      <main className="dsh-learning-main dsh-learning-main-focus" data-testid="learning-main">
        {state.view === 'review-session' ? (
          <ReviewSessionView state={state} actions={actions} />
        ) : state.view === 'blind-select' ? (
          <BlindSelectView state={state} actions={actions} />
        ) : (
          <BlindSessionView state={state} actions={actions} />
        )}
      </main>
    );
  } else {
    mainBody = (
      <div className="dsh-learning-layout">
        <div className="dsh-learning-nav-column">
          <Navigation state={state} actions={actions} />
        </div>
        <main className="dsh-learning-main" data-testid="learning-main">
          <Workspace state={state} actions={actions} />
        </main>
      </div>
    );
  }

  return (
    <div
      className={`dsh-learning-page${focused ? ' dsh-learning-page-focus' : ''}`}
      data-testid="learning-page"
      data-view={state.view}
      data-focused={focused ? 'true' : 'false'}
    >
      <style>{pageStyles}</style>

      <header className="dsh-learning-header">
        <div className="dsh-learning-header-main">
          <h1 className="dsh-learning-page-title">{focused ? focusedTitle : '学习'}</h1>
          <p className="dsh-learning-header-sub">
            {focused
              ? state.view === 'review-session'
                ? '先独立回忆并作答，再查看参考答案、解释与图示。'
                : state.view === 'blind-select'
                  ? '从复习队列选择 3 至 5 道题；盲测只显示问题、进度与自评。'
                  : '只显示当前问题、进度与自评。'
              : '追问、复述与间隔复习'}
          </p>
        </div>
        <div className="dsh-learning-header-actions">
          {snapshot !== null && state.loading ? (
            <span className="dsh-learning-header-status" role="status" data-testid="refreshing-status">
              正在刷新学习数据…
            </span>
          ) : null}
          {showRefresh ? (
            <button
              type="button"
              className="dsh-learning-button dsh-learning-button-small"
              disabled={state.loading}
              aria-busy={state.loading}
              onClick={() => void actions.load()}
              data-testid="refresh-button"
            >
              {state.loading ? '正在刷新…' : '刷新学习数据'}
            </button>
          ) : null}
        </div>
      </header>

      <div className="dsh-learning-banner-stack" data-testid="banner-stack">
        <GenerationBanner state={state} actions={actions} compact={focused} />
        <WriteBanner state={state} actions={actions} />
        <FeedbackBanner state={state} actions={actions} />
        <LoadErrorBanner state={state} actions={actions} />
        <CompletedResultBanner state={state} actions={actions} />
        <ImportErrorBanner state={state} />
        <ImportingBanner state={state} />
      </div>

      {mainBody}

      {state.importConfirm === null ? null : (
        <ImportDialog state={state} actions={actions} />
      )}
    </div>
  );
}

export default LearningPage;
