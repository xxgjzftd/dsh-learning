import {
  deriveBlindTestResult,
  describeDiagram,
  sortBlindTestsNewestFirst,
} from '../../shared';
import type {
  Anchor,
  AnswerKind,
  AnswerVersion,
  BlindTestRecord,
  DiagramKind,
  DiagramRecord,
  InquiryTree,
  LearningData,
  LearningNode,
  RetellIssueKind,
  RetellRecord,
  RetellVerdict,
  ReviewQuestion,
  ReviewRating,
  ReviewRecord,
  SupplementRecord,
  Topic,
  UnderstandingState,
} from '../../shared';
import {
  ARCHIVE_FORMAT_VERSION,
  countLearningData,
  normalizeExportedAt,
  type ArchiveCounts,
} from './archive-format';

/** 理解状态的中文呈现。 */
const UNDERSTANDING_LABELS: Record<UnderstandingState, string> = {
  answered: '已解答',
  understood: '已理解',
  not_understood: '未理解',
  deferred: '暂缓',
};

/** 回答版本类型的中文呈现。 */
const ANSWER_KIND_LABELS: Record<AnswerKind, string> = {
  initial: '初次回答',
  reexplanation: '重新解释',
};

/** 复习评分的中文呈现。 */
const RATING_LABELS: Record<ReviewRating, string> = {
  not_mastered: '未掌握',
  partially_mastered: '部分掌握',
  mastered: '已掌握',
};

/** 复述评判结论的中文呈现。 */
const RETELL_VERDICT_LABELS: Record<RetellVerdict, string> = {
  correct: '正确',
  partially_correct: '部分正确',
  incorrect: '有误',
};

/** 复述问题或遗漏类型的中文呈现。 */
const RETELL_ISSUE_LABELS: Record<RetellIssueKind, string> = {
  error: '错误',
  omission: '遗漏',
};

/** 图示类型的中文呈现。 */
const DIAGRAM_KIND_LABELS: Record<DiagramKind, string> = {
  comparison: '对比表',
  flow: '流程图',
  state_machine: '状态机',
  sequence: '时序图',
  concept_map: '概念关系图',
};

function labelOf<K extends string>(labels: Partial<Record<K, string>>, value: K): string {
  return labels[value] ?? value;
}

/** 锚点来源的中文呈现。 */
const ANCHOR_ORIGIN_LABELS: Record<'selection' | 'concept', string> = {
  selection: '选区',
  concept: '概念',
};

function oneLine(text: string): string {
  return text.replace(/\s+/gu, ' ').trim();
}

function inlineCode(value: string): string {
  const normalized = value.replace(/\r?\n/g, ' ');
  let longest = 0;
  for (const match of normalized.matchAll(/`+/g)) {
    longest = Math.max(longest, match[0].length);
  }
  const fence = '`'.repeat(longest + 1);
  const pad = normalized.startsWith('`') || normalized.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${normalized}${pad}${fence}`;
}

class MarkdownWriter {
  private readonly lines: string[] = [];

  push(...lines: string[]): void {
    this.lines.push(...lines);
  }

  blank(): void {
    this.lines.push('');
  }

  /** 写入一段任意 Markdown 原文，保留其换行，不先做规范化。 */
  raw(text: string): void {
    this.lines.push(text);
    this.blank();
  }

  /** 写入引用块，每行以 `>` 开头并保留调用方给出的缩进。 */
  quote(text: string, indent = ''): void {
    for (const line of text.split(/\r?\n/)) {
      this.lines.push(`${indent}> ${line}`);
    }
  }

  render(): string {
    return `${this.lines.join('\n').trimEnd()}\n`;
  }
}

function renderAnchor(writer: MarkdownWriter, anchor: Anchor): void {
  writer.push('- 锚点：');
  writer.push(`  - 来源回答版本 ID：${inlineCode(anchor.answerVersionId)}`);
  writer.push(`  - 来源类型：${ANCHOR_ORIGIN_LABELS[anchor.origin] ?? anchor.origin}`);
  writer.push('  - 引文：');
  writer.quote(anchor.quote, '    ');
  if (anchor.contextBefore !== undefined) {
    writer.push('  - 原文前文：');
    writer.quote(anchor.contextBefore, '    ');
  }
  if (anchor.contextAfter !== undefined) {
    writer.push('  - 原文后文：');
    writer.quote(anchor.contextAfter, '    ');
  }
  writer.blank();
}

function renderDiagram(
  writer: MarkdownWriter,
  diagram: DiagramRecord,
  index: number,
): void {
  writer.push(`**图示 ${index + 1}：${oneLine(diagram.spec.title)}**`);
  writer.blank();
  writer.push(`- 图示 ID：${inlineCode(diagram.id)}`);
  writer.push(`- 图示类型：${labelOf(DIAGRAM_KIND_LABELS, diagram.spec.kind)}`);
  writer.push(`- 创建时间：${diagram.createdAt}`);
  if (diagram.focus === null) {
    writer.push('- 焦点：整段回答');
  } else {
    writer.push('- 焦点引文：');
    writer.quote(diagram.focus.quote, '  ');
    if (diagram.focus.contextBefore !== undefined) {
      writer.push('  - 焦点前文：');
      writer.quote(diagram.focus.contextBefore, '    ');
    }
    if (diagram.focus.contextAfter !== undefined) {
      writer.push('  - 焦点后文：');
      writer.quote(diagram.focus.contextAfter, '    ');
    }
  }
  writer.push(`- 说明：${oneLine(diagram.spec.description)}`);
  writer.push('- 来源引文：');
  for (const [quoteIndex, quote] of diagram.spec.sourceQuotes.entries()) {
    writer.push(`  - 引文 ${quoteIndex + 1}：`);
    writer.quote(quote, '    ');
  }
  writer.blank();
  writer.push('图示文字替代：');
  writer.blank();
  writer.raw(describeDiagram(diagram.spec));
}

function renderAnswer(
  writer: MarkdownWriter,
  node: LearningNode,
  answer: AnswerVersion,
  index: number,
): void {
  const active = answer.id === node.activeAnswerVersionId;
  const kindLabel = labelOf(ANSWER_KIND_LABELS, answer.kind);
  writer.push(`###### 回答版本 ${index + 1}：${kindLabel}${active ? '（活动回答）' : ''}`);
  writer.blank();
  writer.push(`- 回答版本 ID：${inlineCode(answer.id)}`);
  writer.push(`- 类型：${kindLabel}${active ? '（活动回答）' : '（历史回答）'}`);
  writer.push(`- 创建时间：${answer.createdAt}`);
  writer.push(
    `- 可追问概念：${answer.concepts.length > 0 ? answer.concepts.map(oneLine).join('、') : '无'}`,
  );
  writer.push(
    `- 建议追问：${
      answer.suggestedQuestions.length > 0
        ? answer.suggestedQuestions.map(oneLine).join('；')
        : '无'
    }`,
  );
  writer.push('- 回答正文：');
  writer.blank();
  writer.raw(answer.markdown);
  for (const [diagramIndex, diagram] of answer.diagrams.entries()) {
    renderDiagram(writer, diagram, diagramIndex);
  }
}

function renderRetell(writer: MarkdownWriter, retell: RetellRecord): void {
  writer.push(`- 记录 ID：${inlineCode(retell.id)}`);
  writer.push(`- 回答版本 ID：${inlineCode(retell.answerVersionId)}`);
  writer.push(`- 评判结论：${labelOf(RETELL_VERDICT_LABELS, retell.verdict)}`);
  writer.push(`- 评判依据：${oneLine(retell.basis)}`);
  writer.push(`- 依据不足：${retell.insufficientEvidence ? '是' : '否'}`);
  writer.push(`- 创建时间：${retell.createdAt}`);
  writer.push('- 用户讲解：');
  writer.quote(retell.explanation, '  ');
  if (retell.issues.length === 0) {
    writer.push('- 问题与遗漏：无');
  } else {
    writer.push('- 问题与遗漏：');
    for (const issue of retell.issues) {
      writer.push(`  - ${labelOf(RETELL_ISSUE_LABELS, issue.kind)}：${oneLine(issue.detail)}`);
    }
  }
  writer.blank();
}

function renderSupplements(writer: MarkdownWriter, node: LearningNode): void {
  writer.push('**补充区（摘要回写）**');
  writer.blank();
  if (node.supplements.length === 0) {
    writer.push('无。');
    writer.blank();
    return;
  }
  for (const [index, supplement] of node.supplements.entries()) {
    renderSupplement(writer, supplement, index);
  }
}

function renderSupplement(
  writer: MarkdownWriter,
  supplement: SupplementRecord,
  index: number,
): void {
  writer.push(`- 摘要 ${index + 1}：`);
  writer.push(`  - 摘要 ID：${inlineCode(supplement.id)}`);
  writer.push(`  - 来源节点 ID：${inlineCode(supplement.sourceNodeId)}`);
  writer.push(`  - 来源回答版本 ID：${inlineCode(supplement.sourceAnswerVersionId)}`);
  writer.push(`  - 创建时间：${supplement.createdAt}`);
  writer.push('  - 摘要正文：');
  writer.quote(supplement.text, '    ');
  writer.blank();
}

function renderReviewRecords(
  writer: MarkdownWriter,
  records: readonly ReviewRecord[],
): void {
  writer.push('- 复习记录：');
  if (records.length === 0) {
    writer.push('  - 无');
    return;
  }
  for (const [index, record] of records.entries()) {
    writer.push(`  - 记录 ${index + 1}：`);
    writer.push(`    - 记录 ID：${inlineCode(record.id)}`);
    writer.push(`    - 评分：${labelOf(RATING_LABELS, record.rating)}`);
    writer.push(`    - 复习时间：${record.reviewedAt}`);
    writer.push(`    - 复习日：${record.reviewedOn}`);
    writer.push(`    - 上次到期日：${record.previousDueOn}`);
    writer.push(`    - 本次到期日：${record.dueOn}`);
    writer.push(`    - 上次间隔：${record.previousIntervalDays} 天`);
    writer.push(`    - 本次间隔：${record.intervalDays} 天`);
  }
}

function renderReviewQuestion(
  writer: MarkdownWriter,
  question: ReviewQuestion,
  records: readonly ReviewRecord[],
  index: number,
): void {
  writer.push(`**复习问题 ${index + 1}**`);
  writer.blank();
  writer.push(`- 复习问题 ID：${inlineCode(question.id)}`);
  writer.push(`- 问题：${oneLine(question.question)}`);
  writer.push(`- 参考答案：${oneLine(question.referenceAnswer)}`);
  writer.push(
    `- 解释：${question.explanation.trim().length > 0 ? oneLine(question.explanation) : '无'}`,
  );
  writer.push(`- 来源节点 ID：${inlineCode(question.sourceNodeId)}`);
  writer.push(`- 来源回答版本 ID：${inlineCode(question.sourceAnswerVersionId)}`);
  writer.push(
    `- 冻结图示 ID：${
      question.diagramIds.length > 0 ? question.diagramIds.map(inlineCode).join('、') : '无'
    }`,
  );
  writer.push(`- 当前间隔：${question.intervalDays} 天`);
  writer.push(`- 当前到期日：${question.dueOn}`);
  writer.push(
    `- 最近评分：${question.lastRating === null ? '无' : labelOf(RATING_LABELS, question.lastRating)}`,
  );
  writer.push(`- 最近评分时间：${question.lastReviewedAt === null ? '无' : question.lastReviewedAt}`);
  writer.push(`- 创建时间：${question.createdAt}`);
  renderReviewRecords(writer, records);
  writer.blank();
}

function renderNode(
  writer: MarkdownWriter,
  node: LearningNode,
  depth: number,
  reviewQuestionsByNode: ReadonlyMap<string, ReviewQuestion[]>,
  reviewRecordsByQuestion: ReadonlyMap<string, ReviewRecord[]>,
): void {
  writer.push(`##### 节点：${oneLine(node.question)}`);
  writer.blank();
  writer.push(`- 节点 ID：${inlineCode(node.id)}`);
  writer.push(`- 所属学习脉络 ID：${inlineCode(node.treeId)}`);
  writer.push(`- 父节点：${node.parentId === null ? '无（根节点）' : inlineCode(node.parentId)}`);
  writer.push(`- 活动回答版本 ID：${inlineCode(node.activeAnswerVersionId)}`);
  writer.push(`- 节点层级：${depth}`);
  writer.push(`- 问题：${oneLine(node.question)}`);
  writer.push(`- 理解状态：${labelOf(UNDERSTANDING_LABELS, node.understanding)}`);
  writer.push(`- 创建时间：${node.createdAt}`);
  writer.blank();

  if (node.anchor === null) {
    writer.push('- 锚点：无（根节点）');
    writer.blank();
  } else {
    renderAnchor(writer, node.anchor);
  }

  for (const [index, answer] of node.answers.entries()) {
    renderAnswer(writer, node, answer, index);
  }

  writer.push('**复述记录**');
  writer.blank();
  if (node.retell === null) {
    writer.push('无。');
    writer.blank();
  } else {
    renderRetell(writer, node.retell);
  }

  renderSupplements(writer, node);

  writer.push('**复习问题**');
  writer.blank();
  const nodeQuestions = reviewQuestionsByNode.get(node.id) ?? [];
  if (nodeQuestions.length === 0) {
    writer.push('无。');
    writer.blank();
  } else {
    for (const [index, question] of nodeQuestions.entries()) {
      renderReviewQuestion(
        writer,
        question,
        reviewRecordsByQuestion.get(question.id) ?? [],
        index,
      );
    }
  }
}

function renderTree(
  writer: MarkdownWriter,
  tree: InquiryTree,
  topicName: string | null,
  data: LearningData,
  reviewQuestionsByNode: ReadonlyMap<string, ReviewQuestion[]>,
  reviewRecordsByQuestion: ReadonlyMap<string, ReviewRecord[]>,
): void {
  const treeNodes = data.nodes.filter((node) => node.treeId === tree.id);
  const root = treeNodes.find((node) => node.id === tree.rootNodeId);
  writer.push(`#### 学习脉络：${oneLine(root?.question ?? '（根节点缺失）')}`);
  writer.blank();
  writer.push(`- 学习脉络 ID：${inlineCode(tree.id)}`);
  writer.push(`- 根节点 ID：${inlineCode(tree.rootNodeId)}`);
  writer.push(`- 分类：${topicName === null ? '未分类' : oneLine(topicName)}`);
  writer.push(`- 分类 ID：${tree.topicId === null ? '无' : inlineCode(tree.topicId)}`);
  writer.push(`- 创建时间：${tree.createdAt}`);
  writer.push(`- 节点数：${treeNodes.length}`);
  writer.blank();

  if (treeNodes.length === 0) {
    writer.push('暂无节点。');
    writer.blank();
    return;
  }

  const childrenByParent = new Map<string, LearningNode[]>();
  for (const node of treeNodes) {
    if (node.parentId === null) {
      continue;
    }
    const siblings = childrenByParent.get(node.parentId);
    if (siblings === undefined) {
      childrenByParent.set(node.parentId, [node]);
    } else {
      siblings.push(node);
    }
  }

  const rendered = new Set<string>();
  const walk = (node: LearningNode, depth: number): void => {
    if (rendered.has(node.id)) {
      return;
    }
    rendered.add(node.id);
    renderNode(writer, node, depth, reviewQuestionsByNode, reviewRecordsByQuestion);
    for (const child of childrenByParent.get(node.id) ?? []) {
      walk(child, depth + 1);
    }
  };

  if (root !== undefined) {
    walk(root, 0);
  }
  for (const node of treeNodes) {
    if (!rendered.has(node.id)) {
      walk(node, 0);
    }
  }
}

function renderBlindTests(
  writer: MarkdownWriter,
  data: LearningData,
  questionById: ReadonlyMap<string, ReviewQuestion>,
): void {
  writer.push('## 盲测记录');
  writer.blank();
  if (data.blindTests.length === 0) {
    writer.push('暂无盲测记录。');
    writer.blank();
    return;
  }
  for (const [index, blindTest] of sortBlindTestsNewestFirst(data.blindTests).entries()) {
    renderBlindTest(
      writer,
      blindTest,
      index,
      index === 0,
      questionById,
    );
  }
}

function renderBlindTest(
  writer: MarkdownWriter,
  blindTest: BlindTestRecord,
  index: number,
  latest: boolean,
  questionById: ReadonlyMap<string, ReviewQuestion>,
): void {
  const result = deriveBlindTestResult(blindTest);
  writer.push(`**盲测 ${index + 1}${latest ? '（最近一次）' : ''}**`);
  writer.blank();
  writer.push(`- 盲测 ID：${inlineCode(blindTest.id)}`);
  writer.push(`- 完成时间：${blindTest.createdAt}`);
  writer.push(
    `- 结果：共 ${result.totalCount} 题，正确 ${result.correctCount} 题，错误 ${result.incorrectCount} 题`,
  );
  writer.push('- 题目：');
  for (const [itemIndex, item] of blindTest.items.entries()) {
    const question = questionById.get(item.questionId);
    const text = question === undefined ? '（复习问题不存在）' : oneLine(question.question);
    writer.push(
      `  ${itemIndex + 1}. ${item.correct ? '回答正确' : '回答错误'}：${text}（题目 ID：${inlineCode(item.questionId)}）`,
    );
  }
  writer.blank();
}

function renderCounts(counts: ArchiveCounts): string {
  return [
    `${counts.topics} 个分类`,
    `${counts.trees} 条学习脉络`,
    `${counts.nodes} 个节点`,
    `${counts.answers} 个回答版本`,
    `${counts.diagrams} 个图示`,
    `${counts.supplements} 条摘要`,
    `${counts.retells} 条复述记录`,
    `${counts.reviewQuestions} 道复习问题`,
    `${counts.reviewRecords} 条复习记录`,
    `${counts.blindTests} 次盲测`,
  ].join('、');
}

/**
 * 生成归档中的 `learning.md`：按分类与学习脉络呈现全部已确认学习内容。
 *
 * 按分类分组呈现学习脉络，每条学习脉络按父子关系先序遍历节点。节点包含问题、理解状态、锚点、
 * 全部回答版本与图示、最近一次复述记录、补充区与来源复习问题，复习问题附全部复习记录。
 * 盲测记录在文末统一呈现，逐题列出问题文本与自评结果。回答正文与图示文字替代直接来自
 * 已存数据，保留 Markdown 链接。输入不被修改，不写磁盘、不调用模型。
 *
 * @param data 已确认的学习数据。
 * @param exportedAt 导出时刻。规范化后写入文档头部。
 * @returns 以换行结尾的 Markdown 文本。
 * @throws {LearningDomainError} 导出时间无效时为 `BAD_REQUEST`。
 */
export function buildLearningMarkdown(data: LearningData, exportedAt: Date | string): string {
  const instant = normalizeExportedAt(exportedAt);
  const writer = new MarkdownWriter();
  const counts = countLearningData(data);

  const reviewQuestionsByNode = new Map<string, ReviewQuestion[]>();
  for (const question of data.reviewQuestions) {
    const existing = reviewQuestionsByNode.get(question.sourceNodeId);
    if (existing === undefined) {
      reviewQuestionsByNode.set(question.sourceNodeId, [question]);
    } else {
      existing.push(question);
    }
  }

  const reviewRecordsByQuestion = new Map<string, ReviewRecord[]>();
  for (const record of data.reviewRecords) {
    const existing = reviewRecordsByQuestion.get(record.reviewQuestionId);
    if (existing === undefined) {
      reviewRecordsByQuestion.set(record.reviewQuestionId, [record]);
    } else {
      existing.push(record);
    }
  }

  const questionById = new Map<string, ReviewQuestion>();
  for (const question of data.reviewQuestions) {
    if (!questionById.has(question.id)) {
      questionById.set(question.id, question);
    }
  }

  const treesByTopic = new Map<string, InquiryTree[]>();
  for (const topic of data.topics) {
    treesByTopic.set(topic.id, []);
  }
  const uncategorizedTrees: InquiryTree[] = [];
  for (const tree of data.trees) {
    const list = tree.topicId === null ? undefined : treesByTopic.get(tree.topicId);
    if (list === undefined) {
      uncategorizedTrees.push(tree);
    } else {
      list.push(tree);
    }
  }

  writer.push('# 学习数据导出');
  writer.blank();
  writer.push(`- 导出时间：${instant}`);
  writer.push(`- 归档格式版本：${ARCHIVE_FORMAT_VERSION}`);
  writer.push(`- 数据计数：${renderCounts(counts)}`);
  writer.blank();
  writer.push('本文件用于阅读；完整数据以同归档中的 learning.json 为准。');
  writer.blank();

  writer.push('## 分类与学习脉络');
  writer.blank();
  if (data.topics.length === 0 && data.trees.length === 0) {
    writer.push('暂无分类与学习脉络。');
    writer.blank();
  }

  for (const topic of data.topics) {
    renderTopic(writer, topic, treesByTopic.get(topic.id) ?? [], data, reviewQuestionsByNode, reviewRecordsByQuestion);
  }

  if (uncategorizedTrees.length > 0) {
    writer.push('### 未分类');
    writer.blank();
    for (const tree of uncategorizedTrees) {
      renderTree(writer, tree, null, data, reviewQuestionsByNode, reviewRecordsByQuestion);
    }
  }

  renderBlindTests(writer, data, questionById);
  return writer.render();
}

function renderTopic(
  writer: MarkdownWriter,
  topic: Topic,
  trees: readonly InquiryTree[],
  data: LearningData,
  reviewQuestionsByNode: ReadonlyMap<string, ReviewQuestion[]>,
  reviewRecordsByQuestion: ReadonlyMap<string, ReviewRecord[]>,
): void {
  writer.push(`### 分类：${oneLine(topic.name)}`);
  writer.blank();
  writer.push(`- 分类 ID：${inlineCode(topic.id)}`);
  writer.push(`- 创建时间：${topic.createdAt}`);
  writer.blank();
  if (trees.length === 0) {
    writer.push('暂无学习脉络。');
    writer.blank();
    return;
  }
  for (const tree of trees) {
    renderTree(
      writer,
      tree,
      oneLine(topic.name),
      data,
      reviewQuestionsByNode,
      reviewRecordsByQuestion,
    );
  }
}
