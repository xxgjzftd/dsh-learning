/**
 * Host 生成服务的固定名称、工具白名单与时限常量。
 *
 * 学习回答预设与工具白名单不可配置。回答 Agent 的总时限由 Host Config 传入，默认值与
 * 取值范围在此集中定义，供配置校验与运行时共用。
 */

/** 随包提供的学习回答预设 ID。 */
export const LEARNING_ANSWER_PRESET = 'learning-answer';

/** 回答 Agent 不依赖平台的工具名称，顺序与架构文档一致。 */
const BASE_ANSWER_TOOL_NAMES = [
  'web_search',
  'web_fetch',
  'read',
  'write',
  'edit',
  'apply_patch',
  'glob',
  'grep',
] as const;

/** 当前平台的终端工具名称。 */
export const TERMINAL_TOOL_NAME = process.platform === 'win32' ? 'pwsh' : 'bash';

/** 回答 Agent 允许且必须恰好具备的工具名称集合。 */
export const ANSWER_TOOL_NAMES: readonly string[] = [
  ...BASE_ANSWER_TOOL_NAMES,
  TERMINAL_TOOL_NAME,
];

/** 网页工具名称。其失败会立即终止本次回答。 */
export const WEB_TOOL_NAMES: ReadonlySet<string> = new Set(['web_search', 'web_fetch']);

/** 回答 Agent 默认不设总时限；0 表示关闭总时限，依赖取消、工具级时限与提供方空闲超时。 */
export const ANSWER_AGENT_TIMEOUT_DEFAULT_MS = 0;
/** 回答 Agent 最短总时限，单位为毫秒。 */
export const ANSWER_AGENT_TIMEOUT_MIN_MS = 10_000;
/** 回答 Agent 最长总时限，单位为毫秒。 */
export const ANSWER_AGENT_TIMEOUT_MAX_MS = 600_000;

/** 实验目录在 `$DSH_HOME/cache` 下的固定目录名。 */
export const ANSWER_SANDBOX_DIRECTORY_NAME = 'answer-sandboxes';

/** 启动清理视为遗留实验目录的最小年龄，单位为毫秒。 */
export const STALE_ANSWER_SANDBOX_AGE_MS = 24 * 60 * 60 * 1000;
