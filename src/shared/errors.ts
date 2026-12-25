import type { ValidationIssue } from "./types";

/**
 * 共享错误码、HTTP 状态、可重试标记与接口错误包络。
 *
 * 错误消息只描述当前状态与下一步操作，不包含堆栈、提供方原文或密钥。
 */

/** 稳定错误码。 */
export const ERROR_CODES = [
  "BAD_REQUEST",
  "NOT_FOUND",
  "REVISION_CONFLICT",
  "IDEMPOTENCY_KEY_REUSED",
  "NOT_DUE",
  "PRECONDITION_FAILED",
  "PAYLOAD_TOO_LARGE",
  "EXPORT_TOO_LARGE",
  "IMPORT_INVALID",
  "STORAGE_FAILED",
  "STORAGE_UNAVAILABLE",
  "MODEL_NOT_CONFIGURED",
  "MODEL_FAILED",
  "AGENT_UNAVAILABLE",
  "AGENT_FAILED",
  "MODEL_OUTPUT_INVALID",
  "INTERNAL",
] as const;

/** 错误码字面量联合。 */
export type ErrorCode = (typeof ERROR_CODES)[number];

/** 错误的附加信息。不同错误码使用不同字段。 */
export interface ErrorDetails {
  /** 当前已提交的数据版本，用于 `REVISION_CONFLICT`。 */
  currentRevision?: number;
  /** 写入结果无法判定时为 `unknown`，用于 `STORAGE_UNAVAILABLE`。 */
  outcome?: "unknown";
  /** 请求或数据校验产生的问题列表。 */
  issues?: ValidationIssue[];
  [key: string]: unknown;
}

/** 接口错误响应中的错误体。 */
export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  retryable: boolean;
  details?: ErrorDetails;
}

/** 接口失败响应。 */
export interface ApiFailure {
  ok: false;
  error: ApiErrorBody;
}

/** 错误码允许的 HTTP 状态集合。`MODEL_FAILED` 与 `AGENT_FAILED` 的超时使用 504。 */
export const ERROR_HTTP_STATUSES = {
  BAD_REQUEST: [400],
  NOT_FOUND: [404],
  REVISION_CONFLICT: [409],
  IDEMPOTENCY_KEY_REUSED: [409],
  NOT_DUE: [409],
  PRECONDITION_FAILED: [422],
  PAYLOAD_TOO_LARGE: [413],
  EXPORT_TOO_LARGE: [413],
  IMPORT_INVALID: [422],
  STORAGE_FAILED: [503],
  STORAGE_UNAVAILABLE: [503],
  MODEL_NOT_CONFIGURED: [503],
  MODEL_FAILED: [502, 504],
  AGENT_UNAVAILABLE: [503],
  AGENT_FAILED: [502, 504],
  MODEL_OUTPUT_INVALID: [422],
  INTERNAL: [500],
} as const satisfies Record<ErrorCode, readonly number[]>;

/** 错误码的默认 HTTP 状态。超时场景按 `ERROR_HTTP_STATUSES` 选择 504。 */
export const ERROR_HTTP_STATUS = Object.fromEntries(
  ERROR_CODES.map((code) => [code, ERROR_HTTP_STATUSES[code][0]]),
) as Record<ErrorCode, number>;

/** 错误码是否默认可重试。 */
export const ERROR_RETRYABLE: Record<ErrorCode, boolean> = {
  BAD_REQUEST: false,
  NOT_FOUND: false,
  REVISION_CONFLICT: false,
  IDEMPOTENCY_KEY_REUSED: false,
  NOT_DUE: false,
  PRECONDITION_FAILED: false,
  PAYLOAD_TOO_LARGE: false,
  EXPORT_TOO_LARGE: false,
  IMPORT_INVALID: false,
  STORAGE_FAILED: true,
  STORAGE_UNAVAILABLE: true,
  MODEL_NOT_CONFIGURED: false,
  MODEL_FAILED: true,
  AGENT_UNAVAILABLE: false,
  AGENT_FAILED: true,
  MODEL_OUTPUT_INVALID: true,
  INTERNAL: false,
};

/** 错误码默认消息。调用方可提供更具体的消息。 */
export const DEFAULT_ERROR_MESSAGES: Record<ErrorCode, string> = {
  BAD_REQUEST: "请求参数无效。",
  NOT_FOUND: "未找到对应的学习数据。",
  REVISION_CONFLICT: "学习数据已被更新，请刷新后重试。",
  IDEMPOTENCY_KEY_REUSED: "请求标识已用于不同的操作。",
  NOT_DUE: "该复习问题尚未到期。",
  PRECONDITION_FAILED: "当前数据状态不满足操作前提，请刷新后重试。",
  PAYLOAD_TOO_LARGE: "请求内容超过大小限制。",
  EXPORT_TOO_LARGE: "学习数据超过导出大小限制，无法生成归档。",
  IMPORT_INVALID: "导入文件无效或已损坏，学习数据未改变。",
  STORAGE_FAILED: "学习数据保存失败，请重试。",
  STORAGE_UNAVAILABLE: "学习数据存储暂不可用，请先查询确认数据状态。",
  MODEL_NOT_CONFIGURED: "默认模型尚未配置，请检查 DSH 模型设置。",
  MODEL_FAILED: "模型生成失败，请重试。",
  AGENT_UNAVAILABLE:
    "回答 Agent 暂不可用，请检查预设、权限、沙箱与网页工具设置。",
  AGENT_FAILED: "回答生成失败，请重试。",
  MODEL_OUTPUT_INVALID: "模型输出无效，请重新生成。",
  INTERNAL: "服务器内部错误。",
};

/** 领域操作失败。纯函数抛出该错误，Host 将其映射为稳定错误码与 HTTP 状态。 */
export class LearningDomainError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly details?: ErrorDetails;

  /**
   * @param code 稳定错误码。
   * @param message 可读中文消息，省略时使用错误码默认消息。
   * @param details 附加信息，不包含敏感内容。
   */
  constructor(code: ErrorCode, message?: string, details?: ErrorDetails) {
    super(message ?? DEFAULT_ERROR_MESSAGES[code]);
    this.name = "LearningDomainError";
    this.code = code;
    this.retryable = ERROR_RETRYABLE[code];
    if (details !== undefined) {
      this.details = details;
    }
  }

  /** 转换为接口错误体。 */
  toErrorBody(): ApiErrorBody {
    const body: ApiErrorBody = {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
    };
    if (this.details !== undefined) {
      body.details = this.details;
    }
    return body;
  }
}

/** 判断错误是否为领域操作失败。 */
export function isLearningDomainError(
  error: unknown,
): error is LearningDomainError {
  return error instanceof LearningDomainError;
}

/** 构造接口错误体。省略消息时使用错误码默认消息。 */
export function createApiErrorBody(
  code: ErrorCode,
  message?: string,
  details?: ErrorDetails,
): ApiErrorBody {
  const body: ApiErrorBody = {
    code,
    message: message ?? DEFAULT_ERROR_MESSAGES[code],
    retryable: ERROR_RETRYABLE[code],
  };
  if (details !== undefined) {
    body.details = details;
  }
  return body;
}

/** 将任意异常转换为可外发的失败响应。未知异常按 `INTERNAL` 处理，不泄露原始消息。 */
export function toApiFailure(error: unknown): ApiFailure {
  if (isLearningDomainError(error)) {
    return { ok: false, error: error.toErrorBody() };
  }
  return { ok: false, error: createApiErrorBody("INTERNAL") };
}
