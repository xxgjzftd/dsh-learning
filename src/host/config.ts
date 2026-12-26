import z from '@deepseek-ai/schemastery';
import {
  ANSWER_AGENT_TIMEOUT_DEFAULT_MS,
  ANSWER_AGENT_TIMEOUT_MAX_MS,
  ANSWER_AGENT_TIMEOUT_MIN_MS,
  resolveAnswerAgentTimeoutMs,
} from './generation';

/**
 * `@local/dsh-learning` Host 插件配置。
 *
 * 只有 `answerAgentTimeoutMs` 可配置，学习回答预设与工具白名单固定，模型沿用 DSH 默认
 * 模型设置。版本、默认值与取值范围由生成服务的常量维护。
 */

/** Host 插件配置。 */
export interface Config {
  /**
   * 回答 Agent 每次运行的总时限，单位毫秒。
   *
   * 省略或 0 表示不设总时限，依赖用户取消、工具级时限与提供方流空闲超时。正整数
   * 取 10000 至 600000，覆盖实验目录创建、模型选择、预设挂载、会话创建、权限与
   * 工具校验以及初次与修复轮次。
   */
  answerAgentTimeoutMs?: number;
}

/**
 * Host 插件配置 schema。
 *
 * Schemastery 在插件行加载时校验配置。缺省使用默认时限，越界、非整数或非数字值被拒绝，
 * 插件不激活，也不注册路由。
 */
export const Config: z<Config> = z.object({
  answerAgentTimeoutMs: z
    .union([
      z.const(0),
      z
        .number()
        .step(1)
        .min(ANSWER_AGENT_TIMEOUT_MIN_MS)
        .max(ANSWER_AGENT_TIMEOUT_MAX_MS),
    ])
    .default(ANSWER_AGENT_TIMEOUT_DEFAULT_MS),
});

/** 回答 Agent 默认总时限，单位为毫秒。 */
export const DEFAULT_ANSWER_AGENT_TIMEOUT_MS = ANSWER_AGENT_TIMEOUT_DEFAULT_MS;

/** 规范化后的 Host 插件配置。 */
interface ResolvedConfig {
  /** 回答 Agent 的总时限，单位为毫秒。 */
  answerAgentTimeoutMs: number;
}

/**
 * 校验并补齐 Host 插件配置。
 *
 * @param config 插件行配置，可省略。
 * @returns 含默认值且已校验的配置。
 * @throws {RangeError} 时限不是 0 或 10000 至 600000 的安全整数时抛出，不吞掉错误。
 */
export function resolveConfig(config: Config = {}): ResolvedConfig {
  return {
    answerAgentTimeoutMs: resolveAnswerAgentTimeoutMs(config?.answerAgentTimeoutMs),
  };
}
