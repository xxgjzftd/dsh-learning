import {
  DEFAULT_ERROR_MESSAGES,
  ERROR_CODES,
  ERROR_RETRYABLE,
  type CommitData,
  type ErrorCode,
  type ErrorDetails,
  type GenerateDataFor,
  type GenerationInputFor,
  type GenerationTask,
  type LearningSnapshot,
  type Mutation,
  type MutationResult,
} from '../shared/pure';

/**
 * 学习 Host 的唯一 fetch 模块。
 *
 * 所有请求使用同源相对路径 `api/dsh-learning/...`，携带浏览器 IANA 时区，解析
 * `{ ok, ... }` 包络并保留错误码、可重试标记与详情。ZIP 响应以 Blob 返回，导入请求体为
 * 原始 ZIP 字节。取消通过 AbortSignal 传播。本模块不访问 DOM 或 localStorage。
 */

/** 可注入的 fetch 形状。 */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** 浏览器时区来源。 */
export type TimeZoneSource = () => string;

/** `LearningApi` 构造选项。 */
export interface LearningApiOptions {
  /** 注入的 fetch，省略时使用全局 fetch。 */
  fetch?: FetchLike;
  /** 时区来源，省略时每次请求读取浏览器 IANA 时区。 */
  timeZone?: TimeZoneSource;
  /** 相对路由前缀，默认 `api/dsh-learning`。 */
  basePath?: string;
}

/** 单次请求选项。 */
export interface LearningRequestOptions {
  signal?: AbortSignal;
}

/** 读取当前浏览器 IANA 时区，无法取得时回退 UTC。 */
export function browserTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof zone === 'string' && zone.trim().length > 0) {
      return zone;
    }
  } catch {
    // 无 Intl 时区信息时使用 UTC。
  }
  return 'UTC';
}

/** API 错误的类别。 */
export type LearningApiErrorKind = 'api' | 'network' | 'protocol' | 'aborted';

/**
 * 学习 API 错误。
 *
 * `kind` 区分 Host 错误包络、网络失败、响应格式错误与取消。`code` 仅对 `api` 类别存在，
 * 其余类别为 null。`unknownOutcome` 只对 `STORAGE_UNAVAILABLE` 且 `details.outcome` 为
 * `unknown` 的包络为真，控制器按具体操作决定网络失败是否也属于结果未知。
 */
export class LearningApiError extends Error {
  readonly kind: LearningApiErrorKind;
  readonly code: ErrorCode | null;
  readonly retryable: boolean;
  readonly details: ErrorDetails | undefined;
  readonly status: number | null;
  readonly unknownOutcome: boolean;

  constructor(
    kind: LearningApiErrorKind,
    message: string,
    options: {
      code?: ErrorCode | null;
      retryable?: boolean;
      details?: ErrorDetails;
      status?: number | null;
      unknownOutcome?: boolean;
    } = {},
  ) {
    super(message);
    this.name = 'LearningApiError';
    this.kind = kind;
    this.code = options.code ?? null;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
    this.status = options.status ?? null;
    this.unknownOutcome =
      options.unknownOutcome === true ||
      (this.code === 'STORAGE_UNAVAILABLE' && options.details?.outcome === 'unknown');
  }
}

/** 判断错误是否为取消。取消不形成错误提示。 */
export function isAbortError(error: unknown): boolean {
  if (error instanceof LearningApiError) {
    return error.kind === 'aborted';
  }
  if (error instanceof DOMException) {
    return error.name === 'AbortError';
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

/** 生成请求的请求体，任务与输入按任务配对。 */
export type GenerateApiRequest<T extends GenerationTask = GenerationTask> = {
  [K in T]: {
    expectedRevision: number;
    task: K;
    input: GenerationInputFor<K>;
  };
}[T];

/** 提交请求的请求体，`timeZone` 省略时读取浏览器时区。 */
export interface CommitApiRequest {
  expectedRevision: number;
  requestId: string;
  mutation: Mutation;
  timeZone?: string;
}

/** 导入请求的请求体，`timeZone` 省略时读取浏览器时区。 */
export interface ImportApiRequest {
  expectedRevision: number;
  requestId: string;
  /** 原始 ZIP 字节。 */
  archive: Blob | ArrayBuffer | Uint8Array;
  timeZone?: string;
}

/** 查询请求。 */
export interface QueryApiRequest {
  timeZone?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value);
}

function abortedError(): LearningApiError {
  return new LearningApiError('aborted', '请求已取消。');
}

function networkError(): LearningApiError {
  return new LearningApiError('network', '网络连接失败，请检查网络后重试。', {
    retryable: true,
  });
}

function protocolError(message = '学习服务返回了无法识别的响应。'): LearningApiError {
  return new LearningApiError('protocol', message);
}

function failureFromBody(body: unknown, status: number): LearningApiError | null {
  if (!isRecord(body) || body.ok !== false || !isRecord(body.error)) {
    return null;
  }
  const raw = body.error;
  const code = isErrorCode(raw.code) ? raw.code : null;
  const fallback = code === null ? '学习服务请求失败。' : DEFAULT_ERROR_MESSAGES[code];
  const message =
    typeof raw.message === 'string' && raw.message.trim().length > 0 ? raw.message : fallback;
  const retryable =
    typeof raw.retryable === 'boolean' ? raw.retryable : code === null ? false : ERROR_RETRYABLE[code];
  const details = isRecord(raw.details) ? (raw.details as ErrorDetails) : undefined;
  return new LearningApiError('api', message, {
    code,
    retryable,
    details,
    status,
  });
}

function failureFromStatus(status: number): LearningApiError {
  const retryable = status >= 500;
  const message =
    status === 413
      ? '请求内容超过大小限制。'
      : retryable
        ? `学习服务暂时不可用（HTTP ${status}），请重试。`
        : `学习服务请求失败（HTTP ${status}）。`;
  // A gateway/proxy 5xx without a Host error envelope may arrive after a write was
  // committed. Callers treat writes and imports with this marker as outcome-unknown
  // instead of assuming they were rejected.
  return new LearningApiError('api', message, { retryable, status, unknownOutcome: retryable });
}

function parseJson(text: string): unknown {
  if (text.trim().length === 0) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function successData<T>(body: unknown): T {
  if (!isRecord(body) || body.ok !== true || !('data' in body)) {
    throw protocolError();
  }
  return body.data as T;
}

function assertSnapshot(value: unknown): LearningSnapshot {
  if (
    !isRecord(value) ||
    typeof value.revision !== 'number' ||
    typeof value.today !== 'string' ||
    typeof value.timeZone !== 'string' ||
    !isRecord(value.data)
  ) {
    throw protocolError('学习服务返回的快照格式无效。');
  }
  return value as unknown as LearningSnapshot;
}

/**
 * 学习 API。
 *
 * 构造时注入 fetch 与时区来源。每个方法在请求失败时抛出 `LearningApiError`，取消时抛出
 * `kind: 'aborted'` 的错误。调用方不得把取消显示为错误。
 */
export class LearningApi {
  private readonly fetchImpl: FetchLike | null;
  private readonly timeZoneSource: TimeZoneSource;
  private readonly basePath: string;

  constructor(options: LearningApiOptions = {}) {
    this.fetchImpl =
      options.fetch ??
      (typeof globalThis.fetch === 'function'
        ? (input, init) => globalThis.fetch(input, init)
        : null);
    this.timeZoneSource = options.timeZone ?? browserTimeZone;
    this.basePath = (options.basePath ?? 'api/dsh-learning').replace(/\/+$/, '');
  }

  /** 读取当前请求使用的 IANA 时区。 */
  timeZone(): string {
    const zone = this.timeZoneSource();
    return typeof zone === 'string' && zone.trim().length > 0 ? zone : 'UTC';
  }

  /** 查询学习快照。 */
  async query(
    request: QueryApiRequest = {},
    options: LearningRequestOptions = {},
  ): Promise<LearningSnapshot> {
    const body = await this.sendJson(
      'query',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ timeZone: request.timeZone ?? this.timeZone() }),
      },
      options.signal,
    );
    return assertSnapshot(successData<unknown>(body));
  }

  /** 提交变更。`expectedRevision`、`requestId` 与 `mutation` 原样发送。 */
  async commit(
    request: CommitApiRequest,
    options: LearningRequestOptions = {},
  ): Promise<CommitData> {
    const body = await this.sendJson(
      'commit',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          expectedRevision: request.expectedRevision,
          requestId: request.requestId,
          timeZone: request.timeZone ?? this.timeZone(),
          mutation: request.mutation,
        }),
      },
      options.signal,
    );
    const data = successData<unknown>(body);
    if (!isRecord(data) || !isRecord(data.result)) {
      throw protocolError('学习服务返回的提交结果格式无效。');
    }
    const snapshot = assertSnapshot(data.snapshot);
    return { snapshot, result: data.result as MutationResult };
  }

  /** 调用模型生成草稿。生成不写学习数据。 */
  async generate<T extends GenerationTask>(
    request: GenerateApiRequest<T>,
    options: LearningRequestOptions = {},
  ): Promise<GenerateDataFor<T>> {
    const body = await this.sendJson(
      'generate',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          expectedRevision: request.expectedRevision,
          task: request.task,
          input: request.input,
        }),
      },
      options.signal,
    );
    const data = successData<unknown>(body);
    if (
      !isRecord(data) ||
      typeof data.baseRevision !== 'number' ||
      !('result' in data)
    ) {
      throw protocolError('学习服务返回的生成结果格式无效。');
    }
    return data as unknown as GenerateDataFor<T>;
  }

  /** 导出 ZIP。失败时抛出携带 Host 错误包络的 `LearningApiError`。 */
  async exportArchive(options: LearningRequestOptions = {}): Promise<Blob> {
    const response = await this.send('export', {
      method: 'GET',
      headers: { accept: 'application/zip, application/json' },
      cache: 'no-store',
    }, options.signal);
    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok || contentType.includes('application/json')) {
      const text = await this.readText(response, options.signal);
      const body = parseJson(text);
      const failure = failureFromBody(body, response.status);
      if (failure !== null) {
        throw failure;
      }
      if (!response.ok) {
        throw failureFromStatus(response.status);
      }
      throw protocolError('学习服务返回了非归档响应。');
    }
    try {
      return await response.blob();
    } catch (error) {
      if (options.signal?.aborted) {
        throw abortedError();
      }
      throw error instanceof LearningApiError ? error : networkError();
    }
  }

  /** 上传原始 ZIP 并确认导入。 */
  async importArchive(
    request: ImportApiRequest,
    options: LearningRequestOptions = {},
  ): Promise<LearningSnapshot> {
    const params = new URLSearchParams({
      expectedRevision: String(request.expectedRevision),
      requestId: request.requestId,
      confirm: 'true',
      timeZone: request.timeZone ?? this.timeZone(),
    });
    const body = await this.sendJson(
      `import?${params.toString()}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/zip', accept: 'application/json' },
        body: request.archive as BodyInit,
      },
      options.signal,
    );
    const data = successData<unknown>(body);
    if (!isRecord(data) || !('snapshot' in data)) {
      throw protocolError('学习服务返回的导入结果格式无效。');
    }
    return assertSnapshot(data.snapshot);
  }

  private endpoint(path: string): string {
    return `${this.basePath}/${path}`;
  }

  private async send(
    path: string,
    init: RequestInit,
    signal?: AbortSignal,
  ): Promise<Response> {
    if (signal?.aborted) {
      throw abortedError();
    }
    if (this.fetchImpl === null) {
      throw new LearningApiError('network', '当前环境不支持网络请求。', { retryable: true });
    }
    try {
      const response = await this.fetchImpl(this.endpoint(path), {
        ...init,
        credentials: 'same-origin',
        ...(signal === undefined ? {} : { signal }),
      });
      return response;
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) {
        throw abortedError();
      }
      if (error instanceof LearningApiError) {
        throw error;
      }
      throw networkError();
    }
  }

  private async readText(response: Response, signal?: AbortSignal): Promise<string> {
    try {
      return await response.text();
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) {
        throw abortedError();
      }
      if (error instanceof LearningApiError) {
        throw error;
      }
      throw networkError();
    }
  }

  private async sendJson(
    path: string,
    init: RequestInit,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const response = await this.send(path, init, signal);
    const text = await this.readText(response, signal);
    const body = parseJson(text);
    if (!response.ok) {
      const failure = failureFromBody(body, response.status);
      if (failure !== null) {
        throw failure;
      }
      throw failureFromStatus(response.status);
    }
    if (body === undefined) {
      throw protocolError();
    }
    return body;
  }
}

/** 创建默认 API。 */
export function createLearningApi(options: LearningApiOptions = {}): LearningApi {
  return new LearningApi(options);
}
