import { learningStateSchema } from '../../shared/schema';
import type { LearningState } from '../../shared/types';

/**
 * 学习存储在 DSH `storageDomain` 上的窄契约。
 *
 * 生产装配把 `ctx.storageDomain` 传入即可。单元测试可注入同形的替身，模拟写入前失败、
 * 写入后响应丢失或重开读取失败等存储行为。本模块不直接依赖 DSH 包，避免类型与运行时
 * 版本耦合。
 */

/** 学习存储领域名。 */
export const LEARNING_DOMAIN_NAME = 'dsh_learning';
/** 学习存储领域版本。 */
export const LEARNING_DOMAIN_VERSION = 1;
/** 学习状态表名。 */
export const LEARNING_STATE_TABLE = 'state';
/** 学习状态记录键。 */
export const LEARNING_STATE_RECORD = 'main';

/** 学习存储领域声明。`layout: 'single'` 把整份状态保存为 `$DSH_HOME/storages/dsh_learning.json`。 */
export interface LearningDomainSpec {
  readonly name: typeof LEARNING_DOMAIN_NAME;
  readonly version: typeof LEARNING_DOMAIN_VERSION;
  readonly layout: 'single';
  readonly tables: {
    readonly state: {
      readonly valueSchema: typeof learningStateSchema;
    };
  };
}

/** 打开存储时交给 `storageDomain.open` 的领域声明。 */
export const LEARNING_DOMAIN_SPEC: LearningDomainSpec = {
  name: LEARNING_DOMAIN_NAME,
  version: LEARNING_DOMAIN_VERSION,
  layout: 'single',
  tables: {
    state: { valueSchema: learningStateSchema },
  },
};

/** 学习状态表的窄句柄。 */
export interface LearningStorageTable {
  /** 同步读取 `main` 记录。存储尚未写入时返回 `undefined`。 */
  get(key: typeof LEARNING_STATE_RECORD): unknown;
  /** 原子替换 `main` 记录。Promise 完成表示已持久化。 */
  put(key: typeof LEARNING_STATE_RECORD, value: LearningState): Promise<void>;
}

/** 已打开的学习存储领域句柄。 */
export interface LearningStorageDomain {
  /** 取得学习状态表。 */
  table(name: typeof LEARNING_STATE_TABLE): LearningStorageTable;
  /** 关闭领域并释放后端单元。 */
  close(): Promise<void>;
}

/** 打开学习存储领域的设施，对应 `ctx.storageDomain`。 */
export interface LearningStorageFacility {
  /** 打开 `dsh_learning` 领域并加载、校验其中已存记录。 */
  open(spec: LearningDomainSpec): Promise<LearningStorageDomain>;
}
