import { useCallback, useEffect, useId, useState, type ReactElement } from 'react';
import type { LearningClientState, LearningPageProps } from '../contracts';
import { diagramCss } from '../diagram';
import { markdownCss } from '../markdown';
import { refinedCss } from '../refined-styles';
import { learningCss } from '../styles';
import { BlindResultView, BlindSelectView, BlindSessionView } from './blind-views';
import { DataView } from './data-view';
import { DirectoryMenu } from './directory-menu';
import { MenuIcon, RefreshIcon } from './icons';
import { ImportDialog } from './import-dialog';
import { InfoTip } from './info-tip';
import { LearningDrawer } from './learning-drawer';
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
import { ThreadsView } from './threads-view';
import { TopicsView } from './topics-view';
import { UnresolvedView } from './unresolved-view';

/**
 * 学习视图根组件。
 *
 * 页面根节点注入合并后的页面样式、图示样式与安全 Markdown 样式。状态通过注入的
 * `useLearning` 选择器读取，动作只经 `actions` 调用。组件不持有控制器，不直接
 * 访问网络，也不修改状态对象。非专注视图共用细顶栏与右侧学习目录抽屉；复习会话、
 * 盲测选题与盲测会话使用专注布局，不渲染目录，避免在作答期间暴露其他问题与来源信息。
 * 目录只渲染纯入口；学习脉络、分类与数据等业务均在各自页面完成。
 */

const pageStyles = [learningCss, markdownCss, diagramCss, refinedCss].join('\n');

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
    case 'threads':
      return <ThreadsView state={state} actions={actions} />;
    case 'topics':
      return <TopicsView state={state} actions={actions} />;
    case 'data':
      return <DataView state={state} actions={actions} />;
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerId = useId();
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);

  const focused =
    state.view === 'review-session' ||
    state.view === 'blind-session' ||
    state.view === 'blind-select';
  const focusedTitle = state.view === 'review-session' ? '到期复习' : '盲测';
  let focusedInfo =
    '先独立回忆并作答，再查看参考答案、解释与图示；提交前不显示答案。选择「无法回忆」可直接提交；退出未评分的会话不会保存本次作答。';
  let focusedInfoLabel = '到期复习说明';
  if (state.view === 'blind-select') {
    focusedInfo =
      '从全部复习问题选择 3 至 5 道复习问题；盲测只显示问题与进度，不显示答案、解释、图示与来源，也不改变到期日与理解状态。';
    focusedInfoLabel = '盲测选题说明';
  } else if (state.view === 'blind-session') {
    focusedInfo =
      '盲测只显示当前问题、进度与自评，不显示答案、解释、图示与来源；中途退出不会保存本次自评结果。';
    focusedInfoLabel = '盲测说明';
  }
  const showNavigation = !focused && snapshot !== null;

  // 切换视图后目录一律收起；打开抽屉时再按需显示。
  useEffect(() => {
    setDrawerOpen(false);
  }, [state.view]);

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
            当前页面没有显示任何学习内容；请检查与 DSH 的连接后重试。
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
        </section>
      );
    } else {
      mainBody = (
        <section
          className="dsh-learning-view dsh-learning-load-panel"
          data-testid="load-empty-panel"
        >
          <h2 className="dsh-learning-view-title">尚未加载学习数据</h2>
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
      <main className="dsh-learning-main" data-testid="learning-main">
        <Workspace state={state} actions={actions} />
      </main>
    );
  }

  return (
    <div
      className={`dsh-learning-page${focused ? ' dsh-learning-page-focus' : ''}`}
      data-testid="learning-page"
      data-view={state.view}
      data-focused={focused ? 'true' : 'false'}
      data-drawer-open={drawerOpen ? 'true' : 'false'}
    >
      <style>{pageStyles}</style>

      <header
        className={`dsh-learning-topbar${focused ? ' dsh-learning-topbar-focus' : ''}`}
      >
        {focused ? (
          <div className="dsh-learning-focus-head">
            <h1 className="dsh-learning-focus-title">{focusedTitle}</h1>
            <InfoTip
              label={focusedInfoLabel}
              title={focusedInfoLabel}
              triggerTestId="focus-info-button"
              panelTestId="focus-info-panel"
              panelClassName="dsh-learning-infotip-panel-topbar"
            >
              <p className="dsh-learning-info-text">{focusedInfo}</p>
            </InfoTip>
          </div>
        ) : (
          <>
            <h1 className="dsh-learning-brand-name">学习</h1>
            <div className="dsh-learning-topbar-actions">
              {snapshot !== null && state.loading ? (
                <span
                  className="dsh-learning-visually-hidden"
                  role="status"
                  data-testid="refreshing-status"
                >
                  正在刷新学习数据…
                </span>
              ) : null}
              <button
                type="button"
                className="dsh-learning-topbar-button"
                disabled={state.loading}
                aria-busy={state.loading}
                aria-label={state.loading ? '正在刷新学习数据' : '刷新学习数据'}
                title="刷新学习数据"
                onClick={() => void actions.load()}
                data-testid="refresh-button"
              >
                <RefreshIcon
                  className={`dsh-learning-refresh-icon${
                    state.loading ? ' dsh-learning-refresh-icon-spinning' : ''
                  }`}
                />
              </button>
              {snapshot === null ? null : (
                <button
                  type="button"
                  className="dsh-learning-topbar-button dsh-learning-directory-button"
                  aria-label="打开学习目录"
                  title="打开学习目录"
                  aria-expanded={drawerOpen}
                  aria-controls={drawerId}
                  aria-haspopup="dialog"
                  onClick={openDrawer}
                  data-testid="nav-toggle"
                >
                  <MenuIcon />
                </button>
              )}
            </div>
          </>
        )}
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

      {showNavigation ? (
        <LearningDrawer id={drawerId} open={drawerOpen} onClose={closeDrawer}>
          <DirectoryMenu state={state} actions={actions} onNavigate={closeDrawer} />
        </LearningDrawer>
      ) : null}

      {state.importConfirm === null ? null : (
        <ImportDialog state={state} actions={actions} />
      )}
    </div>
  );
}

export default LearningPage;
