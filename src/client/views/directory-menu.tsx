import { useId, type ReactElement } from 'react';
import type { LearningActions, LearningClientState } from '../contracts';
import {
  BlindIcon,
  BlindRecordIcon,
  ChevronRightIcon,
  DataIcon,
  HomeIcon,
  ReviewIcon,
  TagIcon,
  ThreadsIcon,
  UnresolvedIcon,
} from './icons';

/**
 * 学习目录。
 *
 * 目录只做入口：三组共八个入口，每项只有图标与文字，不承载计数、筛选、列表、表单或
 * 文件控件。当前视图对应的入口使用 `aria-current="page"`。点击入口调用控制器动作并
 * 通知外层收起抽屉；具体业务全部在各自页面完成。
 */
export function DirectoryMenu({
  state,
  actions,
  onNavigate,
}: {
  state: LearningClientState;
  actions: LearningActions;
  /** 视图跳转后调用，用于收起抽屉。 */
  onNavigate?: () => void;
}): ReactElement {
  const idPrefix = useId();
  const view = state.view;
  const navigate = (action: () => void): void => {
    action();
    onNavigate?.();
  };
  const groups = [
    {
      id: 'study',
      title: '学习',
      entries: [
        {
          key: 'overview',
          label: '学习总览',
          testId: 'nav-overview',
          icon: <HomeIcon />,
          current: view === 'overview',
          run: () => actions.showOverview(),
        },
        {
          key: 'threads',
          label: '学习脉络',
          testId: 'nav-threads',
          icon: <ThreadsIcon />,
          current: view === 'threads' || view === 'node',
          run: () => actions.showThreads(),
        },
        {
          key: 'unresolved',
          label: '未解问题',
          testId: 'nav-unresolved',
          icon: <UnresolvedIcon />,
          current: view === 'unresolved',
          run: () => actions.showUnresolved(),
        },
      ],
    },
    {
      id: 'review',
      title: '复习与检测',
      entries: [
        {
          key: 'due',
          label: '复习',
          testId: 'nav-due',
          icon: <ReviewIcon />,
          current: view === 'review-center',
          run: () => actions.showReviewCenter(),
        },
        {
          key: 'blind-start',
          label: '盲测',
          testId: 'nav-blind-start',
          icon: <BlindIcon />,
          current: view === 'blind-select' || view === 'blind-session',
          run: () => actions.openBlindSelect(),
        },
        {
          key: 'blind-result',
          label: '盲测记录',
          testId: 'nav-blind-result',
          icon: <BlindRecordIcon />,
          current: view === 'blind-result',
          run: () => actions.openBlindResult(),
        },
      ],
    },
    {
      id: 'manage',
      title: '管理',
      entries: [
        {
          key: 'topics',
          label: '分类',
          testId: 'nav-topics',
          icon: <TagIcon />,
          current: view === 'topics',
          run: () => actions.showTopics(),
        },
        {
          key: 'data',
          label: '数据',
          testId: 'nav-data',
          icon: <DataIcon />,
          current: view === 'data',
          run: () => actions.showData(),
        },
      ],
    },
  ];

  return (
    <nav className="dsh-learning-nav dsh-learning-directory" aria-label="学习目录" data-testid="learning-nav">
      {groups.map((group) => {
        const headingId = `${idPrefix}-${group.id}`;
        return (
          <section
            key={group.id}
            className="dsh-learning-directory-group"
            aria-labelledby={headingId}
          >
            <h3 id={headingId} className="dsh-learning-directory-heading">
              {group.title}
            </h3>
            <ul className="dsh-learning-directory-list">
              {group.entries.map((entry) => (
                <li key={entry.key}>
                  <button
                    type="button"
                    className="dsh-learning-directory-entry"
                    aria-current={entry.current ? 'page' : undefined}
                    onClick={() => navigate(entry.run)}
                    data-testid={entry.testId}
                  >
                    <span className="dsh-learning-directory-icon" aria-hidden="true">
                      {entry.icon}
                    </span>
                    <span className="dsh-learning-directory-label">{entry.label}</span>
                    <ChevronRightIcon className="dsh-learning-directory-arrow" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </nav>
  );
}

export default DirectoryMenu;
