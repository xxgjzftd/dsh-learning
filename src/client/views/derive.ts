import type {
  InquiryTree,
  LearningData,
  LearningNode,
  ReviewQuestion,
  Topic,
} from '../../shared/pure';
import {
  selectDueQuestions,
  selectUnresolvedNodes,
  type LearningClientState,
  type TopicFilter,
} from '../contracts';

/**
 * 学习视图共用的只读派生。
 *
 * 这些函数只读取快照数据，不修改状态，也不调用动作。主题筛选只作用于追问树列表，
 * 未解问题、到期复习、复习队列与盲测候选的派生始终使用完整数据。
 */

/** 追问树列表条目，包含根问题、未解数与到期数。 */
export interface TreeSummary {
  tree: InquiryTree;
  rootQuestion: string;
  unresolvedCount: number;
  dueCount: number;
  topicName: string | null;
}

/** 按追问树汇总未解问题数与到期复习数，保持快照中的树顺序。 */
export function buildTreeSummaries(state: LearningClientState): TreeSummary[] {
  const data = state.snapshot?.data;
  if (data === undefined) {
    return [];
  }
  const nodeById = new Map(data.nodes.map((node) => [node.id, node]));
  const topicById = new Map(data.topics.map((topic) => [topic.id, topic]));

  const unresolvedByTree = new Map<string, number>();
  for (const node of selectUnresolvedNodes(state)) {
    unresolvedByTree.set(node.treeId, (unresolvedByTree.get(node.treeId) ?? 0) + 1);
  }

  const dueByTree = new Map<string, number>();
  for (const question of selectDueQuestions(state)) {
    const source = nodeById.get(question.sourceNodeId);
    if (source !== undefined) {
      dueByTree.set(source.treeId, (dueByTree.get(source.treeId) ?? 0) + 1);
    }
  }

  return data.trees.map((tree) => {
    const root = nodeById.get(tree.rootNodeId);
    const topic = tree.topicId === null ? undefined : topicById.get(tree.topicId);
    return {
      tree,
      rootQuestion: root?.question ?? '根问题缺失',
      unresolvedCount: unresolvedByTree.get(tree.id) ?? 0,
      dueCount: dueByTree.get(tree.id) ?? 0,
      topicName: topic?.name ?? null,
    };
  });
}

/** 按主题筛选值过滤追问树条目，保持原顺序。 */
export function filterTreeSummaries(
  summaries: readonly TreeSummary[],
  filter: TopicFilter,
): TreeSummary[] {
  switch (filter.kind) {
    case 'all':
      return [...summaries];
    case 'uncategorized':
      return summaries.filter((summary) => summary.tree.topicId === null);
    case 'topic':
      return summaries.filter((summary) => summary.tree.topicId === filter.topicId);
  }
}

/** 读取追问树的根问题。 */
export function getRootQuestion(data: LearningData, tree: InquiryTree | null): string | null {
  if (tree === null) {
    return null;
  }
  return data.nodes.find((node) => node.id === tree.rootNodeId)?.question ?? null;
}

/** 读取节点的来源父节点。 */
export function getParentNode(data: LearningData, node: LearningNode): LearningNode | null {
  if (node.parentId === null) {
    return null;
  }
  return data.nodes.find((item) => item.id === node.parentId) ?? null;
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

/** 读取某节点的直接子节点，保持快照顺序。 */
export function getChildren(data: LearningData, nodeId: string): LearningNode[] {
  return data.nodes.filter((node) => node.parentId === nodeId);
}

/** 读取节点所属追问树的主题名称，未归类时为 null。 */
export function getNodeTopicName(data: LearningData, node: LearningNode): string | null {
  const tree = data.trees.find((item) => item.id === node.treeId);
  if (tree === undefined || tree.topicId === null) {
    return null;
  }
  return data.topics.find((topic) => topic.id === tree.topicId)?.name ?? null;
}

/** 读取复习问题所属追问树的主题名称。 */
export function getReviewTopicName(
  data: LearningData,
  question: ReviewQuestion,
): string | null {
  const source = data.nodes.find((node) => node.id === question.sourceNodeId);
  if (source === undefined) {
    return null;
  }
  return getNodeTopicName(data, source);
}

/** 节点是否已经存在复习问题。 */
export function nodeHasReviewQuestions(data: LearningData, nodeId: string): boolean {
  return data.reviewQuestions.some((question) => question.sourceNodeId === nodeId);
}

/** 回答版本在节点回答列表中的序号，从 1 开始。找不到时为 0。 */
export function getVersionNumber(node: LearningNode, answerVersionId: string): number {
  return node.answers.findIndex((answer) => answer.id === answerVersionId) + 1;
}

/** 主题筛选的当前值是否仍指向一个存在的主题。 */
export function resolveTopicFilter(
  filter: TopicFilter,
  topics: readonly Topic[],
): TopicFilter {
  if (filter.kind === 'topic' && !topics.some((topic) => topic.id === filter.topicId)) {
    return { kind: 'uncategorized' };
  }
  return filter;
}

/** 主题筛选对应的选择框值。 */
export function topicFilterValue(filter: TopicFilter): string {
  switch (filter.kind) {
    case 'all':
      return 'all';
    case 'uncategorized':
      return 'uncategorized';
    case 'topic':
      return `topic:${filter.topicId}`;
  }
}

/** 解析主题筛选选择框的值。 */
export function parseTopicFilterValue(value: string): TopicFilter {
  if (value === 'uncategorized') {
    return { kind: 'uncategorized' };
  }
  if (value.startsWith('topic:')) {
    const topicId = value.slice('topic:'.length);
    if (topicId.length > 0) {
      return { kind: 'topic', topicId };
    }
  }
  return { kind: 'all' };
}
