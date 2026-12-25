import { LAST_VIEWED_NODE_STORAGE_KEY } from './contracts';

/**
 * 版本化最后查看节点适配器。
 *
 * 存储一个 JSON 对象 `{ version: 1, nodes: { [treeId]: nodeId } }`。读取失败、JSON 损坏或
 * 版本不匹配时视为无记录，写入失败不影响学习数据。该偏好不进入 Host 状态、导出或 revision。
 */

/** localStorage 的最小接口。 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 按学习脉络读取和保存最后查看节点。 */
export interface LastViewedNodeStore {
  /** 读取某棵树的最后查看节点，无记录时返回 null。 */
  get(treeId: string): string | null;
  /** 保存某棵树的最后查看节点。 */
  set(treeId: string, nodeId: string): void;
  /** 清空全部最后查看节点。 */
  clear(): void;
}

interface StoredPayload {
  version: 1;
  nodes: Record<string, string>;
}

function decode(raw: string | null): Record<string, string> {
  if (raw === null) {
    return {};
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return {};
    }
    const record = value as Record<string, unknown>;
    if (record.version !== 1 || typeof record.nodes !== 'object' || record.nodes === null) {
      return {};
    }
    const nodes: Record<string, string> = {};
    for (const [treeId, nodeId] of Object.entries(record.nodes as Record<string, unknown>)) {
      if (typeof nodeId === 'string' && nodeId.length > 0) {
        nodes[treeId] = nodeId;
      }
    }
    return nodes;
  } catch {
    return {};
  }
}

function createStore(storage: StorageLike | null): LastViewedNodeStore {
  let raw: string | null = null;
  if (storage !== null) {
    try {
      raw = storage.getItem(LAST_VIEWED_NODE_STORAGE_KEY);
    } catch {
      // Storage can be unavailable (for example, privacy mode). Treat it as no record.
      raw = null;
    }
  }
  let cache = decode(raw);

  const persist = (): void => {
    if (storage === null) {
      return;
    }
    const payload: StoredPayload = { version: 1, nodes: cache };
    try {
      storage.setItem(LAST_VIEWED_NODE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // 视图偏好写入失败时不改变学习数据与操作结果。
    }
  };

  return {
    get(treeId) {
      return cache[treeId] ?? null;
    },
    set(treeId, nodeId) {
      if (cache[treeId] === nodeId) {
        return;
      }
      cache = { ...cache, [treeId]: nodeId };
      persist();
    },
    clear() {
      if (Object.keys(cache).length === 0) {
        return;
      }
      cache = {};
      if (storage !== null) {
        try {
          storage.removeItem(LAST_VIEWED_NODE_STORAGE_KEY);
        } catch {
          // 忽略存储不可用。
        }
      }
    },
  };
}

/** 创建内存适配器，供测试或不可用 localStorage 的环境使用。 */
export function createMemoryLastViewedStore(
  initial: Record<string, string> = {},
): LastViewedNodeStore {
  let cache: Record<string, string> = { ...initial };
  return {
    get(treeId) {
      return cache[treeId] ?? null;
    },
    set(treeId, nodeId) {
      cache = { ...cache, [treeId]: nodeId };
    },
    clear() {
      cache = {};
    },
  };
}

/** 创建浏览器 localStorage 适配器。缺少存储时退化为内存适配器。 */
export function createBrowserLastViewedStore(storage?: StorageLike | null): LastViewedNodeStore {
  if (storage !== undefined) {
    return createStore(storage);
  }
  try {
    const candidate = (globalThis as { localStorage?: StorageLike }).localStorage;
    return createStore(candidate ?? null);
  } catch {
    return createStore(null);
  }
}
