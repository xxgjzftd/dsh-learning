import { BlockAssembler, LlmError } from '@deepseek-ai/dsh-llm';
import type {
  FinishReason,
  GenerateOptions,
  LlmFailure,
} from '@deepseek-ai/dsh-llm';
import type { ModelSelection } from '@deepseek-ai/dsh-agent';
import { LearningDomainError } from '../../shared/errors';
import type { ValidationIssue } from '../../shared/types';
import {
  GenerationCancelledError,
  isGenerationCancelled,
  modelFailed,
  throwIfCancelled,
} from './errors';
import { readDefaultModelSelection } from './model-selection';
import type { OutputValidation } from './output';
import { buildDirectPrompt, buildDirectRepairPrompt, DIRECT_SYSTEM_PROMPT } from './prompts';
import type {
  DefaultModelSource,
  DirectGenerationTask,
  LlmPort,
} from './types';

/**
 * 直接生成任务的一次性模型调用。
 *
 * 每次调用经 `ctx.llm.prepareCall` 与 `BlockAssembler`，不传工具、不创建 Agent。必须实际
 * 观察到 `finish` 块且原因为 `stop`。只从非空 `text` 块按内容顺序提取文本，忽略
 * `reasoning`，出现 `tool-call` 或其他块一律失败。模型输出校验失败时携带任务上下文、
 * 上次输出与错误列表最多修复一次。
 */

function isTimeoutFailure(failure: { readonly code?: unknown; readonly status?: unknown }): boolean {
  return failure.code === 'TIMEOUT' || failure.status === 504;
}

function isTimeoutError(error: unknown): boolean {
  if (error instanceof LlmError) {
    return isTimeoutFailure(error.failure);
  }
  if (typeof error === 'object' && error !== null) {
    const record = error as { code?: unknown; status?: unknown; failure?: unknown };
    if (typeof record.failure === 'object' && record.failure !== null) {
      const failure = record.failure as { code?: unknown; status?: unknown };
      if (isTimeoutFailure(failure)) {
        return true;
      }
    }
    return isTimeoutFailure(record);
  }
  return false;
}

function requireStopFinish(
  sawFinish: boolean,
  finishReason: FinishReason | undefined,
): void {
  if (!sawFinish) {
    throw new LearningDomainError('MODEL_FAILED', '模型没有返回终止状态，请重试。');
  }
  if (finishReason === undefined || finishReason.kind !== 'stop') {
    const timeout = (finishReason?.kind === 'error' || finishReason?.kind === 'aborted')
      && isTimeoutFailure(finishReason.failure as LlmFailure);
    throw modelFailed(timeout);
  }
}

function extractVisibleText(assembler: BlockAssembler): string {
  let text = '';
  let hasText = false;
  for (const block of assembler.blocks()) {
    if (block.type === 'text') {
      text += block.text;
      if (block.text.trim().length > 0) {
        hasText = true;
      }
      continue;
    }
    if (block.type === 'reasoning') {
      continue;
    }
    if (block.type === 'tool-call') {
      throw new LearningDomainError('MODEL_FAILED', '模型返回了工具调用，请重试。');
    }
    throw new LearningDomainError('MODEL_FAILED', '模型返回了不支持的内容类型，请重试。');
  }
  if (!hasText) {
    throw new LearningDomainError('MODEL_FAILED', '模型没有返回可用文本，请重试。');
  }
  return text;
}

async function callModelOnce(
  llm: LlmPort,
  selection: ModelSelection,
  prompt: string,
  signal?: AbortSignal,
): Promise<string> {
  throwIfCancelled(signal);
  const assembler = new BlockAssembler();
  let sawFinish = false;
  let finishReason: FinishReason | undefined;
  try {
    const prepared = await llm.prepareCall({ ...selection }, signal);
    throwIfCancelled(signal);
    const options: GenerateOptions = {
      ...prepared.config,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
      system: DIRECT_SYSTEM_PROMPT,
      signal,
    };
    for await (const chunk of prepared.stream(options)) {
      if (signal?.aborted === true) {
        throw new GenerationCancelledError();
      }
      if (chunk.type === 'finish') {
        sawFinish = true;
        finishReason = chunk.reason;
      }
      assembler.push(chunk);
    }
    throwIfCancelled(signal);
    requireStopFinish(sawFinish, finishReason);
    return extractVisibleText(assembler);
  } catch (error) {
    if (isGenerationCancelled(error) || signal?.aborted === true) {
      throw new GenerationCancelledError();
    }
    if (error instanceof LearningDomainError) {
      throw error;
    }
    throw modelFailed(isTimeoutError(error));
  }
}

/** 直接生成任务参数。 */
export interface DirectGenerationOptions<T> {
  llm: LlmPort;
  agentDefaultModel: DefaultModelSource;
  task: DirectGenerationTask;
  /** 已组装的最小任务上下文。 */
  context: string;
  /** 解析单个 JSON 对象并执行任务 schema 与业务校验。 */
  validate: (text: string) => OutputValidation<T>;
}

/** 直接生成任务的默认最大尝试次数：初次与最多一次修复。 */
const MAX_DIRECT_ATTEMPTS = 2;

/**
 * 执行一次直接生成任务。
 *
 * 默认模型在开始时读取一次，初次与修复共用。提供方或协议失败立即返回 `MODEL_FAILED`，
 * 不触发修复。校验失败携带任务上下文、上次输出与错误列表修复至多一次，仍失败返回
 * `MODEL_OUTPUT_INVALID`。用户取消抛 `GenerationCancelledError`，不返回草稿。
 */
export async function generateDirectResult<T>(
  options: DirectGenerationOptions<T>,
  signal?: AbortSignal,
): Promise<T> {
  throwIfCancelled(signal);
  const selection = readDefaultModelSelection(options.agentDefaultModel);

  let previousOutput: string | undefined;
  let issues: ValidationIssue[] = [];

  for (let attempt = 0; attempt < MAX_DIRECT_ATTEMPTS; attempt += 1) {
    throwIfCancelled(signal);
    const prompt = attempt === 0
      ? buildDirectPrompt(options.task, options.context)
      : buildDirectRepairPrompt(options.task, options.context, previousOutput ?? '', issues);
    const raw = await callModelOnce(options.llm, selection, prompt, signal);
    throwIfCancelled(signal);
    const validation = options.validate(raw);
    if (validation.ok) {
      throwIfCancelled(signal);
      return validation.value;
    }
    previousOutput = raw;
    issues = validation.issues;
  }

  throw new LearningDomainError('MODEL_OUTPUT_INVALID', '模型输出未通过校验，请重新生成。', {
    issues,
  });
}
