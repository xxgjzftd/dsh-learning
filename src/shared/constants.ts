/**
 * 共享领域枚举、默认值与上限。
 *
 * 本模块不依赖 Zod、Node、DOM 或 DSH。类型值、持久化校验、生成校验与请求限制均从此处取值。
 */

/** 节点的理解状态。 */
export const UNDERSTANDING_STATES = [
  "answered",
  "understood",
  "not_understood",
  "deferred",
] as const;

/** 回答版本类型。 */
export const ANSWER_KINDS = ["initial", "reexplanation"] as const;

/** 锚点来源。 */
export const ANCHOR_ORIGINS = ["selection", "concept"] as const;

/** 复述评判结论。 */
export const RETELL_VERDICTS = [
  "correct",
  "partially_correct",
  "incorrect",
] as const;

/** 复述问题或遗漏类型。 */
export const RETELL_ISSUE_KINDS = ["error", "omission"] as const;

/** 图示类型。 */
export const DIAGRAM_KINDS = [
  "comparison",
  "flow",
  "state_machine",
  "sequence",
  "concept_map",
] as const;

/** 复习评分。 */
export const REVIEW_RATINGS = [
  "not_mastered",
  "partially_mastered",
  "mastered",
] as const;

/** 生成任务。 */
export const GENERATION_TASKS = [
  "answer-initial",
  "answer-followup",
  "answer-reexplain",
  "diagram",
  "retell-evaluate",
  "summary-draft",
  "review-draft",
] as const;

/** 提交变更类型。 */
export const MUTATION_TYPES = [
  "create-root",
  "create-follow-up",
  "append-answer",
  "set-understanding",
  "append-summary",
  "save-retell",
  "save-diagram",
  "create-review-question",
  "rate-review",
  "save-blind-test",
  "create-topic",
  "rename-topic",
  "delete-topic",
  "assign-tree-topic",
] as const;

/** 回答可标注概念与建议追问的条数上限。 */
export const MAX_CONCEPTS = 3;
/** 回答可标注概念与建议追问的条数上限。 */
export const MAX_SUGGESTED_QUESTIONS = 3;

/** 盲测题数下限。 */
export const BLIND_TEST_MIN_QUESTIONS = 3;
/** 盲测题数上限。 */
export const BLIND_TEST_MAX_QUESTIONS = 5;

/** 初始复习间隔，单位为日历日。 */
export const INITIAL_REVIEW_INTERVAL_DAYS = 1;
/** 未掌握评分后的复习间隔，单位为日历日。 */
export const NOT_MASTERED_INTERVAL_DAYS = 1;
/** 部分掌握评分后的复习间隔，单位为日历日。 */
export const PARTIALLY_MASTERED_INTERVAL_DAYS = 3;
/** 已掌握评分后的复习间隔下限，单位为日历日。 */
export const MASTERED_MIN_INTERVAL_DAYS = 7;
/** 复习间隔上限，单位为日历日。 */
export const MAX_REVIEW_INTERVAL_DAYS = 180;
/** 复习间隔下限，单位为日历日。 */
export const MIN_REVIEW_INTERVAL_DAYS = 1;

/** 图示逐字引文条数下限。 */
export const MIN_SOURCE_QUOTES = 1;
/** 图示逐字引文条数上限。 */
export const MAX_SOURCE_QUOTES = 3;

/** 最近操作回执的保留条数。 */
export const MAX_RECENT_REQUESTS = 200;

/** 学习数据规范化 JSON 的 UTF-8 字节上限，提交与导入使用同一预算。 */
export const DATA_BUDGET_BYTES = 8 * 1024 * 1024;
/** JSON 请求体字节上限。 */
export const JSON_REQUEST_MAX_BYTES = 1024 * 1024;
/** 导入 ZIP 请求体字节上限。 */
export const IMPORT_REQUEST_MAX_BYTES = 32 * 1024 * 1024;

/** 归档 ZIP 字节上限。 */
export const ARCHIVE_MAX_ZIP_BYTES = 32 * 1024 * 1024;
/** 归档解压后总字节上限。 */
export const ARCHIVE_MAX_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
/** 归档条目数上限。 */
export const ARCHIVE_MAX_ENTRIES = 500;
/** 归档单条目解压后字节上限。 */
export const ARCHIVE_MAX_ENTRY_BYTES = 32 * 1024 * 1024;

/** 归档预算汇总。 */
export const ARCHIVE_LIMITS = {
  maxZipBytes: ARCHIVE_MAX_ZIP_BYTES,
  maxUncompressedBytes: ARCHIVE_MAX_UNCOMPRESSED_BYTES,
  maxEntries: ARCHIVE_MAX_ENTRIES,
  maxEntryBytes: ARCHIVE_MAX_ENTRY_BYTES,
} as const;

/** 五类图示的结构数量上限。 */
export const DIAGRAM_LIMITS = {
  comparison: {
    columnsMin: 2,
    columnsMax: 5,
    rowsMin: 1,
    rowsMax: 8,
  },
  flow: {
    nodesMin: 2,
    nodesMax: 12,
    edgesMin: 1,
    edgesMax: 16,
  },
  state_machine: {
    statesMin: 2,
    statesMax: 10,
    transitionsMin: 1,
    transitionsMax: 16,
  },
  sequence: {
    participantsMin: 2,
    participantsMax: 6,
    messagesMin: 1,
    messagesMax: 12,
  },
  concept_map: {
    nodesMin: 2,
    nodesMax: 10,
    relationsMin: 1,
    relationsMax: 14,
  },
} as const;
