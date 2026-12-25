import { LearningDomainError } from '../../shared/errors';
import type { ErrorDetails } from '../../shared/errors';

/**
 * Host 生成服务的取消与错误工厂。
 *
 * 用户取消不属于接口错误，不形成错误响应。生成服务以 `GenerationCancelledError` 拒绝，
 * 调用方据此结束请求而不返回草稿。其余失败使用共享 `LearningDomainError`，其 HTTP 状态
 * 由错误码与可选 `details.httpStatus` 决定。
 */

/** 用户取消本次生成。调用方不返回草稿，也不发送错误响应。 */
export class GenerationCancelledError extends Error {
  constructor(message = '生成已取消。') {
    super(message);
    this.name = 'AbortError';
  }
}

/**
 * 判断异常是否表示用户取消。
 *
 * 除本模块的取消错误外，外部 `AbortSignal` 的原因也可能是原生 `AbortError`，一并识别。
 */
export function isGenerationCancelled(error: unknown): boolean {
  return error instanceof GenerationCancelledError
    || (error instanceof Error && error.name === 'AbortError');
}

/** 在调用模型或等待运行时前检查取消信号。 */
export function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted === true) {
    throw new GenerationCancelledError();
  }
}

/** 默认模型选择不可用或缺少 provider/model。 */
export function modelNotConfigured(): LearningDomainError {
  return new LearningDomainError('MODEL_NOT_CONFIGURED');
}

/** 直接生成调用失败。`httpStatus` 为 504 时表示提供方超时。 */
export function modelFailed(timeout = false): LearningDomainError {
  return timeout
    ? new LearningDomainError('MODEL_FAILED', '模型生成超时，请重试。', { httpStatus: 504 })
    : new LearningDomainError('MODEL_FAILED');
}

/** 回答 Agent 预检或配置不可用。 */
export function agentUnavailable(message?: string): LearningDomainError {
  return new LearningDomainError('AGENT_UNAVAILABLE', message);
}

/** 回答 Agent 运行失败，`timeout` 为真时以 504 表示总时限到期。 */
export function agentFailed(timeout = false): LearningDomainError {
  return timeout
    ? new LearningDomainError('AGENT_FAILED', '回答生成超时，请重试或取消。', { httpStatus: 504 })
    : new LearningDomainError('AGENT_FAILED');
}

/** 模型输出在允许的修复后仍无效。`details.issues` 为校验问题列表。 */
export function modelOutputInvalid(details?: ErrorDetails): LearningDomainError {
  return new LearningDomainError('MODEL_OUTPUT_INVALID', undefined, details);
}
