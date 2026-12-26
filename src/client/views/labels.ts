import {
  MASTERED_MIN_INTERVAL_DAYS,
  MAX_REVIEW_INTERVAL_DAYS,
  NOT_MASTERED_INTERVAL_DAYS,
  PARTIALLY_MASTERED_INTERVAL_DAYS,
  REVIEW_RATINGS,
  UNDERSTANDING_STATES,
} from '../../shared/pure';
import type {
  AnchorOrigin,
  AnswerKind,
  GenerationTask,
  Mutation,
  RetellIssueKind,
  RetellVerdict,
  ReviewRating,
  UnderstandingState,
} from '../../shared/pure';
import type { GenerationState, LearningProblem } from '../contracts';

/**
 * 学习视图的固定中文文案。
 *
 * 视图使用项目固定的中文，不依赖 locale 词条。所有状态标签、按钮与错误提示都由这里
 * 统一取名，避免同一概念在多个组件中出现不同写法。
 */

/** 理解状态的展示顺序。 */
export const UNDERSTANDING_ORDER: readonly UnderstandingState[] =
  UNDERSTANDING_STATES;

/** 理解状态标签。 */
export const UNDERSTANDING_LABELS: Record<UnderstandingState, string> = {
  answered: '已解答',
  understood: '已理解',
  not_understood: '未理解',
  deferred: '暂缓',
};

/** 理解状态的简短说明。 */
export const UNDERSTANDING_HINTS: Record<UnderstandingState, string> = {
  answered: '已经看到回答，尚未判断是否理解。',
  understood: '已经理解，可以把重点转化为复习问题。',
  not_understood: '还没有理解，会出现在未解问题中。',
  deferred: '暂时搁置，稍后再继续，会出现在未解问题中。',
};

/** 复习评分顺序。 */
export const RATING_ORDER: readonly ReviewRating[] = REVIEW_RATINGS;

/** 复习评分标签。 */
export const RATING_LABELS: Record<ReviewRating, string> = {
  not_mastered: '未掌握',
  partially_mastered: '部分掌握',
  mastered: '已掌握',
};

/** 复习评分后的间隔说明。 */
export const RATING_HINTS: Record<ReviewRating, string> = {
  not_mastered: `${NOT_MASTERED_INTERVAL_DAYS} 天后再次到期`,
  partially_mastered: `${PARTIALLY_MASTERED_INTERVAL_DAYS} 天后再次到期`,
  mastered: `至少 ${MASTERED_MIN_INTERVAL_DAYS} 天后再次到期，间隔逐次加倍，最长 ${MAX_REVIEW_INTERVAL_DAYS} 天`,
};

/** 复述评判结论标签。 */
export const VERDICT_LABELS: Record<RetellVerdict, string> = {
  correct: '正确',
  partially_correct: '部分正确',
  incorrect: '有误',
};

/** 复述问题或遗漏类型标签。 */
export const ISSUE_KIND_LABELS: Record<RetellIssueKind, string> = {
  error: '问题',
  omission: '遗漏',
};

/** 锚点来源标签。 */
export const ORIGIN_LABELS: Record<AnchorOrigin, string> = {
  selection: '选中文本',
  concept: '可追问概念',
  direct: '直接追问',
};

/** 回答版本类型标签。 */
export const ANSWER_KIND_LABELS: Record<AnswerKind, string> = {
  initial: '首次回答',
  reexplanation: '重新解释',
};

/** 生成任务的中文名称。 */
const TASK_LABELS: Record<GenerationTask, string> = {
  'answer-initial': '回答',
  'answer-followup': '追问回答',
  'answer-reexplain': '重新解释',
  diagram: '图示',
  'retell-evaluate': '复述评判',
  'summary-draft': '摘要草稿',
  'review-draft': '复习问题草稿',
};

/** 生成进行中的提示。 */
export const GENERATION_RUNNING_LABELS: Record<GenerationTask, string> = {
  'answer-initial': '正在生成回答，请稍候…',
  'answer-followup': '正在生成追问回答，请稍候…',
  'answer-reexplain': '正在重新解释，请稍候…',
  diagram: '正在生成图示，请稍候…',
  'retell-evaluate': '正在评判你的复述讲解，请稍候…',
  'summary-draft': '正在生成摘要草稿，请稍候…',
  'review-draft': '正在生成复习问题草稿，请稍候…',
};

/** 写队列中变更的中文名称。 */
export const MUTATION_LABELS: Record<Mutation['type'], string> = {
  'create-root': '创建根问题',
  'create-follow-up': '保存追问',
  'append-answer': '保存重新解释',
  'set-understanding': '保存理解状态',
  'append-summary': '保存摘要',
  'save-retell': '保存复述记录',
  'save-diagram': '保存图示',
  'create-review-question': '保存复习问题',
  'rate-review': '保存复习评分',
  'save-blind-test': '保存盲测结果',
  'create-topic': '创建分类',
  'rename-topic': '重命名分类',
  'delete-topic': '删除分类',
  'assign-tree-topic': '保存学习脉络分类',
  'delete-tree': '删除学习脉络',
};

/** 生成任务的短名称，用于失败提示。 */
export function taskLabel(task: GenerationTask): string {
  return TASK_LABELS[task];
}

/** 生成状态徽标的文字。 */
export function generationBadge(generation: GenerationState): string {
  const isRetell = generation.task === 'retell-evaluate';
  if (generation.phase === 'running') {
    return isRetell ? '评判中' : '生成中';
  }
  return isRetell ? '评判失败' : '生成失败';
}

/** 将 UTC 时刻格式化为本地 `YYYY-MM-DD HH:mm`，非法值原样返回。 */
export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  const pad = (part: number): string => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** 到期状态的可见文字。 */
export function dueStatusLabel(dueOn: string, today: string): string {
  if (dueOn < today) {
    return '已到期';
  }
  if (dueOn === today) {
    return '今日到期';
  }
  return '未到期';
}

/** 根据错误码给出下一步指引。 */
export function problemGuidance(problem: LearningProblem | null, retryable: boolean): string {
  switch (problem?.code) {
    case 'MODEL_NOT_CONFIGURED':
      return '请在 DSH 模型设置中检查默认模型配置，处理后重新发起操作。';
    case 'AGENT_UNAVAILABLE':
      return '请检查 DSH 学习回答预设、权限、沙箱与网页工具设置，处理后重新发起操作。';
    case 'MODEL_FAILED':
      return '模型服务暂时不可用，请稍后重试。';
    case 'AGENT_FAILED':
      return '回答生成没有完成，请稍后重试；若反复失败，请检查 DSH 模型与网页工具设置。';
    case 'MODEL_OUTPUT_INVALID':
      return '模型输出未通过校验，请重试。';
    case 'REVISION_CONFLICT':
      return '学习数据已更新，请重试当前操作。';
    case 'STORAGE_FAILED':
    case 'STORAGE_UNAVAILABLE':
      return '请稍后重试；若仍失败，请检查 DSH 存储状态。';
    case 'NETWORK':
      return '请检查与 DSH 的连接后重试。';
    case 'INVALID_RESPONSE':
      return 'Host 返回了无法识别的响应，请重试。';
    default:
      return retryable ? '请稍后重试。' : '请检查相关设置后重新发起操作。';
  }
}

/** 导入失败时的数据状态说明。 */
export function importErrorGuidance(problem: LearningProblem): string {
  if (problem.unknownOutcome === true) {
    return '导入结果未知：归档可能已经生效，也可能没有生效。请先点击「查询确认」刷新并核对最新数据；也可以再次点击「确认导入」，沿用同一请求标识与确认时的版本重试，若上次已生效不会重复写入。不要更换文件重新选择。';
  }
  switch (problem.code) {
    case 'IMPORT_INVALID':
      return '归档未通过校验，当前学习数据没有被替换。请选择由本插件导出的有效 ZIP 文件后重新导入。';
    case 'REVISION_CONFLICT':
      return '学习数据版本已变化，本次导入没有执行。请按最新数据摘要重新确认。';
    case 'PAYLOAD_TOO_LARGE':
      return '文件超过大小上限，当前学习数据没有被替换。请选择较小的有效归档。';
    case 'STORAGE_UNAVAILABLE':
    case 'STORAGE_FAILED':
      return '导入没有写入成功，当前学习数据保持不变。请稍后重试。';
    case 'NETWORK':
      return '导入没有写入成功，当前学习数据保持不变。请检查与 DSH 的连接后重试。';
    default:
      return '导入未完成，当前学习数据保持不变。请检查文件后重试。';
  }
}
