import { UNRESOLVED_UNDERSTANDING_STATES } from "./constants";
import type {
  BlindTestRecord,
  DateKey,
  LearningData,
  LearningNode,
  ReviewQuestion,
  ReviewRecord,
  UnderstandingState,
  UtcInstant,
} from "./types";

/**
 * 学习数据的只读派生。
 *
 * 本模块不依赖 Zod、Node、DOM 或 DSH，Client 与 Host 共用。所有函数都不修改输入。
 * 未解问题是 `understanding` 属于 `UNRESOLVED_UNDERSTANDING_STATES` 的节点。到期问题是
 * `dueOn <= today` 的复习问题。排序口径与架构一致。
 */

/** 单条学习脉络的汇总计数。 */
export interface TreeSummary {
  treeId: string;
  rootNodeId: string;
  rootQuestion: string;
  nodeCount: number;
  /** 本条学习脉络的未解节点数。 */
  unresolvedCount: number;
  /** 本条学习脉络来源的复习问题数。 */
  reviewQuestionCount: number;
  /** 本条学习脉络来源且已到期的复习问题数。 */
  dueCount: number;
}

/** 全局汇总计数。 */
interface GlobalSummary {
  treeCount: number;
  nodeCount: number;
  unresolvedCount: number;
  reviewQuestionCount: number;
  dueCount: number;
}

/** 一次盲测的派生结果。 */
interface BlindTestResult {
  blindTestId: string;
  createdAt: UtcInstant;
  totalCount: number;
  correctCount: number;
  incorrectCount: number;
  /** 回答错误的复习问题 ID，按盲测题目顺序。 */
  incorrectQuestionIds: string[];
}

function compareTextAscending(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function compareCreatedAtAscending(
  left: { createdAt: UtcInstant; id: string },
  right: { createdAt: UtcInstant; id: string },
): number {
  const timeDifference =
    Date.parse(left.createdAt) - Date.parse(right.createdAt);
  if (timeDifference !== 0) {
    return timeDifference;
  }
  return compareTextAscending(left.id, right.id);
}

function compareReviewQuestions(
  left: ReviewQuestion,
  right: ReviewQuestion,
): number {
  const dueDifference = compareTextAscending(left.dueOn, right.dueOn);
  if (dueDifference !== 0) {
    return dueDifference;
  }
  return compareCreatedAtAscending(left, right);
}

const UNRESOLVED_STATES = new Set<UnderstandingState>(
  UNRESOLVED_UNDERSTANDING_STATES,
);

function isUnresolved(node: LearningNode): boolean {
  return UNRESOLVED_STATES.has(node.understanding);
}

function isDue(question: ReviewQuestion, today: DateKey): boolean {
  return question.dueOn <= today;
}

/** 节点到根的路径，顺序为根节点到该节点。 */
export function getNodeTrail(data: LearningData, nodeId: string): LearningNode[] {
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const trail: LearningNode[] = [];
  const seen = new Set<string>();
  let current = byId.get(nodeId);
  while (current !== undefined && !seen.has(current.id)) {
    seen.add(current.id);
    trail.push(current);
    current = current.parentId === null ? undefined : byId.get(current.parentId);
  }
  return trail.reverse();
}

/**
 * 派生全部学习脉络的汇总。
 *
 * 返回顺序与 `data.trees` 一致。每条学习脉络的未解数按节点计数，到期数与复习问题数按
 * `reviewQuestion.sourceNodeId` 归属到学习脉络。`today` 为请求时区的本地日历日。
 */
export function deriveTreeSummary(
  data: LearningData,
  today: DateKey,
): TreeSummary[] {
  const summaries = new Map<string, TreeSummary>();
  for (const tree of data.trees) {
    if (summaries.has(tree.id)) {
      continue;
    }
    summaries.set(tree.id, {
      treeId: tree.id,
      rootNodeId: tree.rootNodeId,
      rootQuestion: "",
      nodeCount: 0,
      unresolvedCount: 0,
      reviewQuestionCount: 0,
      dueCount: 0,
    });
  }

  const treeIdByNodeId = new Map<string, string>();
  for (const node of data.nodes) {
    treeIdByNodeId.set(node.id, node.treeId);
    const summary = summaries.get(node.treeId);
    if (summary === undefined) {
      continue;
    }
    summary.nodeCount += 1;
    if (isUnresolved(node)) {
      summary.unresolvedCount += 1;
    }
    if (node.id === summary.rootNodeId) {
      summary.rootQuestion = node.question;
    }
  }

  for (const question of data.reviewQuestions) {
    const treeId = treeIdByNodeId.get(question.sourceNodeId);
    if (treeId === undefined) {
      continue;
    }
    const summary = summaries.get(treeId);
    if (summary === undefined) {
      continue;
    }
    summary.reviewQuestionCount += 1;
    if (isDue(question, today)) {
      summary.dueCount += 1;
    }
  }

  return data.trees
    .map((tree) => summaries.get(tree.id))
    .filter((summary): summary is TreeSummary => summary !== undefined);
}

/**
 * 派生全局汇总计数。
 *
 * 全局未解数是节点数，全局到期数是复习问题数。分类筛选不参与计数。
 */
export function deriveGlobalSummary(
  data: LearningData,
  today: DateKey,
): GlobalSummary {
  let unresolvedCount = 0;
  for (const node of data.nodes) {
    if (isUnresolved(node)) {
      unresolvedCount += 1;
    }
  }
  let dueCount = 0;
  for (const question of data.reviewQuestions) {
    if (isDue(question, today)) {
      dueCount += 1;
    }
  }
  return {
    treeCount: data.trees.length,
    nodeCount: data.nodes.length,
    unresolvedCount,
    reviewQuestionCount: data.reviewQuestions.length,
    dueCount,
  };
}

/**
 * 派生未解问题列表。
 *
 * 返回 `understanding` 属于 `UNRESOLVED_UNDERSTANDING_STATES` 的节点，按 `createdAt`
 * 降序、`id` 升序排列。
 */
export function deriveUnresolvedNodes(data: LearningData): LearningNode[] {
  return data.nodes.filter(isUnresolved).sort((left, right) => {
    const timeDifference =
      Date.parse(right.createdAt) - Date.parse(left.createdAt);
    if (timeDifference !== 0) {
      return timeDifference;
    }
    return compareTextAscending(left.id, right.id);
  });
}

/**
 * 派生到期复习问题。
 *
 * 返回 `dueOn <= today` 的问题，按 `dueOn`、`createdAt`、`id` 升序排列。
 */
export function deriveDueQuestions(
  data: LearningData,
  today: DateKey,
): ReviewQuestion[] {
  return data.reviewQuestions
    .filter((question) => isDue(question, today))
    .sort(compareReviewQuestions);
}

/**
 * 派生完整复习队列。
 *
 * 包含全部已保存的复习问题，按 `dueOn`、`createdAt`、`id` 升序排列。不受分类筛选与
 * `today` 影响。到期问题集合与队列排序一致。
 */
export function deriveReviewQueue(data: LearningData): ReviewQuestion[] {
  return [...data.reviewQuestions].sort(compareReviewQuestions);
}

/**
 * 按复习问题分组复习记录，保留记录在数组中的追加顺序。
 *
 * 每个复习问题都会出现在返回的 Map 中，没有记录时对应空数组。未知 `reviewQuestionId`
 * 的记录也会按该 ID 分组，供复习链校验识别孤立记录。本函数不判断记录链是否连续。
 */
export function groupReviewRecordsByQuestion(
  data: LearningData,
): Map<string, ReviewRecord[]> {
  const groups = new Map<string, ReviewRecord[]>();
  for (const question of data.reviewQuestions) {
    if (!groups.has(question.id)) {
      groups.set(question.id, []);
    }
  }
  for (const record of data.reviewRecords) {
    const existing = groups.get(record.reviewQuestionId);
    if (existing === undefined) {
      groups.set(record.reviewQuestionId, [record]);
    } else {
      existing.push(record);
    }
  }
  return groups;
}

/** 统计一次盲测的题数、正确数与错题列表，保持题目顺序。 */
export function countBlindTestItems(
  items: readonly { questionId: string; correct: boolean }[],
) {
  const incorrectQuestionIds: string[] = [];
  let correctCount = 0;
  for (const item of items) {
    if (item.correct) {
      correctCount += 1;
    } else {
      incorrectQuestionIds.push(item.questionId);
    }
  }
  return {
    totalCount: items.length,
    correctCount,
    incorrectCount: incorrectQuestionIds.length,
    incorrectQuestionIds,
  };
}

/**
 * 派生一次盲测的正确数、错误数与错题列表。
 *
 * 正确数、错误数与错题列表均从 `items` 计算，不读取或写入存储冗余计数。
 */
export function deriveBlindTestResult(
  record: BlindTestRecord,
): BlindTestResult {
  return {
    blindTestId: record.id,
    createdAt: record.createdAt,
    ...countBlindTestItems(record.items),
  };
}

/**
 * 将盲测记录按完成时间倒序排列。
 *
 * 完成时间相同的记录（例如同一批导入或测试替身）按数组追加顺序倒序，后追加者优先。
 * 不修改输入数组。
 */
export function sortBlindTestsNewestFirst(
  records: readonly BlindTestRecord[],
): BlindTestRecord[] {
  return records
    .map((record, index) => ({ record, index }))
    .sort((left, right) => {
      const leftTime = Date.parse(left.record.createdAt);
      const rightTime = Date.parse(right.record.createdAt);
      if (
        Number.isFinite(leftTime) &&
        Number.isFinite(rightTime) &&
        leftTime !== rightTime
      ) {
        return rightTime - leftTime;
      }
      return right.index - left.index;
    })
    .map(({ record }) => record);
}

/**
 * 派生最近一次盲测结果。
 *
 * 最近一次按完成时间倒序选择，完成时间相同按数组后追加者优先。没有记录时返回 `null`。
 */
export function deriveLatestBlindTest(
  data: LearningData,
): BlindTestResult | null {
  const latest = sortBlindTestsNewestFirst(data.blindTests)[0];
  return latest === undefined ? null : deriveBlindTestResult(latest);
}
