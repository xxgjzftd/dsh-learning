import {
  ERROR_HTTP_STATUS,
  ERROR_HTTP_STATUSES,
  IMPORT_REQUEST_MAX_BYTES,
  JSON_REQUEST_MAX_BYTES,
  LearningDomainError,
  commitRequestSchema,
  generateRequestSchema,
  importRequestSchema,
  isLearningDomainError,
  queryRequestSchema,
  toApiFailure,
  toValidationIssues,
} from '../shared';
import type {
  CommitData,
  CommitRequest,
  ErrorDetails,
  GenerateData,
  GenerateRequest,
  ImportData,
  LearningData,
  LearningSnapshot,
} from '../shared';
import type { ImportDataRequest } from './learning';

/**
 * Host HTTP 接口。
 *
 * 五个处理器与 `ctx.connection.fetch.register` 的 exact Fetch 路由一一对应，不依赖 Cordis，
 * 测试可直接构造 `Request` 调用。请求体按流读取并自行限制大小，JSON 上限为 1 MiB，导入
 * ZIP 上限为 32 MiB。成功响应使用 `{ ok: true, data }`，失败响应使用
 * `{ ok: false, error }`。导出成功返回 ZIP 字节，导出失败仍返回错误包络。请求信号中止时处理器以 `AbortError`
 * 拒绝，不返回草稿或取消错误响应。
 */

/** 学习接口路径。 */
export const LEARNING_API_PATHS = {
  query: '/api/dsh-learning/query',
  generate: '/api/dsh-learning/generate',
  commit: '/api/dsh-learning/commit',
  export: '/api/dsh-learning/export',
  import: '/api/dsh-learning/import',
} as const;

/** 单个接口处理器。 */
export type LearningHandler = (request: Request) => Promise<Response>;

/** 五个接口处理器。名称与路径一一对应。 */
export interface LearningHandlers {
  /** `POST /api/dsh-learning/query`。 */
  query: LearningHandler;
  /** `POST /api/dsh-learning/generate`。 */
  generate: LearningHandler;
  /** `POST /api/dsh-learning/commit`。 */
  commit: LearningHandler;
  /** `GET /api/dsh-learning/export`。 */
  export: LearningHandler;
  /** `POST /api/dsh-learning/import`。 */
  import: LearningHandler;
}

/**
 * 接口使用的学习服务端口。
 *
 * 与 `LearningStore` 的公开方法同形。`open()` 幂等，`snapshot()` 同步读取，`whenIdle()`
 * 等待当前写队列清空。
 */
export interface LearningStorePort {
  /** 打开存储并加载、校验当前状态，已打开时直接返回。 */
  open(): Promise<void>;
  /** 等待当前写队列清空，不触发写入。 */
  whenIdle(): Promise<void>;
  /** 读取当前只读快照，不修改状态。 */
  snapshot(timeZone: string): LearningSnapshot;
  /** 串行提交一条变更，返回新快照与本次结果。 */
  commit(request: CommitRequest): Promise<CommitData>;
  /** 校验并以一次写入替换全部学习数据，返回替换后的快照。 */
  importData(request: ImportDataRequest): Promise<ImportData>;
}

/** 接口使用的生成服务端口。生成不写学习状态。 */
export interface LearningGenerationPort {
  /** 按任务生成草稿，取消通过 `signal` 传播。 */
  generate(request: GenerateRequest, signal: AbortSignal): Promise<GenerateData>;
}

/** 接口使用的归档服务端口。归档不写磁盘、不修改状态。 */
export interface LearningArchivePort {
  /** 生成 ZIP 字节，超过归档预算时抛 `EXPORT_TOO_LARGE`。 */
  buildArchive(data: LearningData, exportedAt: Date | string): Uint8Array;
  /** 读取并校验 ZIP 归档，返回学习数据，无效时抛 `IMPORT_INVALID`。 */
  readArchive(bytes: Uint8Array): LearningData;
}

/** Host 时钟，提供导出时间。 */
export type LearningApiClock = () => Date | string | number;

/** `createHandlers` 依赖。 */
export interface LearningHandlerDependencies {
  /** 学习服务。 */
  readonly store: LearningStorePort;
  /** 生成服务。 */
  readonly generation: LearningGenerationPort;
  /** 归档服务。 */
  readonly archive: LearningArchivePort;
  /** Host 时钟，用于导出时间。 */
  readonly clock: LearningApiClock;
  /**
   * 插件卸载信号，可省略。
   *
   * 中止后处理器不再为读取快照而重新打开存储，请求信号仍用于生成取消。
   */
  readonly signal?: AbortSignal;
}

/** 与 DSH exact Fetch 路由同形的描述。 */
export interface LearningFetchRoute {
  /** `/api` 下的绝对路径。 */
  readonly path: string;
  /** 路由拥有的方法，其他方法不进入该路由。 */
  readonly methods: readonly ('GET' | 'POST')[];
  /** 请求体模式，本插件请求体路由使用 `streaming` 以自行限制大小。 */
  readonly requestBody: 'buffered' | 'streaming';
  /** 处理已认证的请求并返回响应。 */
  readonly fetch: LearningHandler;
}

interface JsonRequestSchema<T> {
  safeParse(value: unknown):
    | { success: true; data: T }
    | { success: false; error: Parameters<typeof toValidationIssues>[0] };
}

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store' },
  });
}

function successResponse(data: unknown): Response {
  return jsonResponse({ ok: true, data });
}

/** 解析错误码的 HTTP 状态，`details.httpStatus === 504` 仅对允许 504 的错误码生效。 */
function errorStatus(error: LearningDomainError): number {
  const allowed: readonly number[] = ERROR_HTTP_STATUSES[error.code];
  return error.details?.httpStatus === 504 && allowed.includes(504)
    ? 504
    : ERROR_HTTP_STATUS[error.code];
}

/** 将异常转换为错误包络。未知异常只返回稳定的 `INTERNAL`，不回显原始消息。 */
function failureResponse(error: unknown): Response {
  const failure = toApiFailure(error);
  let status = ERROR_HTTP_STATUS[failure.error.code];
  if (isLearningDomainError(error)) {
    status = errorStatus(error);
    if (failure.error.details !== undefined) {
      const details: ErrorDetails = { ...failure.error.details };
      delete details.httpStatus;
      if (Object.keys(details).length > 0) {
        failure.error.details = details;
      } else {
        delete failure.error.details;
      }
    }
  }
  return jsonResponse(failure, status);
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object'
    && error !== null
    && (error as { name?: unknown }).name === 'AbortError'
  );
}

/** 以请求已取消结束调用。信号自带原因时沿用，否则抛出 `AbortError`。 */
function throwCancelled(signal: AbortSignal): never {
  if (signal.aborted) {
    throw signal.reason ?? new DOMException('请求已取消。', 'AbortError');
  }
  throw new DOMException('请求已取消。', 'AbortError');
}

/**
 * 统一处理取消与错误映射。请求已中止或异常表示取消时以 `AbortError` 拒绝，
 * 不形成错误响应。其余异常转换为错误包络。
 */
async function runHandler(
  request: Request,
  shutdown: AbortSignal | undefined,
  work: () => Promise<Response>,
): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (request.signal.aborted || shutdown?.aborted === true || isAbortError(error)) {
      throwCancelled(request.signal);
    }
    return failureResponse(error);
  }
}

function concatBytes(chunks: readonly Uint8Array[], total: number): Uint8Array {
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function payloadTooLarge(label: string, limit: number): LearningDomainError {
  return new LearningDomainError('PAYLOAD_TOO_LARGE', `${label}超过 ${limit} 字节上限。`);
}

/**
 * 按流读取请求体，超过 `limit` 时抛出 `PAYLOAD_TOO_LARGE`。
 *
 * 超限后不继续读取，调用方由 DSH 桥接关闭连接。读取异常在未取消时映射为 `BAD_REQUEST`。
 */
async function readRequestBody(
  request: Request,
  limit: number,
  label: string,
): Promise<Uint8Array> {
  request.signal.throwIfAborted();
  const declared = request.headers.get('content-length');
  if (declared !== null && /^\d+$/.test(declared.trim()) && Number(declared) > limit) {
    throw payloadTooLarge(label, limit);
  }
  const body = request.body;
  if (body === null) {
    return new Uint8Array(0);
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      if (total > limit) {
        throw payloadTooLarge(label, limit);
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof LearningDomainError) {
      throw error;
    }
    if (request.signal.aborted) {
      request.signal.throwIfAborted();
    }
    throw new LearningDomainError('BAD_REQUEST', '读取请求内容失败。');
  } finally {
    reader.releaseLock();
  }
  return concatBytes(chunks, total);
}

/** 读取并解析 JSON 请求体。读取失败、空内容与非法 JSON 均为 `BAD_REQUEST`。 */
async function readJsonBody(
  request: Request,
  limit: number,
): Promise<unknown> {
  const bytes = await readRequestBody(request, limit, '请求内容');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new LearningDomainError('BAD_REQUEST', '请求内容不是有效的 UTF-8 文本。');
  }
  if (text.trim().length === 0) {
    throw new LearningDomainError('BAD_REQUEST', '请求内容不能为空。');
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new LearningDomainError('BAD_REQUEST', '请求内容不是有效的 JSON。');
  }
}

function parseRequest<T>(
  schema: JsonRequestSchema<T>,
  value: unknown,
  message: string,
): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new LearningDomainError('BAD_REQUEST', message, {
      issues: toValidationIssues(parsed.error, 'request'),
    });
  }
  return parsed.data;
}

/**
 * 读取快照。存储未打开或状态待重新加载时先等待写队列，再调用 `open()` 并重试一次。
 *
 * 只有 `STORAGE_UNAVAILABLE` 会触发重载，其他错误原样抛出。
 */
async function readSnapshot(
  store: LearningStorePort,
  timeZone: string,
  shutdown?: AbortSignal,
): Promise<LearningSnapshot> {
  try {
    return store.snapshot(timeZone);
  } catch (error) {
    if (!isLearningDomainError(error) || error.code !== 'STORAGE_UNAVAILABLE') {
      throw error;
    }
    const outcomeUnknown = error.details?.outcome === 'unknown';
    await store.whenIdle();
    shutdown?.throwIfAborted();
    try {
      await store.open();
    } catch (openError) {
      throw outcomeUnknown ? error : openError;
    }
    shutdown?.throwIfAborted();
    return store.snapshot(timeZone);
  }
}

function exportTime(clock: LearningApiClock): Date | string {
  const now = clock();
  return typeof now === 'number' ? new Date(now) : now;
}

/**
 * 创建五个接口处理器。
 *
 * 处理器不读环境、不依赖 Cordis，所有存储、生成、归档与时钟行为均来自依赖。处理器可
 * 直接接收 `Request` 并返回 `Response`，供测试与 DSH exact Fetch 路由共用。
 *
 * @param dependencies 学习服务、生成服务、归档服务与 Host 时钟。
 * @returns `query`、`generate`、`commit`、`export`、`import` 五个处理器。
 */
export function createHandlers(
  dependencies: LearningHandlerDependencies,
): LearningHandlers {
  const { store, generation, archive, clock, signal: shutdown } = dependencies;

  return {
    query: (request) =>
      runHandler(request, shutdown, async () => {
        request.signal.throwIfAborted();
        const body = await readJsonBody(request, JSON_REQUEST_MAX_BYTES);
        const parsed = parseRequest(queryRequestSchema, body, '查询请求无效。');
        // A query made after an uncertain write/import must observe writes that
        // were already accepted by this Host before the snapshot is taken.
        await store.whenIdle();
        request.signal.throwIfAborted();
        const snapshot = await readSnapshot(store, parsed.timeZone, shutdown);
        request.signal.throwIfAborted();
        return successResponse(snapshot);
      }),

    generate: (request) =>
      runHandler(request, shutdown, async () => {
        request.signal.throwIfAborted();
        const body = await readJsonBody(request, JSON_REQUEST_MAX_BYTES);
        const parsed = parseRequest(generateRequestSchema, body, '生成请求无效。');
        const data = await generation.generate(parsed as GenerateRequest, request.signal);
        request.signal.throwIfAborted();
        return successResponse(data);
      }),

    commit: (request) =>
      runHandler(request, shutdown, async () => {
        request.signal.throwIfAborted();
        const body = await readJsonBody(request, JSON_REQUEST_MAX_BYTES);
        const parsed = parseRequest(commitRequestSchema, body, '提交请求无效。');
        const data = await store.commit(parsed);
        return successResponse(data);
      }),

    export: (request) =>
      runHandler(request, shutdown, async () => {
        request.signal.throwIfAborted();
        await store.whenIdle();
        request.signal.throwIfAborted();
        const snapshot = await readSnapshot(store, 'UTC', shutdown);
        request.signal.throwIfAborted();
        const bytes = archive.buildArchive(snapshot.data, exportTime(clock));
        const body = new Uint8Array(bytes);
        return new Response(body, {
          status: 200,
          headers: {
            'content-type': 'application/zip',
            'content-length': String(body.byteLength),
            'cache-control': 'no-store',
          },
        });
      }),

    import: (request) =>
      runHandler(request, shutdown, async () => {
        request.signal.throwIfAborted();
        const query = Object.fromEntries(new URL(request.url).searchParams);
        const parsed = parseRequest(importRequestSchema, query, '导入请求参数无效。');
        const bytes = await readRequestBody(request, IMPORT_REQUEST_MAX_BYTES, '导入文件');
        const data = archive.readArchive(bytes);
        const result = await store.importData({
          expectedRevision: parsed.expectedRevision,
          requestId: parsed.requestId,
          timeZone: parsed.timeZone,
          data,
        });
        return successResponse(result);
      }),
  };
}

/**
 * 创建五条 exact Fetch 路由描述。
 *
 * 请求体路由使用流式模式，由处理器自行限制大小，导出为无请求体的 GET。路径与
 * `LEARNING_API_PATHS` 一致。
 */
export function createRoutes(
  handlers: LearningHandlers,
): readonly LearningFetchRoute[] {
  return [
    {
      path: LEARNING_API_PATHS.query,
      methods: ['POST'],
      requestBody: 'streaming',
      fetch: handlers.query,
    },
    {
      path: LEARNING_API_PATHS.generate,
      methods: ['POST'],
      requestBody: 'streaming',
      fetch: handlers.generate,
    },
    {
      path: LEARNING_API_PATHS.commit,
      methods: ['POST'],
      requestBody: 'streaming',
      fetch: handlers.commit,
    },
    {
      path: LEARNING_API_PATHS.export,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: handlers.export,
    },
    {
      path: LEARNING_API_PATHS.import,
      methods: ['POST'],
      requestBody: 'streaming',
      fetch: handlers.import,
    },
  ];
}
