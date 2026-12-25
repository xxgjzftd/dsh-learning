import type { ReactElement } from 'react';
import {
  selectBlindCandidates,
  selectDueQuestions,
  selectLatestBlindResult,
  selectReviewQueue,
  selectUnresolvedNodes,
  type LearningActions,
  type LearningClientState,
} from '../contracts';

/**
 * 学习总览。
 *
 * 汇总全局未解问题、到期复习、复习队列、追问树与最近一次盲测。主题筛选不影响这里的
 * 计数。导航中的入口负责实际跳转，这里不重复同名按钮，避免与常驻导航冲突。
 */
export function OverviewView({
  state,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const data = state.snapshot?.data;
  const trees = data?.trees ?? [];
  const nodes = data?.nodes ?? [];
  const topics = data?.topics ?? [];
  const unresolvedCount = selectUnresolvedNodes(state).length;
  const dueCount = selectDueQuestions(state).length;
  const queueCount = selectReviewQueue(state).length;
  const candidateCount = selectBlindCandidates(state).length;
  const latestBlind = selectLatestBlindResult(state);
  const hasAnyData =
    trees.length > 0 || nodes.length > 0 || queueCount > 0 || topics.length > 0;
  const wrongQuestions =
    latestBlind === null
      ? []
      : latestBlind.incorrectQuestions
          .map((item) => item.question)
          .filter((question): question is string => question !== null);

  return (
    <section className="dsh-learning-view" data-testid="overview-view">
      <div className="dsh-learning-view-head">
        <h2 className="dsh-learning-view-title">学习总览</h2>
        <p className="dsh-learning-view-lead">
          把问题变成可追溯的追问路径，再用复述、间隔复习与盲测确认真正掌握的内容。
        </p>
      </div>

      {!hasAnyData ? (
        <div className="dsh-learning-empty-card" data-testid="overview-empty">
          <p>
            还没有学习记录。在左侧「提问」区输入第一个根问题，AI 回答后会建立追问树并自动打开。
          </p>
          <p className="dsh-learning-hint">
            之后可以在回答中选中文本或点击概念发起追问，用复述讲解检查理解，把已理解的节点转为复习问题。
          </p>
        </div>
      ) : null}

      <div className="dsh-learning-stat-grid" aria-label="学习数据概览">
        <article className="dsh-learning-stat-card">
          <h3 className="dsh-learning-stat-title">未解问题</h3>
          <p className="dsh-learning-stat-value" data-testid="overview-unresolved-count">
            {unresolvedCount}
          </p>
          <p className="dsh-learning-stat-note">
            理解状态为「未理解」或「暂缓」的节点。点击导航中的「未解问题」查看。
          </p>
        </article>
        <article className="dsh-learning-stat-card">
          <h3 className="dsh-learning-stat-title">到期复习</h3>
          <p className="dsh-learning-stat-value" data-testid="overview-due-count">
            {dueCount}
          </p>
          <p className="dsh-learning-stat-note">
            今天到期或已经逾期的复习问题。点击导航中的「到期复习」进入复习中心。
          </p>
        </article>
        <article className="dsh-learning-stat-card">
          <h3 className="dsh-learning-stat-title">复习队列</h3>
          <p className="dsh-learning-stat-value" data-testid="overview-queue-count">
            {queueCount}
          </p>
          <p className="dsh-learning-stat-note">
            全部已保存的复习问题，包含尚未到期的题目。
          </p>
        </article>
        <article className="dsh-learning-stat-card">
          <h3 className="dsh-learning-stat-title">盲测候选</h3>
          <p className="dsh-learning-stat-value" data-testid="overview-blind-candidate-count">
            {candidateCount}
          </p>
          <p className="dsh-learning-stat-note">
            盲测从全部复习问题中选择 3 至 5 道，不要求题目当前到期。
          </p>
        </article>
        <article className="dsh-learning-stat-card">
          <h3 className="dsh-learning-stat-title">追问树</h3>
          <p className="dsh-learning-stat-value" data-testid="overview-tree-count">
            {trees.length}
          </p>
          <p className="dsh-learning-stat-note">
            共 {nodes.length} 个节点、{topics.length} 个主题；主题筛选只影响追问树列表。
          </p>
        </article>
        <article className="dsh-learning-stat-card">
          <h3 className="dsh-learning-stat-title">最近一次盲测</h3>
          <p className="dsh-learning-stat-value" data-testid="overview-blind-count">
            {latestBlind === null ? '—' : `${latestBlind.correctCount} / ${latestBlind.totalCount}`}
          </p>
          <p className="dsh-learning-stat-note" data-testid="overview-latest-blind">
            {latestBlind === null
              ? '还没有已保存的盲测记录。可以从导航点击「开始盲测」。'
              : `最近一次盲测答对 ${latestBlind.correctCount} 题，共 ${latestBlind.totalCount} 题${
                  wrongQuestions.length > 0
                    ? `；错题：${wrongQuestions.join('、')}`
                    : '；没有错题'
                }。点击导航中的「最近盲测结果」查看。`}
          </p>
        </article>
      </div>

      <div className="dsh-learning-overview-guide" data-testid="overview-guide">
        <h3 className="dsh-learning-section-title">学习路径</h3>
        <ol className="dsh-learning-guide-list">
          <li>
            <strong>提问与追问</strong>：输入根问题，得到回答。选中回答中的文本或点击可追问概念，
            带着锚点继续追问，形成可回溯的追问路径。
          </li>
          <li>
            <strong>理解与表达</strong>：用「已理解」「未理解」或「暂缓」标记理解状态；需要时请求
            图示解释，或进入「复述讲解」用自己的话讲一遍并查看评判。
          </li>
          <li>
            <strong>复习与盲测</strong>：把有回答的节点转为复习问题，在到期复习中先作答再看反馈，
            用三档评分安排下一次复习；再从全部复习问题中选择 3 至 5 道开始盲测。
          </li>
          <li>
            <strong>整理与备份</strong>：创建主题归类追问树；导出 ZIP 备份全部学习数据，导入时先确认
            数据摘要再替换。
          </li>
        </ol>
      </div>

      <p className="dsh-learning-hint">
        {state.loading
          ? '正在刷新学习数据…'
          : '数据保存在本机 DSH 环境中；当前视图为只读派生，导航与折叠不会调用模型。'}
      </p>
    </section>
  );
}

export default OverviewView;
