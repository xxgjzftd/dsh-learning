import type { LearningData, LearningState } from "./types";

/**
 * 空状态工厂与规范化 JSON 序列化。
 *
 * `createEmptyLearningData` 与 `createEmptyLearningState` 每次返回全新对象，调用方可以安全
 * 修改。`canonicalJsonStringify` 用于操作摘要与幂等 hash 的稳定输入。实际哈希算法由 Host
 * 选择。本模块不依赖 Zod、Node、DOM 或 DSH。
 */

/** 创建空学习数据。 */
export function createEmptyLearningData(): LearningData {
  return {
    topics: [],
    trees: [],
    nodes: [],
    reviewQuestions: [],
    reviewRecords: [],
    blindTests: [],
  };
}

/** 创建 revision 为 0 的空学习状态。打开存储但无记录时使用，不写入空数据。 */
export function createEmptyLearningState(): LearningState {
  return {
    revision: 0,
    data: createEmptyLearningData(),
    recentRequests: [],
  };
}

function canonicalizeJson(value: unknown): unknown {
  if (value === null) {
    return null;
  }
  if (typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => {
      const canonical = canonicalizeJson(item);
      return canonical === undefined ? null : canonical;
    });
  }
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      const property = source[key];
      if (
        property === undefined ||
        typeof property === "function" ||
        typeof property === "symbol"
      ) {
        continue;
      }
      const canonical = canonicalizeJson(property);
      if (canonical !== undefined) {
        result[key] = canonical;
      }
    }
    return result;
  }
  return undefined;
}

/**
 * 将 JSON 兼容值序列化为稳定字符串。
 *
 * 对象键递归升序排列，数组保持顺序。对象中值为 `undefined` 的字段省略，数组中的 `undefined`
 * 写为 `null`，与 JSON 序列化语义一致。`--0` 等数值按 JSON 输出。仅用于操作摘要、导入数据
 * 摘要与请求 hash 等纯 JSON 输入，不适用于 Date、Map、Set、BigInt 或循环引用。
 */
export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(canonicalizeJson(value)) ?? "null";
}
