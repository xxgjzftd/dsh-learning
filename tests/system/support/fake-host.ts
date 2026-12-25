import {
  LearningDomainError,
  type DiagramGenerationResult,
  type ErrorCode,
  type ErrorDetails,
  type GenerateData,
  type GenerateRequest,
  type GenerationResult,
  type GenerationTask,
  type LearningData,
  type LearningSnapshot,
  type LearningState,
  type Mutation,
  type MutationResult,
  type ReviewDraft,
  type SummaryDraft,
} from '../../../src/shared'
import { createHandlers, type LearningHandlers } from '../../../src/host/api'
import {
  buildArchive as buildLearningArchive,
  readArchive as readLearningArchive,
} from '../../../src/host/archive'
import {
  createLearningStore,
  type LearningDomainSpec,
  type LearningStorageDomain,
  type LearningStorageFacility,
  type LearningStorageTable,
  type LearningStore,
} from '../../../src/host/learning'
import type { LearningArchivePort, LearningGenerationPort } from '../../../src/host/api'
import type { FetchLike } from '../../../src/client/api'

/**
 * 系统测试用 fake Host。
 *
 * 复用真实 `createHandlers`、`LearningStore` 与归档服务，只替换存储设施、模型生成与
 * 归档故障注入。请求经 `fetch` 进入同一组处理器与真实 Client API，不访问网络。
 * 所有时间、ID 与生成响应都由测试控制。
 */

/** 存储写入故障：写入前失败或写入成功后抛错。 */
export type PutFailureMode = 'before-write' | 'after-write'

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T | PromiseLike<T>) => void
  reject: (reason?: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: Deferred<T>['resolve']
  let reject!: Deferred<T>['reject']
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function abortError(): DOMException {
  return new DOMException('请求已取消。', 'AbortError')
}

/** 等待下一次 `put` 进入，并可手动放行。 */
export interface PutGate {
  /** 下一次 `put` 已开始执行时兑现。 */
  entered: Promise<void>
  /** 放行该次 `put`。可重复调用。 */
  release(): void
}

/** 一次导入响应故障。`afterApply` 为 true 时先由 Host 应用导入，再丢失响应。 */
export interface ImportResponseFault {
  kind: 'network' | 'gateway-5xx'
  /** 默认 true。为 false 时请求在到达 Host 处理器前失败。 */
  afterApply?: boolean
}

/**
 * 可注入故障的内存 `storageDomain`。
 *
 * 持久化记录保存在内存中，重启测试通过同一对象的状态重建 Host。`holdNextPut` 让下一次
 * 写入挂起，用来验证导出等待写队列完成。`failNextPut` 与 `failNextOpen` 组合可产生写入
 * 结果未知。
 */
export class SystemFakeStorage implements LearningStorageFacility {
  persisted: unknown
  openCalls = 0
  closeCalls = 0
  getCalls = 0
  putCalls = 0
  putHistory: LearningState[] = []
  private openFailures = 0
  private getFailures = 0
  private putFailures: PutFailureMode[] = []
  private putGates: Array<{
    entered: Deferred<void>
    released: Deferred<void>
  }> = []

  constructor(initial?: unknown) {
    this.persisted = initial === undefined ? undefined : structuredClone(initial)
  }

  failNextOpen(count = 1): void {
    this.openFailures += count
  }

  failNextGet(count = 1): void {
    this.getFailures += count
  }

  failNextPut(mode: PutFailureMode): void {
    this.putFailures.push(mode)
  }

  holdNextPut(): PutGate {
    const entered = deferred<void>()
    const released = deferred<void>()
    this.putGates.push({ entered, released })
    return {
      entered: entered.promise,
      release: () => released.resolve(undefined),
    }
  }

  state(): LearningState | undefined {
    return this.persisted === undefined
      ? undefined
      : (structuredClone(this.persisted) as LearningState)
  }

  async open(_spec: LearningDomainSpec): Promise<LearningStorageDomain> {
    this.openCalls += 1
    if (this.openFailures > 0) {
      this.openFailures -= 1
      throw new Error('模拟：存储领域打开失败。')
    }
    return {
      table: (name) => {
        if (name !== 'state') {
          throw new Error(`模拟：未知表 ${String(name)}。`)
        }
        return this.createTable()
      },
      close: async () => {
        this.closeCalls += 1
      },
    }
  }

  private createTable(): LearningStorageTable {
    return {
      get: () => {
        this.getCalls += 1
        if (this.getFailures > 0) {
          this.getFailures -= 1
          throw new Error('模拟：存储读取失败。')
        }
        return this.persisted === undefined ? undefined : structuredClone(this.persisted)
      },
      put: async (_key, value) => {
        const gate = this.putGates.shift()
        if (gate !== undefined) {
          gate.entered.resolve(undefined)
          await gate.released.promise
        }
        this.putCalls += 1
        const failure = this.putFailures.shift()
        if (failure === 'before-write') {
          throw new Error('模拟：写入前失败。')
        }
        this.persisted = structuredClone(value)
        this.putHistory.push(structuredClone(value))
        if (failure === 'after-write') {
          throw new Error('模拟：写入成功但响应丢失。')
        }
      },
    }
  }
}

/** 归档服务替身：真实归档实现加下一次导出超预算注入。 */
export class SystemArchive implements LearningArchivePort {
  buildCalls = 0
  readCalls = 0
  failNextBuild: LearningDomainError | null = null

  buildArchive(data: LearningData, exportedAt: Date | string): Uint8Array {
    this.buildCalls += 1
    const failure = this.failNextBuild
    if (failure !== null) {
      this.failNextBuild = null
      throw failure
    }
    return buildLearningArchive(data, exportedAt)
  }

  readArchive(bytes: Uint8Array): LearningData {
    this.readCalls += 1
    return readLearningArchive(bytes)
  }
}

/** 一次模型生成调用的记录。 */
export interface GenerationCall {
  index: number
  task: GenerationTask
  request: GenerateRequest
  signal: AbortSignal
  aborted: boolean
}

/** 脚本化生成处理的上下文。 */
export interface GenerationContext {
  call: GenerationCall
}

/** 脚本化生成处理器。 */
export type GenerationHandler = (
  request: GenerateRequest,
  context: GenerationContext,
) => GenerationResult | Promise<GenerationResult>

/** 一次挂起生成。测试可让它稍后完成或失败，取消时由调用记录断言中止。 */
export class GenerationGate {
  readonly entered: Deferred<void> = deferred<void>()
  private readonly settled: Deferred<GenerationResult> = deferred<GenerationResult>()
  private completed = false

  /** 生成调用已到达 Host 并开始等待时兑现。 */
  waitForCall(): Promise<void> {
    return this.entered.promise
  }

  /** 让挂起的生成返回给定结果。 */
  complete(result: GenerationResult): void {
    if (this.completed) {
      throw new Error('挂起生成已结束。')
    }
    this.completed = true
    this.settled.resolve(result)
  }

  /** 让挂起的生成抛出给定错误。 */
  fail(error: unknown): void {
    if (this.completed) {
      throw new Error('挂起生成已结束。')
    }
    this.completed = true
    this.settled.reject(error)
  }

  /** 读取等待中的结果，供生成端口内部使用。 */
  result(): Promise<GenerationResult> {
    return this.settled.promise
  }
}

type ScriptEntry =
  | { kind: 'handler'; handler: GenerationHandler }
  | { kind: 'hold'; gate: GenerationGate }

/** 默认生成结果：仅在测试未显式脚本化某次调用时使用。 */
export function defaultGenerationResult(request: GenerateRequest): GenerationResult {
  switch (request.task) {
    case 'answer-initial':
    case 'answer-followup':
    case 'answer-reexplain':
      return {
        markdown: '默认回答正文。',
        concepts: [],
        suggestedQuestions: [],
      }
    case 'diagram':
      return {
        applicable: true,
        spec: {
          kind: 'comparison',
          title: '默认图示',
          description: '默认图示说明',
          sourceQuotes: ['默认回答正文。'],
          columns: ['项目', '内容'],
          rows: [{ label: '默认行', cells: ['默认值', '说明'] }],
        },
      } satisfies DiagramGenerationResult
    case 'retell-evaluate':
      return {
        verdict: 'correct',
        basis: '默认评判依据',
        issues: [],
        insufficientEvidence: false,
      }
    case 'summary-draft':
      return { text: '默认摘要草稿' } satisfies SummaryDraft
    case 'review-draft':
      return {
        question: '默认复习问题',
        referenceAnswer: '默认参考答案',
        explanation: '默认解释',
      } satisfies ReviewDraft
  }
}

/**
 * 按任务顺序返回预置结果的生成端口。
 *
 * `script`/`reply`/`fail`/`hold` 都按任务入队。队列耗尽时使用默认合法结果。每次调用记录
 * 任务、输入、信号与是否被取消。返回的 `baseRevision` 取调用开始时的快照版本。
 */
export class ScriptedGeneration implements LearningGenerationPort {
  readonly calls: GenerationCall[] = []
  private readonly queues = new Map<GenerationTask, ScriptEntry[]>()
  private readonly revision: () => number

  constructor(revision: () => number) {
    this.revision = revision
  }

  script(task: GenerationTask, handler: GenerationHandler): this {
    const queue = this.queues.get(task) ?? []
    queue.push({ kind: 'handler', handler })
    this.queues.set(task, queue)
    return this
  }

  reply(task: GenerationTask, result: GenerationResult): this {
    return this.script(task, () => result)
  }

  fail(
    task: GenerationTask,
    code: ErrorCode,
    options: { message?: string; details?: ErrorDetails } = {},
  ): this {
    const error = new LearningDomainError(code, options.message, options.details)
    return this.script(task, () => {
      throw error
    })
  }

  hold(task: GenerationTask): GenerationGate {
    const gate = new GenerationGate()
    const queue = this.queues.get(task) ?? []
    queue.push({ kind: 'hold', gate })
    this.queues.set(task, queue)
    return gate
  }

  callsFor(task: GenerationTask): GenerationCall[] {
    return this.calls.filter((call) => call.task === task)
  }

  async generate(request: GenerateRequest, signal: AbortSignal): Promise<GenerateData> {
    const call: GenerationCall = {
      index: this.calls.length,
      task: request.task,
      request,
      signal,
      aborted: signal.aborted,
    }
    this.calls.push(call)
    signal.addEventListener(
      'abort',
      () => {
        call.aborted = true
      },
      { once: true },
    )
    const baseRevision = this.revision()
    const queue = this.queues.get(request.task) ?? []
    const entry = queue.shift()
    let result: GenerationResult
    if (entry === undefined) {
      result = defaultGenerationResult(request)
    } else if (entry.kind === 'hold') {
      entry.gate.entered.resolve(undefined)
      result = await entry.gate.result()
    } else {
      result = await entry.handler(request, { call })
    }
    return { baseRevision, result }
  }
}

/** 一次 Host HTTP 请求记录。 */
export interface HostRequestRecord {
  path: string
  method: string
  /** 原始查询串，供导入等带参数请求断言。 */
  search?: string
  body?: unknown
  importBytes?: number
}

/** fake Host 构造选项。 */
export interface SystemHostOptions {
  /** 初始数据或完整持久化状态。省略为空数据。 */
  initial?: LearningData | LearningState
  /** 初始数据包装为状态时的版本，默认 1。 */
  revision?: number
  /** Host 时钟，默认 `2026-01-10T04:00:00.000Z`。 */
  now?: string
  /** 新记录 ID 来源，默认按 `gen-0001` 递增。 */
  ids?: () => string
}

function isLearningState(value: LearningData | LearningState): value is LearningState {
  return 'revision' in value && 'data' in value
}

/**
 * 真实处理器加可控依赖的 fake Host。
 *
 * `fetch` 与 `LearningApi` 的 `FetchLike` 同形。`start()` 打开真实 `LearningStore`。
 * `commitAsOther` 直接经存储提交，模拟共享同一 Host 的第二标签页。
 */
export class SystemHost {
  readonly storage: SystemFakeStorage
  readonly store: LearningStore
  readonly generation: ScriptedGeneration
  readonly archive: SystemArchive
  readonly handlers: LearningHandlers
  readonly requests: HostRequestRecord[] = []
  readonly fetch: FetchLike

  private currentNow: string
  private generatedId = 0
  private otherRequestId = 0
  private requestSeq = 0
  private importResponseFault: ImportResponseFault | null = null

  constructor(options: SystemHostOptions = {}) {
    const initial = options.initial
    let persisted: LearningState | undefined
    if (initial !== undefined) {
      persisted = isLearningState(initial)
        ? structuredClone(initial)
        : {
            revision: options.revision ?? 1,
            data: structuredClone(initial),
            recentRequests: [],
          }
    }
    this.currentNow = options.now ?? '2026-01-10T04:00:00.000Z'
    this.storage = new SystemFakeStorage(persisted)
    const ids = options.ids ?? (() => `gen-${String(++this.generatedId).padStart(4, '0')}`)
    this.store = createLearningStore({
      storageDomain: this.storage,
      clock: () => this.currentNow,
      ids,
    })
    this.generation = new ScriptedGeneration(() => this.currentRevision())
    this.archive = new SystemArchive()
    this.handlers = createHandlers({
      store: this.store,
      generation: this.generation,
      archive: this.archive,
      clock: () => this.currentNow,
    })
    this.fetch = (input, init) => this.handleFetch(input, init)
  }

  /** Host 当前时钟。 */
  now(): string {
    return this.currentNow
  }

  /** 设置 Host 时钟。 */
  setNow(value: string): void {
    this.currentNow = value
  }

  /** 打开存储，必须在发起请求前调用。 */
  async start(): Promise<this> {
    await this.store.open()
    return this
  }

  /** 关闭存储。之后可用同一持久化状态新建 Host 模拟重启。 */
  async close(): Promise<void> {
    await this.store.close()
  }

  /** 以 Host 时钟在给定时区读取快照。 */
  snapshot(timeZone = 'Asia/Shanghai'): LearningSnapshot {
    return this.store.snapshot(timeZone)
  }

  /** 当前 revision，供生成端口计算 baseRevision。 */
  currentRevision(): number {
    return this.store.snapshot('UTC').revision
  }

  /** 生成跨页面、跨标签页唯一且确定的请求标识。 */
  nextRequestId(prefix = 'req'): string {
    this.requestSeq += 1
    return `${prefix}-${String(this.requestSeq).padStart(4, '0')}`
  }

  /** 让下一次导入返回网络错误或无包络 5xx。默认在 Host 应用导入之后丢失响应。 */
  failNextImportResponse(fault: ImportResponseFault): void {
    this.importResponseFault = fault
  }

  /** 直接经存储提交一条变更，模拟共享同一 Host 的第二标签页。 */
  async commitAsOther(mutation: Mutation, timeZone = 'Asia/Shanghai'): Promise<MutationResult> {
    const snapshot = this.store.snapshot(timeZone)
    this.otherRequestId += 1
    const result = await this.store.commit({
      expectedRevision: snapshot.revision,
      requestId: `other-${String(this.otherRequestId).padStart(4, '0')}`,
      timeZone,
      mutation,
    })
    return result.result
  }

  private async handleFetch(input: string, init?: RequestInit): Promise<Response> {
    const url = new URL(input, 'http://localhost/')
    const method = (init?.method ?? 'GET').toUpperCase()
    const record: HostRequestRecord = { path: url.pathname, method, search: url.search }
    this.requests.push(record)

    let body: BodyInit | undefined
    const rawBody = init?.body
    if (typeof rawBody === 'string') {
      body = rawBody
      try {
        record.body = JSON.parse(rawBody) as unknown
      } catch {
        // 非 JSON 请求体保持原样，不记录解析结果。
      }
    } else if (rawBody instanceof Blob) {
      const bytes = new Uint8Array(await rawBody.arrayBuffer())
      record.importBytes = bytes.byteLength
      body = bytes
    } else if (rawBody instanceof ArrayBuffer) {
      const bytes = new Uint8Array(rawBody)
      record.importBytes = bytes.byteLength
      body = bytes
    } else if (rawBody instanceof Uint8Array) {
      record.importBytes = rawBody.byteLength
      body = rawBody
    } else if (rawBody !== undefined && rawBody !== null) {
      body = rawBody as BodyInit
    }

    const requestInit: RequestInit = {
      method,
      headers: init?.headers,
      ...(body === undefined ? {} : { body }),
      ...(init?.signal === undefined ? {} : { signal: init.signal }),
    }
    const request = new Request(url.toString(), requestInit)
    const signal = init?.signal
    if (signal?.aborted === true) {
      throw abortError()
    }

    const run = (): Promise<Response> => {
      if (url.pathname.endsWith('/query')) {
        return this.handlers.query(request)
      }
      if (url.pathname.endsWith('/generate')) {
        return this.handlers.generate(request)
      }
      if (url.pathname.endsWith('/commit')) {
        return this.handlers.commit(request)
      }
      if (url.pathname.endsWith('/export')) {
        return this.handlers.export(request)
      }
      if (url.pathname.endsWith('/import')) {
        return this.runImport(request)
      }
      return Promise.resolve(
        Response.json(
          { ok: false, error: { code: 'NOT_FOUND', message: '无此路由。', retryable: false } },
          { status: 404 },
        ),
      )
    }

    const work = run()
    if (signal === undefined || signal === null) {
      return work
    }
    return await new Promise<Response>((resolve, reject) => {
      let settled = false
      const onAbort = (): void => {
        if (!settled) {
          settled = true
          reject(abortError())
        }
      }
      signal.addEventListener('abort', onAbort, { once: true })
      work.then(
        (response) => {
          if (!settled) {
            settled = true
            signal.removeEventListener('abort', onAbort)
            resolve(response)
          }
        },
        (error: unknown) => {
          if (!settled) {
            settled = true
            signal.removeEventListener('abort', onAbort)
            reject(error)
          }
        },
      )
    })
  }

  private async runImport(request: Request): Promise<Response> {
    const pendingFault = this.importResponseFault
    if (pendingFault !== null && pendingFault.afterApply === false) {
      this.importResponseFault = null
      return this.failImportResponse(pendingFault)
    }
    const response = await this.handlers.import(request)
    const fault = this.importResponseFault
    if (fault !== null) {
      this.importResponseFault = null
      if (response.ok) {
        return this.failImportResponse(fault)
      }
    }
    return response
  }

  private failImportResponse(fault: ImportResponseFault): Response {
    if (fault.kind === 'network') {
      throw new TypeError('模拟：导入响应网络中断。')
    }
    return new Response('<html><body>502 Bad Gateway</body></html>', {
      status: 502,
      headers: { 'content-type': 'text/html' },
    })
  }
}

/** 创建并启动 fake Host。 */
export async function createSystemHost(options: SystemHostOptions = {}): Promise<SystemHost> {
  const host = new SystemHost(options)
  await host.start()
  return host
}
