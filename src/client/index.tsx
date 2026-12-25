import type { ReactElement } from 'react';
import { LearningApi } from './api';
import {
  LEARNING_LOCALE_NAMESPACE,
  LEARNING_PANEL_ID,
  type LearningPageProps,
} from './contracts';
import { LearningController, createLearningController } from './controller';
import { learningLocale } from './locale';
import { LearningPage } from './views';

/**
 * 学习插件 Client 入口。
 *
 * `apply` 注册 `learning` locale 命名空间、侧栏学习入口与 keyed `main` 学习视图，并创建保留
 * 在插件生命周期内的控制器。`main` 的 inject 只暴露 observable 选择器 hook 与 actions，
 * 组件不接收 Cordis 上下文或整个控制器。插件卸载时槽位、locale 与控制器效果一并释放。
 */

/** 客户端服务所需的 Cordis 上下文最小形状。 */
export interface LearningClientContext {
  locale: {
    register(
      namespace: string,
      dictionaries: Record<string, Record<string, string>>,
    ): () => void;
    bind?(namespace: string): (key: string, params?: Record<string, unknown>) => string;
  };
  slots: {
    inject(key: string, callback: () => (() => void) | Iterable<() => void> | void): () => void;
    register(options: object, component: unknown): () => void;
  };
  effect(callback: () => (() => void) | void, label?: string): () => void;
}

/** Cordis 服务依赖。 */
export const inject = ['slots', 'locale'];

/** 槽位注册选项的本地结构，与 DSH 0.3.0-rc.5 的 slots.register 约定一致。 */
interface SlotRegistrationOptions {
  name: string;
  id?: string;
  key?: string;
  order?: number;
  label?: string | (() => string);
  locale?: string;
  inject?: () => Record<string, unknown>;
}

/** 侧栏学习入口的图标，使用当前文字颜色。 */
export function LearningPanelIcon({
  size = 18,
  active = false,
}: {
  size?: number;
  active?: boolean;
}): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21V5.5Z" />
      <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
      <path d="M9 8h6M9 11.5h4" />
    </svg>
  );
}

/**
 * 注册学习插件。
 *
 * @param ctx - DSH Client Cordis 上下文，提供 `slots`、`locale` 与 `effect`。
 */
export function apply(ctx: LearningClientContext): void {
  ctx.effect(
    () =>
      ctx.locale.register(
        LEARNING_LOCALE_NAMESPACE,
        learningLocale as Record<string, Record<string, string>>,
      ),
    'dsh-learning: locale dictionaries',
  );

  const translate =
    typeof ctx.locale.bind === 'function'
      ? ctx.locale.bind(LEARNING_LOCALE_NAMESPACE)
      : (key: string): string => learningLocale.zh[key as keyof typeof learningLocale.zh] ?? key;

  const controller = new LearningController({ api: new LearningApi() });
  ctx.effect(
    () => () => {
      controller.dispose();
    },
    'dsh-learning: controller',
  );
  controller.start();

  const sidebarOptions: SlotRegistrationOptions = {
    name: 'sidebar.panellist',
    id: LEARNING_PANEL_ID,
    order: 20,
    label: () => translate('panel'),
    locale: LEARNING_LOCALE_NAMESPACE,
  };
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(sidebarOptions, LearningPanelIcon),
  );

  const mainOptions: SlotRegistrationOptions = {
    name: 'main',
    key: LEARNING_PANEL_ID,
    locale: LEARNING_LOCALE_NAMESPACE,
    inject: () => ({
      hooks: { learning: controller },
      actions: controller.actions,
    }),
  };
  ctx.slots.inject('main', () => ctx.slots.register(mainOptions, LearningPage as unknown));
}

export { LearningApi, LearningController, createLearningController, LearningPage };
export type { LearningPageProps };
export { LEARNING_LOCALE_NAMESPACE, LEARNING_PANEL_ID } from './contracts';
export type {
  LearningActions,
  LearningClientState,
  LearningStateHook,
  LearningStateSource,
  LearningView,
} from './contracts';
