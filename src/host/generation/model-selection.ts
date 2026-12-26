import type { ModelSelection } from '@deepseek-ai/dsh-agent';
import {
  ANSWER_AGENT_TIMEOUT_DEFAULT_MS,
  ANSWER_AGENT_TIMEOUT_MAX_MS,
  ANSWER_AGENT_TIMEOUT_MIN_MS,
} from './constants';
import { modelNotConfigured } from './errors';
import type { DefaultModelSource } from './types';

/**
 * 读取并校验当前默认模型选择。
 *
 * 每次生成开始时调用一次。读取抛错、缺少对象或 provider/model 为空白均视为默认模型
 * 尚未配置，返回 `MODEL_NOT_CONFIGURED`。返回值只包含 provider、model 与可选
 * reasoningEffort，不携带来源对象上的其他字段。
 */
export function readDefaultModelSelection(source: DefaultModelSource): ModelSelection {
  let selection: ModelSelection;
  try {
    selection = source.currentSelection();
  } catch {
    throw modelNotConfigured();
  }
  if (
    selection === null
    || typeof selection !== 'object'
    || typeof selection.provider !== 'string'
    || selection.provider.trim().length === 0
    || typeof selection.model !== 'string'
    || selection.model.trim().length === 0
  ) {
    throw modelNotConfigured();
  }
  return {
    provider: selection.provider,
    model: selection.model,
    ...selection.reasoningEffort === undefined
      ? {}
      : { reasoningEffort: selection.reasoningEffort },
  };
}

/**
 * 回答 Agent 的总时限校验。
 *
 * 省略或 0 表示不设总时限。正整数合法值为 10000 至 600000，其余值抛错。
 * 非法值抛 `RangeError`，供 Host Config 校验与构造器共用。
 */
export function resolveAnswerAgentTimeoutMs(value: unknown): number {
  if (value === undefined || value === 0) {
    return ANSWER_AGENT_TIMEOUT_DEFAULT_MS;
  }
  if (
    typeof value !== 'number'
    || !Number.isSafeInteger(value)
    || value < ANSWER_AGENT_TIMEOUT_MIN_MS
    || value > ANSWER_AGENT_TIMEOUT_MAX_MS
  ) {
    throw new RangeError('answerAgentTimeoutMs 必须为 0（不设总时限）或 10000 至 600000 的整数。');
  }
  return value;
}

/** 判断配置值是否为合法的回答 Agent 总时限。 */
export function isValidAnswerAgentTimeout(value: unknown): value is number {
  return value === 0
    || (typeof value === 'number'
      && Number.isSafeInteger(value)
      && value >= ANSWER_AGENT_TIMEOUT_MIN_MS
      && value <= ANSWER_AGENT_TIMEOUT_MAX_MS);
}
