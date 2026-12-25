import { randomUUID } from 'node:crypto';
import { isLearningDomainError } from '../shared';
import { buildArchive, readArchive } from './archive';
import {
  createHandlers,
  createRoutes,
  type LearningFetchRoute,
  type LearningHandlers,
} from './api';
import { resolveConfig, type Config as LearningConfig } from './config';
import {
  cleanupStaleAnswerSandboxes,
  createGenerationService,
  type DefaultModelSource,
  type DshAnswerContext,
  type GenerationLogger,
  type LlmPort,
} from './generation';
import { createLearningStore, type LearningStorageFacility } from './learning';

/**
 * `@local/dsh-learning` Host 插件入口。
 *
 * 装配学习服务、生成服务、归档服务与 HTTP 接口，注册五条 exact Fetch 路由，并管理存储
 * 打开、过期回答实验目录清理与插件卸载。学习回答预设与工具白名单固定，配置只有可选的
 * `answerAgentTimeoutMs`。
 */

/** Cordis 插件名。 */
export const name = 'dsh-learning';

/** 回答 Agent 与直接生成依赖的 DSH 服务。缺失时插件不激活，也不注册路由。 */
export const inject = [
  'llm',
  'agentDefaultModel',
  'agents',
  'agentPresets',
  'sessionData',
  'tools',
  'web',
  'fs',
  'shell',
  'sandboxPolicy',
  'permissionPresets',
  'approval',
  'connection',
  'storageDomain',
];

export { Config } from './config';

/** Host 插件使用的最小 Cordis 上下文端口。 */
export interface HostContext {
  /** 直接生成与回答任务读取的默认模型来源。 */
  readonly llm: LlmPort;
  /** 当前默认模型选择来源。 */
  readonly agentDefaultModel: DefaultModelSource;
  /** 连接服务，仅使用 exact Fetch 路由注册入口。 */
  readonly connection: {
    readonly fetch: {
      /** 注册一条 exact Fetch 路由，返回异步清理函数。 */
      register(route: LearningFetchRoute): () => Promise<void>;
    };
  };
  /** 学习存储领域设施。 */
  readonly storageDomain: LearningStorageFacility;
  /** 诊断日志，不记录学习正文或密钥。 */
  readonly logger?: GenerationLogger & { error(message: string): void };
  /** 注册与当前插件生命周期绑定的清理。 */
  effect(callback: () => () => void | Promise<void>, label?: string): unknown;
}

/**
 * 启动学习插件。
 *
 * 先解析配置并注册五条 exact Fetch 路由及生命周期清理，再尝试打开学习存储并清理遗留
 * 回答实验目录。存储打开失败不阻止插件激活，查询与导出会重新尝试打开，错误以
 * `STORAGE_UNAVAILABLE` 返回。卸载时先移除路由，再中止全部进行中的生成并等待回答 Agent
 * 清理，最后等待写队列收敛并关闭存储。
 *
 * @param ctx Host 插件上下文，必需服务由 `inject` 保证。
 * @param config 插件行配置，缺省使用 120000 毫秒的回答总时限。
 * @throws {RangeError} 配置时限非法时拒绝激活，不注册路由。
 */
export async function apply(
  ctx: HostContext,
  config: LearningConfig = {},
): Promise<void> {
  const resolved = resolveConfig(config);
  const clock = (): Date => new Date();
  const store = createLearningStore({
    storageDomain: ctx.storageDomain,
    clock,
    ids: randomUUID,
  });
  const generation = createGenerationService({
    store,
    llm: ctx.llm,
    agentDefaultModel: ctx.agentDefaultModel,
    dsh: ctx as unknown as DshAnswerContext,
    answerAgentTimeoutMs: resolved.answerAgentTimeoutMs,
    dshHome: process.env.DSH_HOME,
    ...(ctx.logger === undefined ? {} : { logger: ctx.logger }),
  });
  const shutdown = new AbortController();
  const handlers: LearningHandlers = createHandlers({
    store,
    generation,
    archive: { buildArchive, readArchive },
    clock,
    signal: shutdown.signal,
  });
  const routes = createRoutes(handlers);

  ctx.effect(() => {
    const disposers = routes.map((route) => ctx.connection.fetch.register(route));
    return async () => {
      try {
        for (const dispose of disposers) {
          await dispose();
        }
      } finally {
        shutdown.abort();
        try {
          await generation.dispose();
        } finally {
          await store.close();
        }
      }
    };
  }, 'dsh-learning: routes and lifecycle');

  try {
    await store.open();
  } catch (error) {
    const code = isLearningDomainError(error) ? error.code : 'UNKNOWN';
    ctx.logger?.warn(`学习数据存储启动时无法打开（${code}），查询与导出时会再次尝试。`);
  }

  try {
    await cleanupStaleAnswerSandboxes({
      dshHome: process.env.DSH_HOME,
      ...(ctx.logger === undefined ? {} : { logger: ctx.logger }),
    });
  } catch {
    ctx.logger?.warn('启动清理遗留回答实验目录失败。');
  }
}
