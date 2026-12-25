import type {
  LearningDomainSpec,
  LearningStorageDomain,
  LearningStorageFacility,
  LearningStorageTable,
} from '../../../src/host/learning'
import type { LearningState } from '../../../src/shared'

export type PutFailureMode = 'before-write' | 'after-write'

/**
 * 可注入故障的 `ctx.storageDomain` 替身。
 *
 * `persisted` 模拟磁盘上唯一的 `main` 记录。每次成功写入后保存深拷贝。`after-write` 模式在
 * 保存后抛错，模拟写入成功但响应丢失。`failNextGet` 与 `failNextOpen` 用于模拟恢复读取失败。
 */
export class FakeStorage implements LearningStorageFacility {
  persisted: unknown
  openCalls = 0
  closeCalls = 0
  getCalls = 0
  putCalls = 0
  openedSpecs: LearningDomainSpec[] = []
  putHistory: LearningState[] = []
  private failOpenTimes = 0
  private failGetTimes = 0
  private failCloseTimes = 0
  private putFailures: PutFailureMode[] = []

  constructor(initial?: unknown) {
    this.persisted = initial === undefined ? undefined : structuredClone(initial)
  }

  failNextOpen(count = 1): void {
    this.failOpenTimes += count
  }

  failNextGet(count = 1): void {
    this.failGetTimes += count
  }

  failNextClose(count = 1): void {
    this.failCloseTimes += count
  }

  failNextPut(mode: PutFailureMode): void {
    this.putFailures.push(mode)
  }

  async open(spec: LearningDomainSpec): Promise<LearningStorageDomain> {
    this.openCalls += 1
    this.openedSpecs.push(spec)
    if (this.failOpenTimes > 0) {
      this.failOpenTimes -= 1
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
        if (this.failCloseTimes > 0) {
          this.failCloseTimes -= 1
          throw new Error('模拟：存储领域关闭失败。')
        }
      },
    }
  }

  /** 读取当前持久化状态，供断言与恢复测试使用。 */
  state(): LearningState | undefined {
    return this.persisted === undefined
      ? undefined
      : (structuredClone(this.persisted) as LearningState)
  }

  private createTable(): LearningStorageTable {
    return {
      get: () => {
        this.getCalls += 1
        if (this.failGetTimes > 0) {
          this.failGetTimes -= 1
          throw new Error('模拟：存储读取失败。')
        }
        return this.persisted === undefined
          ? undefined
          : structuredClone(this.persisted)
      },
      put: async (_key, value) => {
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
