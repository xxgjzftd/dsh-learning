import { createHash, randomUUID } from 'node:crypto';
import {
  DATA_BUDGET_BYTES,
  LearningDomainError,
  MAX_RECENT_REQUESTS,
  applyMutation,
  canonicalJsonStringify,
  commitRequestSchema,
  createEmptyLearningState,
  dateKeyInTimeZone,
  isValidTimeZone,
  measureLearningDataBytes,
  toUtcInstant,
  toValidationIssues,
  validateLearningData,
  validateLearningState,
} from '../../shared';
import type {
  AppliedRequest,
  CommitData,
  CommitRequest,
  DateKey,
  IdSource,
  ImportData,
  LearningData,
  LearningSnapshot,
  LearningState,
  MutationResult,
  ValidationIssue,
} from '../../shared';
import {
  LEARNING_DOMAIN_SPEC,
  LEARNING_STATE_RECORD,
  LEARNING_STATE_TABLE,
  type LearningStorageDomain,
  type LearningStorageFacility,
} from './storage';

/** Host 时钟，返回当前时刻。接受 `Date`、可解析日期字符串或毫秒时间戳。 */
export type LearningClock = () => Date | string | number;

/** 学习存储构造选项。 */
export interface LearningStoreOptions {
  /** DSH `ctx.storageDomain` 或同形替身。 */
  storageDomain: LearningStorageFacility;
  /** Host 时钟。省略时使用 `new Date()`。 */
  clock?: LearningClock;
  /** 新记录 ID 来源。省略时使用 `randomUUID()`。每次调用返回当前数据中不存在的新 ID。 */
  ids?: IdSource;
}

/** 导入替换请求。`timeZone` 只决定返回快照的 `today`，不改写导入数据中的日期。 */
export interface ImportDataRequest {
  expectedRevision: number;
  requestId: string;
  timeZone: string;
  data: LearningData;
}

interface LoadedStorage {
  handle: LearningStorageDomain;
  state: LearningState;
  /** 存储中是否存在 `main` 记录。无记录表示 revision 0 的空状态。 */
  hasRecord: boolean;
}

type WriteOutcome =
  | { outcome: 'applied'; state: LearningState; receipt: AppliedRequest }
  | { outcome: 'not-written'; state: LearningState }
  | { outcome: 'unknown' };

const defaultClock: LearningClock = () => new Date();
const defaultIds: IdSource = () => randomUUID();

function sha256Canonical(value: unknown): string {
  return createHash('sha256').update(canonicalJsonStringify(value), 'utf8').digest('hex');
}

function appendReceipt(
  existing: readonly AppliedRequest[],
  receipt: AppliedRequest,
): AppliedRequest[] {
  const next = [...existing, receipt];
  return next.length <= MAX_RECENT_REQUESTS
    ? next
    : next.slice(next.length - MAX_RECENT_REQUESTS);
}

async function closeQuietly(handle: LearningStorageDomain): Promise<void> {
  try {
    await handle.close();
  } catch {
    // 关闭失败时仍继续尝试重开或报告结果未知，不把关闭错误当作业务结论。
  }
}

/**
 * 学习数据存储、串行提交与导入替换服务。
 *
 * 存储为 `dsh_learning` domain 的 `state` 表 `main` 记录。实例在 `open()` 后从存储加载并
 * 校验状态。无记录时从 revision 0 的空状态开始，不写空数据。`snapshot` 只读内存状态。
 * `commit` 与 `importData` 在单条写队列上串行执行：先按 `requestId` 回执重放或拒绝复用，
 * 再核对 `expectedRevision`，归约或校验后以一次 `put` 持久化。成功时 revision 加一。提交追加
 * 回执并只保留最近 200 条，导入清空旧回执并只保留本次回执。
 *
 * 写入拒绝时关闭并重开存储核对结果：读到本次请求回执按成功返回当前快照。确认未写入返回
 * 可重试的 `STORAGE_FAILED`，存储保持可用。无法重开或判定返回 `STORAGE_UNAVAILABLE` 且
 * `details.outcome` 为 `unknown`，此时需先调用 `open()` 重新加载，再查询确认。
 */
export class LearningStore {
  private readonly storageDomain: LearningStorageFacility;
  private readonly clock: LearningClock;
  private readonly ids: IdSource;
  private handle: LearningStorageDomain | null = null;
  private state: LearningState | null = null;
  /** 写入结果未知且尚未通过重新打开确认。 */
  private uncertain = false;
  /** 最近一次打开或自动加载失败，需显式 `open()` 才重新尝试。 */
  private openFailed = false;
  private closed = false;
  private openPromise: Promise<void> | null = null;
  private closing: Promise<void> | null = null;
  /** 写队列尾。每一项都已被观察，不会以拒绝状态阻塞后续写入。 */
  private chain: Promise<void> = Promise.resolve();

  /**
   * @param options 存储设施、时钟与 ID 来源。构造不打开存储，也不写磁盘。
   */
  constructor(options: LearningStoreOptions) {
    this.storageDomain = options.storageDomain;
    this.clock = options.clock ?? defaultClock;
    this.ids = options.ids ?? defaultIds;
  }

  /**
   * 打开学习存储并加载、校验当前状态。
   *
   * 幂等：已打开时直接返回。`close()` 或写入结果未知后再次调用会重新加载已持久化状态。
   * 打开失败或已存数据未通过 schema、跨实体不变量或数据预算校验时抛出
   * `STORAGE_UNAVAILABLE`，不写入、不覆盖原记录，并保持不可用直到再次调用本方法。
   */
  async open(): Promise<void> {
    if (this.closing !== null) {
      try {
        await this.closing;
      } catch {
        // 上一次关闭失败时仍允许重新打开。下面会重新报告打开是否成功。
      }
    }
    this.closed = false;
    await this.ensureLoaded();
  }

  /**
   * 关闭学习存储并释放领域句柄。
   *
   * 先等待已排队的写入完成。关闭后 `snapshot` 抛出 `STORAGE_UNAVAILABLE`，新的提交与导入在
   * 入队前被拒绝。可重复调用，也可随后再次 `open()`。
   */
  close(): Promise<void> {
    if (this.closing !== null) {
      return this.closing;
    }
    this.closed = true;
    const closing = (async () => {
      await this.chain;
      if (this.openPromise !== null) {
        try {
          await this.openPromise;
        } catch {
          // 打开失败没有可关闭的句柄。关闭继续完成。
        }
      }
      const handle = this.handle;
      this.handle = null;
      this.state = null;
      this.uncertain = false;
      try {
        if (handle !== null) {
          await handle.close();
        }
      } catch {
        throw new LearningDomainError(
          'STORAGE_UNAVAILABLE',
          '关闭学习数据存储失败，请稍后重试。',
        );
      } finally {
        this.closing = null;
      }
    })();
    this.closing = closing;
    return closing;
  }

  /**
   * 读取当前只读快照，不修改状态、不写存储、不调用模型。
   *
   * @param timeZone 请求的 IANA 时区，用于按 Host 时钟计算 `today`。
   * @returns 含当前 revision、深拷贝的学习数据、`today` 与 `timeZone` 的快照。
   * @throws {LearningDomainError} 时区无效为 `BAD_REQUEST`。存储未打开、已关闭或仍待重新加载
   *   时为 `STORAGE_UNAVAILABLE`，写入结果未知时带 `details.outcome: 'unknown'`。
   */
  snapshot(timeZone: string): LearningSnapshot {
    if (!isValidTimeZone(timeZone)) {
      throw new LearningDomainError('BAD_REQUEST', 'timeZone 必须为有效的 IANA 时区名称。');
    }
    const state = this.availableState();
    const today = this.readToday(timeZone);
    return this.snapshotFor(state, timeZone, today);
  }

  /**
   * 等待当前写队列清空。导出等只读操作可先等待，确保快照包含调用前已发起的写入。
   *
   * 不修改状态。写入失败不会使返回的 Promise 拒绝。调用后新排队的写入不在本次等待范围内。
   */
  async whenIdle(): Promise<void> {
    let tail = this.chain;
    for (;;) {
      await tail;
      if (tail === this.chain) {
        return;
      }
      tail = this.chain;
    }
  }

  /**
   * 串行提交一条变更。
   *
   * 流程为请求 schema 校验、按 `requestId` 查回执、核对 `expectedRevision`、Host 时钟与
   * 时区计算 `today`、纯归约、全量状态校验、一次 `put`。相同 `requestId` 与相同请求摘要命中
   * 回执时不再校验 revision，直接返回原结果与当前快照。相同 `requestId` 但摘要不同返回
   * `IDEMPOTENCY_KEY_REUSED`。成功后 revision 加一并返回新快照与本次结果。
   *
   * @param request 提交请求，含完整 mutation。
   * @throws {LearningDomainError} 请求或变更无效为 `BAD_REQUEST`，引用不存在为 `NOT_FOUND`，
   *   前提不满足为 `PRECONDITION_FAILED`，未到期为 `NOT_DUE`，超数据预算为
   *   `PAYLOAD_TOO_LARGE`，revision 不一致为 `REVISION_CONFLICT`，请求复用的摘要不同为
   *   `IDEMPOTENCY_KEY_REUSED`。写入失败按恢复结果抛出 `STORAGE_FAILED` 或
   *   `STORAGE_UNAVAILABLE`。
   */
  commit(request: CommitRequest): Promise<CommitData> {
    return this.enqueue(() => this.runCommit(request));
  }

  /**
   * 校验并以一次写入替换全部学习数据。
   *
   * `data` 必须通过共享 schema、全部跨实体不变量与 8 MiB 数据预算。仅预算超限时返回
   * `PAYLOAD_TOO_LARGE`，其余数据无效返回 `IMPORT_INVALID`。替换后 revision 取当前值加一，
   * 清空旧回执并仅保留本次导入回执（结果为空对象）。支持与提交相同的 `requestId` 重放、
   * `expectedRevision` 冲突与写入失败恢复语义。导入回执的请求摘要覆盖数据摘要、revision 与
   * 时区。
   *
   * @param request 导入数据，以及缺失、冲突校验所需的版本与请求标识。
   * @returns 替换后的当前快照。
   * @throws {LearningDomainError} 请求参数无效为 `BAD_REQUEST`，数据无效为 `IMPORT_INVALID`，
   *   仅数据预算超限为 `PAYLOAD_TOO_LARGE`，revision 不一致为 `REVISION_CONFLICT`，请求复用
   *   的摘要不同为 `IDEMPOTENCY_KEY_REUSED`。写入失败按恢复结果抛出 `STORAGE_FAILED` 或
   *   `STORAGE_UNAVAILABLE`。
   */
  importData(request: ImportDataRequest): Promise<ImportData> {
    return this.enqueue(() => this.runImport(request));
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    if (this.closed) {
      return Promise.reject(this.unavailableError());
    }
    const run = this.chain.then(operation);
    this.chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private availableState(): LearningState {
    if (this.closed || this.state === null) {
      throw this.unavailableError();
    }
    return this.state;
  }

  private unavailableError(): LearningDomainError {
    if (this.uncertain) {
      return new LearningDomainError(
        'STORAGE_UNAVAILABLE',
        '学习数据写入结果尚未确认，请先重新打开存储并查询确认。',
        { outcome: 'unknown' },
      );
    }
    return new LearningDomainError(
      'STORAGE_UNAVAILABLE',
      '学习数据存储尚未打开或暂不可用，请重新打开存储后重试。',
    );
  }

  private async ensureLoaded(): Promise<void> {
    if (this.handle !== null && this.state !== null) {
      return;
    }
    if (this.openPromise !== null) {
      await this.openPromise;
      return;
    }
    const opening = (async () => {
      try {
        const loaded = await this.loadFromStorage();
        this.handle = loaded.handle;
        this.state = loaded.state;
        this.uncertain = false;
        this.openFailed = false;
      } catch (error) {
        this.openFailed = true;
        throw error;
      }
    })();
    this.openPromise = opening;
    try {
      await opening;
    } finally {
      if (this.openPromise === opening) {
        this.openPromise = null;
      }
    }
  }

  /**
   * 写入前加载存储。打开失败后保持不可用，只有显式 `open()` 才重新尝试。写入结果未知时
   * 允许自动重开以便同请求重试恢复。
   */
  private async ensureWritableLoaded(): Promise<void> {
    if (this.openFailed && !this.uncertain) {
      throw this.unavailableError();
    }
    await this.ensureLoaded();
  }

  private async loadFromStorage(): Promise<LoadedStorage> {
    let handle: LearningStorageDomain;
    try {
      handle = await this.storageDomain.open(LEARNING_DOMAIN_SPEC);
    } catch {
      throw new LearningDomainError(
        'STORAGE_UNAVAILABLE',
        '学习数据存储无法打开，请检查 DSH 存储配置后重试。',
      );
    }

    let raw: unknown;
    try {
      raw = handle.table(LEARNING_STATE_TABLE).get(LEARNING_STATE_RECORD);
    } catch {
      await closeQuietly(handle);
      throw new LearningDomainError('STORAGE_UNAVAILABLE', '学习数据存储无法读取，请稍后重试。');
    }

    if (raw === undefined) {
      return { handle, state: createEmptyLearningState(), hasRecord: false };
    }

    const check = validateLearningState(raw);
    if (!check.ok) {
      await closeQuietly(handle);
      throw new LearningDomainError(
        'STORAGE_UNAVAILABLE',
        '已保存的学习数据未通过校验，学习存储不可用，原数据未改写。',
        { issues: check.issues },
      );
    }
    return { handle, state: raw as LearningState, hasRecord: true };
  }

  private readNow(): string {
    try {
      return toUtcInstant(this.clock());
    } catch {
      throw new LearningDomainError('INTERNAL', 'Host 时钟无效，无法生成学习时间。');
    }
  }

  private todayAt(now: string, timeZone: string): DateKey {
    try {
      return dateKeyInTimeZone(now, timeZone);
    } catch {
      throw new LearningDomainError('INTERNAL', 'Host 时钟无效，无法计算学习日期。');
    }
  }

  private readToday(timeZone: string): DateKey {
    return this.todayAt(this.readNow(), timeZone);
  }

  private snapshotFor(
    state: LearningState,
    timeZone: string,
    today: DateKey,
  ): LearningSnapshot {
    return {
      revision: state.revision,
      data: structuredClone(state.data),
      today,
      timeZone,
    };
  }

  private snapshotAt(timeZone: string): LearningSnapshot {
    const state = this.availableState();
    return this.snapshotFor(state, timeZone, this.readToday(timeZone));
  }

  private assertNextState(next: LearningState): void {
    const check = validateLearningState(next);
    if (!check.ok) {
      throw new LearningDomainError('INTERNAL', '写入前的学习状态校验失败，本次变更未保存。', {
        issues: check.issues,
      });
    }
  }

  private async persistOrRecover(
    previous: LearningState,
    next: LearningState,
    receipt: AppliedRequest,
  ): Promise<WriteOutcome> {
    const handle = this.handle;
    if (handle === null) {
      this.state = null;
      this.uncertain = true;
      return { outcome: 'unknown' };
    }
    try {
      await handle.table(LEARNING_STATE_TABLE).put(LEARNING_STATE_RECORD, next);
    } catch {
      return this.recoverAfterWriteFailure(previous, receipt.requestId, receipt.requestHash);
    }
    this.state = next;
    this.uncertain = false;
    return { outcome: 'applied', state: next, receipt };
  }

  private async recoverAfterWriteFailure(
    previous: LearningState,
    requestId: string,
    requestHash: string,
  ): Promise<WriteOutcome> {
    this.uncertain = true;
    const broken = this.handle;
    this.handle = null;
    this.state = null;
    if (broken !== null) {
      await closeQuietly(broken);
    }

    let loaded: LoadedStorage;
    try {
      loaded = await this.loadFromStorage();
    } catch {
      return { outcome: 'unknown' };
    }

    const receipt = loaded.state.recentRequests.find(
      (candidate) => candidate.requestId === requestId,
    );
    if (receipt !== undefined) {
      this.handle = loaded.handle;
      this.state = loaded.state;
      this.uncertain = false;
      if (receipt.requestHash !== requestHash) {
        throw new LearningDomainError('IDEMPOTENCY_KEY_REUSED');
      }
      return { outcome: 'applied', state: loaded.state, receipt };
    }

    if (!loaded.hasRecord && previous.revision > 0) {
      // 之前已持久化的数据在重开后消失，无法确认本次写入与旧数据的状态。
      await closeQuietly(loaded.handle);
      return { outcome: 'unknown' };
    }

    this.handle = loaded.handle;
    this.state = loaded.state;
    this.uncertain = false;
    return { outcome: 'not-written', state: loaded.state };
  }

  private appliedOutcomeOrThrow(
    outcome: WriteOutcome,
  ): Extract<WriteOutcome, { outcome: 'applied' }> {
    if (outcome.outcome === 'not-written') {
      throw new LearningDomainError(
        'STORAGE_FAILED',
        '学习数据保存失败，本次变更未写入，请使用同一请求重试。',
      );
    }
    if (outcome.outcome === 'unknown') {
      throw new LearningDomainError(
        'STORAGE_UNAVAILABLE',
        '学习数据写入结果无法确认，请先查询确认当前数据，不要更换请求标识重写。',
        { outcome: 'unknown' },
      );
    }
    return outcome;
  }

  private async runCommit(rawRequest: CommitRequest): Promise<CommitData> {
    const parsed = commitRequestSchema.safeParse(rawRequest);
    if (!parsed.success) {
      throw new LearningDomainError('BAD_REQUEST', '提交请求无效。', {
        issues: toValidationIssues(parsed.error, 'request'),
      });
    }
    const request = parsed.data;

    await this.ensureWritableLoaded();
    const state = this.state;
    if (state === null) {
      throw this.unavailableError();
    }

    const requestHash = sha256Canonical({
      operation: 'commit',
      expectedRevision: request.expectedRevision,
      timeZone: request.timeZone,
      mutation: request.mutation,
    });

    const existing = state.recentRequests.find(
      (receipt) => receipt.requestId === request.requestId,
    );
    if (existing !== undefined) {
      if (existing.requestHash !== requestHash) {
        throw new LearningDomainError('IDEMPOTENCY_KEY_REUSED');
      }
      return {
        snapshot: this.snapshotAt(request.timeZone),
        result: structuredClone(existing.result),
      };
    }

    if (request.expectedRevision !== state.revision) {
      throw new LearningDomainError('REVISION_CONFLICT', undefined, {
        currentRevision: state.revision,
      });
    }

    const now = this.readNow();
    const today = this.todayAt(now, request.timeZone);
    const outcome = applyMutation(state.data, request.mutation, {
      timeZone: request.timeZone,
      now,
      today,
      ids: this.ids,
    });

    const revision = state.revision + 1;
    const received: MutationResult = outcome.result;
    const receipt: AppliedRequest = {
      requestId: request.requestId,
      requestHash,
      result: received,
      revision,
    };
    const next: LearningState = {
      revision,
      data: outcome.data,
      recentRequests: appendReceipt(state.recentRequests, receipt),
    };
    this.assertNextState(next);

    const writeOutcome = this.appliedOutcomeOrThrow(
      await this.persistOrRecover(state, next, receipt),
    );
    return {
      snapshot: this.snapshotFor(writeOutcome.state, request.timeZone, today),
      result: structuredClone(writeOutcome.receipt.result),
    };
  }

  private assertImportEnvelope(request: ImportDataRequest): void {
    const issues: ValidationIssue[] = [];
    if (typeof request?.requestId !== 'string' || request.requestId.trim().length === 0) {
      issues.push({ path: 'requestId', message: '请求标识不能为空。' });
    }
    if (
      typeof request?.expectedRevision !== 'number' ||
      !Number.isInteger(request.expectedRevision) ||
      request.expectedRevision < 0
    ) {
      issues.push({ path: 'expectedRevision', message: 'expectedRevision 必须为非负整数。' });
    }
    if (!isValidTimeZone(request?.timeZone)) {
      issues.push({ path: 'timeZone', message: 'timeZone 必须为有效的 IANA 时区名称。' });
    }
    if (issues.length > 0) {
      throw new LearningDomainError('BAD_REQUEST', '导入请求参数无效。', { issues });
    }
  }

  private async runImport(request: ImportDataRequest): Promise<ImportData> {
    this.assertImportEnvelope(request);
    await this.ensureWritableLoaded();
    const state = this.state;
    if (state === null) {
      throw this.unavailableError();
    }

    const dataCheck = validateLearningData(request.data);
    if (!dataCheck.ok) {
      const onlyBudget =
        dataCheck.issues.length === 1 &&
        dataCheck.issues[0]?.path === 'data' &&
        measureLearningDataBytes(request.data) > DATA_BUDGET_BYTES;
      if (onlyBudget) {
        throw new LearningDomainError(
          'PAYLOAD_TOO_LARGE',
          `导入的学习数据超过 ${DATA_BUDGET_BYTES} 字节上限，当前学习数据未改变。`,
          { issues: dataCheck.issues },
        );
      }
      throw new LearningDomainError('IMPORT_INVALID', undefined, {
        issues: dataCheck.issues,
      });
    }

    const importedData = structuredClone(request.data);
    const requestHash = sha256Canonical({
      operation: 'import',
      expectedRevision: request.expectedRevision,
      timeZone: request.timeZone,
      data: importedData,
    });

    const existing = state.recentRequests.find(
      (receipt) => receipt.requestId === request.requestId,
    );
    if (existing !== undefined) {
      if (existing.requestHash !== requestHash) {
        throw new LearningDomainError('IDEMPOTENCY_KEY_REUSED');
      }
      return { snapshot: this.snapshotAt(request.timeZone) };
    }

    if (request.expectedRevision !== state.revision) {
      throw new LearningDomainError('REVISION_CONFLICT', undefined, {
        currentRevision: state.revision,
      });
    }

    // 先确定返回快照的 Host 日期，时钟无效时不写入。
    const today = this.readToday(request.timeZone);
    const revision = state.revision + 1;
    const receipt: AppliedRequest = {
      requestId: request.requestId,
      requestHash,
      result: {},
      revision,
    };
    const next: LearningState = {
      revision,
      data: importedData,
      recentRequests: [receipt],
    };
    this.assertNextState(next);

    const writeOutcome = this.appliedOutcomeOrThrow(
      await this.persistOrRecover(state, next, receipt),
    );
    return {
      snapshot: this.snapshotFor(writeOutcome.state, request.timeZone, today),
    };
  }
}

/**
 * 创建学习存储服务。构造不打开存储，调用方应在装配后 `await store.open()`。
 *
 * @param options DSH `storageDomain`、可选时钟与 ID 来源。
 * @returns 尚未打开的学习存储实例。
 */
export function createLearningStore(options: LearningStoreOptions): LearningStore {
  return new LearningStore(options);
}
