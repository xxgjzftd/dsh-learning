import { DATA_BUDGET_BYTES, INITIAL_REVIEW_INTERVAL_DAYS } from "./constants";
import { collectDiagramTextEntries, extractNumericTokens } from "./diagram";
import { answerPlainText, normalizePlainText } from "./markdown";
import {
  diagramSpecSchema,
  learningDataSchema,
  learningStateSchema,
} from "./schema";
import { groupReviewRecordsByQuestion } from "./derive";
import { canonicalJsonStringify } from "./state";
import type {
  AnswerVersion,
  DiagramValidationContext,
  LearningData,
  LearningNode,
  ReviewRecord,
  ValidationIssue,
  ValidationResult,
} from "./types";

/**
 * 跨实体校验、图示引文与数值来源校验、数据预算校验。
 *
 * 本模块使用 Zod schema 与纯函数，供 Host 存储打开、提交后校验与导入替换使用。
 * `validateLearningData` 先执行完整 schema，再校验 ID 唯一、引用、学习脉络与父链、回答版本、
 * 锚点、摘要、复述、图示、复习问题与记录链、盲测与 8 MiB 数据预算。
 */

interface ZodLikeIssue {
  path?: readonly PropertyKey[];
  message: string;
  code?: string;
  keys?: readonly string[];
}

interface ZodLikeError {
  issues: readonly ZodLikeIssue[];
}

function joinPath(basePath: string, segments: readonly PropertyKey[]): string {
  let path = basePath;
  for (const segment of segments) {
    if (typeof segment === "number") {
      path += `[${segment}]`;
    } else if (typeof segment === "string" && segment.length > 0) {
      path += path.length > 0 ? `.${segment}` : segment;
    }
  }
  return path.length > 0 ? path : "$";
}

function localizeZodIssue(issue: ZodLikeIssue): string {
  if (issue.code === "custom" || /[\u3400-\u9fff]/u.test(issue.message)) {
    return issue.message;
  }
  switch (issue.code) {
    case "invalid_type":
      return "字段类型无效或缺少必填字段。";
    case "too_small":
      return "字段长度或数值低于允许下限。";
    case "too_big":
      return "字段长度或数值超过允许上限。";
    case "unrecognized_keys":
      return issue.keys !== undefined && issue.keys.length > 0
        ? `包含不支持的字段：${issue.keys.join("、")}。`
        : "包含不支持的字段。";
    case "invalid_value":
      return "字段取值不在允许范围内。";
    case "invalid_union":
      return "字段结构不符合任一允许格式。";
    case "invalid_format":
      return "字段格式无效。";
    default:
      return "字段格式无效。";
  }
}

/**
 * 将 Zod 校验问题转换为共享 `ValidationIssue`，并把内置英文消息替换为中文说明。
 *
 * `basePath` 会作为问题路径的前缀。
 */
export function toValidationIssues(
  error: ZodLikeError,
  basePath = "",
): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: joinPath(basePath, issue.path ?? []),
    message: localizeZodIssue(issue),
  }));
}

function prefixIssuePath(basePath: string, path: string): string {
  if (path === "$" || path.length === 0) {
    return basePath;
  }
  return basePath.length > 0 ? `${basePath}.${path}` : path;
}

function pushIssues(
  target: ValidationIssue[],
  basePath: string,
  issues: readonly ValidationIssue[],
): void {
  for (const issue of issues) {
    target.push({
      path: prefixIssuePath(basePath, issue.path),
      message: issue.message,
    });
  }
}

function issueAt(
  issues: ValidationIssue[],
  path: string,
  message: string,
): void {
  issues.push({ path, message });
}

/**
 * 校验图示规格的结构、引文与数值来源。
 *
 * 结构部分复用 `diagramSpecSchema`，包含类型、数量上限、文本安全、图内 ID 唯一与端点。
 * 引文与数值校验使用 `context`：
 * - `focusQuote` 非空时，规范化后必须出现在目标回答的可见文本中。
 * - 每条 `sourceQuotes` 规范化后必须出现在当前问题、目标回答可见文本或焦点引文中。
 * - 标题、说明、引文、列、行、单元格与全部标签中的数值 token，规范化后必须出现在
 *   当前问题、目标回答或焦点引文中。ID 字段不参与数值提取。
 *
 * @returns `issues` 路径以 `spec.` 或 `focus.quote` 开头。`ok` 等价于无问题。
 */
export function validateDiagramSpec(
  spec: unknown,
  context: DiagramValidationContext,
): ValidationResult {
  const parsed = diagramSpecSchema.safeParse(spec);
  if (!parsed.success) {
    return { ok: false, issues: toValidationIssues(parsed.error, "spec") };
  }
  const validSpec = parsed.data;
  const issues: ValidationIssue[] = [];

  const normalizedQuestion = normalizePlainText(context.question);
  const answerText = answerPlainText(context.answerMarkdown);
  const normalizedFocus =
    context.focusQuote === undefined
      ? undefined
      : normalizePlainText(context.focusQuote);

  if (normalizedFocus !== undefined) {
    if (normalizedFocus.length === 0 || !answerText.includes(normalizedFocus)) {
      issueAt(
        issues,
        "focus.quote",
        "图示焦点引文规范化后必须出现在目标回答中。",
      );
    }
  }

  const sourceTexts: string[] = [normalizedQuestion, answerText];
  if (normalizedFocus !== undefined && normalizedFocus.length > 0) {
    sourceTexts.push(normalizedFocus);
  }

  for (let index = 0; index < validSpec.sourceQuotes.length; index += 1) {
    const quote = validSpec.sourceQuotes[index] ?? "";
    const normalizedQuote = normalizePlainText(quote);
    if (
      normalizedQuote.length === 0 ||
      !sourceTexts.some((sourceText) => sourceText.includes(normalizedQuote))
    ) {
      issueAt(
        issues,
        `spec.sourceQuotes[${index}]`,
        "图示依据引文规范化后必须出现在当前问题、目标回答或焦点引文中。",
      );
    }
  }

  const sourceNumberTokens = new Set<string>();
  for (const sourceText of sourceTexts) {
    for (const token of extractNumericTokens(sourceText)) {
      sourceNumberTokens.add(token);
    }
  }

  const reported = new Set<string>();
  for (const entry of collectDiagramTextEntries(validSpec)) {
    for (const token of extractNumericTokens(entry.text)) {
      if (sourceNumberTokens.has(token)) {
        continue;
      }
      const reportKey = `${entry.path}\u0000${token}`;
      if (reported.has(reportKey)) {
        continue;
      }
      reported.add(reportKey);
      issueAt(
        issues,
        `spec.${entry.path}`,
        `图示中的数值「${token}」必须出现在当前问题、目标回答或焦点引文中。`,
      );
    }
  }

  return { ok: issues.length === 0, issues };
}

/**
 * 计算字符串按 UTF-8 编码的字节数。
 *
 * 不依赖 TextEncoder、Buffer 或 Node 类型。代理对按 4 字节计算。JSON 序列化输出中的
 * 孤立代理项已被转义为 ASCII，因此可用于测量 JSON 文本。
 */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * 测量学习数据规范化 JSON 序列化后的 UTF-8 字节数。
 *
 * `validateLearningData` 与提交、导入使用同一预算常量与测量方法。
 */
export function measureLearningDataBytes(data: LearningData): number {
  return utf8ByteLength(canonicalJsonStringify(data));
}

interface Indexed<T> {
  item: T;
  index: number;
}

interface IndexedAnswer {
  node: LearningNode;
  nodeIndex: number;
  answer: AnswerVersion;
  answerIndex: number;
}

function firstIndexed<T>(
  items: readonly T[],
  idOf: (item: T) => string,
): Map<string, Indexed<T>> {
  const result = new Map<string, Indexed<T>>();
  items.forEach((item, index) => {
    const id = idOf(item);
    if (!result.has(id)) {
      result.set(id, { item, index });
    }
  });
  return result;
}

function checkAnchor(
  node: LearningNode,
  sourceAnswer: AnswerVersion,
  anchorPath: string,
  issues: ValidationIssue[],
): void {
  const anchor = node.anchor;
  if (anchor === null) {
    return;
  }
  const normalizedQuote = normalizePlainText(anchor.quote);
  if (normalizedQuote.length === 0) {
    issueAt(issues, anchorPath, "锚点引文规范化后不能为空。");
    return;
  }
  if (anchor.origin === "selection") {
    const plainText = answerPlainText(sourceAnswer.markdown);
    if (!plainText.includes(normalizedQuote)) {
      issueAt(
        issues,
        anchorPath,
        "选区锚点的引文必须出现在来源回答版本的可见文本中。",
      );
    }
    return;
  }
  const matched = sourceAnswer.concepts.some(
    (concept) => normalizePlainText(concept) === normalizedQuote,
  );
  if (!matched) {
    issueAt(
      issues,
      anchorPath,
      "概念锚点的引文必须等于来源回答版本的一个概念。",
    );
  }
}

/**
 * 校验学习数据的全部结构与跨实体不变量。
 *
 * 先执行 `learningDataSchema`。通过后校验：全部实体 ID 全局唯一。分类、学习脉络、节点、回答版本、
 * 锚点、摘要、复述、图示、复习问题、复习记录与盲测的引用与约束。每条学习脉络唯一根节点、父链无环
 * 并到达根节点。锚点引文与概念匹配。摘要来源为直接子节点。图示引文与数值来源。
 * 复习记录连续链与问题当前字段一致。盲测题目存在。最后检查规范化 JSON 的 8 MiB 预算。
 *
 * @returns `ok` 为真表示数据可直接持久化或替换当前状态。问题按可读路径逐条返回。
 */
export function validateLearningData(input: unknown): ValidationResult {
  const parsed = learningDataSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: toValidationIssues(parsed.error) };
  }
  const data: LearningData = parsed.data;
  const issues: ValidationIssue[] = [];

  // ---- 全局 ID 唯一 ----
  const idLocations = new Map<string, string>();
  const registerId = (id: string, path: string): void => {
    const previous = idLocations.get(id);
    if (previous !== undefined) {
      issueAt(issues, path, `ID「${id}」重复，已用于 ${previous}。`);
    } else {
      idLocations.set(id, path);
    }
  };

  data.topics.forEach((topic, index) =>
    registerId(topic.id, `topics[${index}].id`),
  );
  data.trees.forEach((tree, index) =>
    registerId(tree.id, `trees[${index}].id`),
  );
  data.nodes.forEach((node, nodeIndex) => {
    registerId(node.id, `nodes[${nodeIndex}].id`);
    node.answers.forEach((answer, answerIndex) => {
      registerId(answer.id, `nodes[${nodeIndex}].answers[${answerIndex}].id`);
      answer.diagrams.forEach((diagram, diagramIndex) => {
        registerId(
          diagram.id,
          `nodes[${nodeIndex}].answers[${answerIndex}].diagrams[${diagramIndex}].id`,
        );
      });
    });
    node.supplements.forEach((supplement, supplementIndex) => {
      registerId(
        supplement.id,
        `nodes[${nodeIndex}].supplements[${supplementIndex}].id`,
      );
    });
    if (node.retell !== null) {
      registerId(node.retell.id, `nodes[${nodeIndex}].retell.id`);
    }
  });
  data.reviewQuestions.forEach((question, index) =>
    registerId(question.id, `reviewQuestions[${index}].id`),
  );
  data.reviewRecords.forEach((record, index) =>
    registerId(record.id, `reviewRecords[${index}].id`),
  );
  data.blindTests.forEach((blindTest, index) =>
    registerId(blindTest.id, `blindTests[${index}].id`),
  );

  // ---- 索引 ----
  const topicById = firstIndexed(data.topics, (topic) => topic.id);
  const treeById = firstIndexed(data.trees, (tree) => tree.id);
  const nodeById = firstIndexed(data.nodes, (node) => node.id);
  const questionById = firstIndexed(
    data.reviewQuestions,
    (question) => question.id,
  );

  const answerById = new Map<string, IndexedAnswer>();
  data.nodes.forEach((node, nodeIndex) => {
    node.answers.forEach((answer, answerIndex) => {
      if (!answerById.has(answer.id)) {
        answerById.set(answer.id, { node, nodeIndex, answer, answerIndex });
      }
    });
  });

  // ---- 分类与学习脉络的引用 ----
  data.trees.forEach((tree, treeIndex) => {
    if (tree.topicId !== null && !topicById.has(tree.topicId)) {
      issueAt(
        issues,
        `trees[${treeIndex}].topicId`,
        "学习脉络引用的分类不存在。",
      );
    }
  });

  data.nodes.forEach((node, nodeIndex) => {
    if (!treeById.has(node.treeId)) {
      issueAt(issues, `nodes[${nodeIndex}].treeId`, "节点引用的学习脉络不存在。");
    }
  });

  // ---- 每条学习脉络的根节点与父节点为空约束 ----
  for (const [treeIndex, tree] of data.trees.entries()) {
    const treePath = `trees[${treeIndex}]`;
    const rootLocation = nodeById.get(tree.rootNodeId);
    if (rootLocation === undefined) {
      issueAt(issues, `${treePath}.rootNodeId`, "学习脉络的根节点不存在。");
      continue;
    }
    const root = rootLocation.item;
    if (root.treeId !== tree.id) {
      issueAt(
        issues,
        `nodes[${rootLocation.index}].treeId`,
        "根节点必须属于其学习脉络。",
      );
    }
    if (root.parentId !== null) {
      issueAt(
        issues,
        `nodes[${rootLocation.index}].parentId`,
        "根节点的父节点必须为空。",
      );
    }
    if (root.anchor !== null) {
      issueAt(
        issues,
        `nodes[${rootLocation.index}].anchor`,
        "根节点不能带锚点。",
      );
    }

    const treeNodes = data.nodes
      .map((node, index) => ({ node, index }))
      .filter(({ node }) => node.treeId === tree.id);
    const parentless = treeNodes.filter(({ node }) => node.parentId === null);
    if (parentless.length !== 1) {
      issueAt(
        issues,
        `${treePath}.rootNodeId`,
        `每条学习脉络必须恰好有一个无父节点的根节点，当前有 ${parentless.length} 个。`,
      );
    }
    for (const { node, index } of treeNodes) {
      if (node.id !== tree.rootNodeId && node.parentId === null) {
        issueAt(
          issues,
          `nodes[${index}].parentId`,
          "同一学习脉络只能有一个根节点。",
        );
      }
    }
  }

  // ---- 节点父级、锚点与父链 ----
  for (const [nodeIndex, node] of data.nodes.entries()) {
    const nodePath = `nodes[${nodeIndex}]`;
    const parentLocation =
      node.parentId === null ? undefined : nodeById.get(node.parentId);

    if (node.parentId === null) {
      if (node.anchor !== null) {
        issueAt(issues, `${nodePath}.anchor`, "没有父节点的节点不能带锚点。");
      }
    } else {
      if (parentLocation === undefined) {
        issueAt(issues, `${nodePath}.parentId`, "节点的父节点不存在。");
      } else {
        if (parentLocation.item.treeId !== node.treeId) {
          issueAt(issues, `${nodePath}.parentId`, "父节点必须位于同一学习脉络。");
        }
        if (parentLocation.item.id === node.id) {
          issueAt(issues, `${nodePath}.parentId`, "节点不能以自身为父节点。");
        }
      }

      if (node.anchor === null) {
        issueAt(issues, `${nodePath}.anchor`, "非根节点必须带锚点。");
      } else {
        const anchorPath = `${nodePath}.anchor`;
        const sourceLocation = answerById.get(node.anchor.answerVersionId);
        if (sourceLocation === undefined) {
          issueAt(
            issues,
            `${anchorPath}.answerVersionId`,
            "锚点引用的回答版本不存在。",
          );
        } else {
          if (
            parentLocation !== undefined &&
            sourceLocation.node.id !== parentLocation.item.id
          ) {
            issueAt(
              issues,
              `${anchorPath}.answerVersionId`,
              "锚点必须引用父节点的一个回答版本。",
            );
          }
          checkAnchor(node, sourceLocation.answer, anchorPath, issues);
        }
      }
    }

    if (!treeById.has(node.treeId)) {
      continue;
    }
    const tree = treeById.get(node.treeId)?.item;
    if (tree === undefined || node.parentId === null) {
      continue;
    }
    const visited = new Set<string>([node.id]);
    let current: LearningNode = node;
    let problem: "cycle" | "missing" | "cross_tree" | null = null;
    while (current.parentId !== null) {
      const parentId = current.parentId;
      if (visited.has(parentId)) {
        problem = "cycle";
        break;
      }
      const currentParent = nodeById.get(parentId)?.item;
      if (currentParent === undefined) {
        problem = "missing";
        break;
      }
      if (currentParent.treeId !== node.treeId) {
        problem = "cross_tree";
        break;
      }
      visited.add(currentParent.id);
      current = currentParent;
    }
    if (problem === "cycle") {
      issueAt(issues, `${nodePath}.parentId`, "节点父链存在环。");
    } else if (problem === "missing") {
      issueAt(issues, `${nodePath}.parentId`, "节点父链中的父节点不存在。");
    } else if (problem === "cross_tree") {
      issueAt(issues, `${nodePath}.parentId`, "节点父链跨越了学习脉络。");
    } else if (current.id !== tree.rootNodeId) {
      issueAt(
        issues,
        `${nodePath}.parentId`,
        "节点父链必须终止于本条学习脉络的根节点。",
      );
    }
  }

  // ---- 图示引文与数值来源 ----
  for (const [nodeIndex, node] of data.nodes.entries()) {
    for (const [answerIndex, answer] of node.answers.entries()) {
      for (const [diagramIndex, diagram] of answer.diagrams.entries()) {
        const context: DiagramValidationContext = {
          question: node.question,
          answerMarkdown: answer.markdown,
        };
        if (diagram.focus !== null) {
          context.focusQuote = diagram.focus.quote;
        }
        const result = validateDiagramSpec(diagram.spec, context);
        pushIssues(
          issues,
          `nodes[${nodeIndex}].answers[${answerIndex}].diagrams[${diagramIndex}]`,
          result.issues,
        );
      }
    }
  }

  // ---- 摘要回写与复述记录 ----
  for (const [nodeIndex, node] of data.nodes.entries()) {
    const nodePath = `nodes[${nodeIndex}]`;
    for (const [supplementIndex, supplement] of node.supplements.entries()) {
      const supplementPath = `${nodePath}.supplements[${supplementIndex}]`;
      const sourceLocation = nodeById.get(supplement.sourceNodeId);
      if (sourceLocation === undefined) {
        issueAt(
          issues,
          `${supplementPath}.sourceNodeId`,
          "摘要来源节点不存在。",
        );
      } else {
        if (sourceLocation.item.parentId !== node.id) {
          issueAt(
            issues,
            `${supplementPath}.sourceNodeId`,
            "摘要来源节点必须是本节点的直接子节点。",
          );
        }
        if (sourceLocation.item.treeId !== node.treeId) {
          issueAt(
            issues,
            `${supplementPath}.sourceNodeId`,
            "摘要来源节点必须与本节点位于同一学习脉络。",
          );
        }
      }
      const sourceAnswerLocation = answerById.get(
        supplement.sourceAnswerVersionId,
      );
      if (sourceAnswerLocation === undefined) {
        issueAt(
          issues,
          `${supplementPath}.sourceAnswerVersionId`,
          "摘要来源回答版本不存在。",
        );
      } else if (
        sourceLocation !== undefined &&
        sourceAnswerLocation.node.id !== sourceLocation.item.id
      ) {
        issueAt(
          issues,
          `${supplementPath}.sourceAnswerVersionId`,
          "摘要必须绑定来源节点的一个回答版本。",
        );
      }
    }

    if (node.retell !== null) {
      const retellPath = `${nodePath}.retell`;
      const retellAnswerLocation = answerById.get(node.retell.answerVersionId);
      if (retellAnswerLocation === undefined) {
        issueAt(
          issues,
          `${retellPath}.answerVersionId`,
          "复述记录引用的回答版本不存在。",
        );
      } else if (retellAnswerLocation.node.id !== node.id) {
        issueAt(
          issues,
          `${retellPath}.answerVersionId`,
          "复述记录必须绑定本节点的一个回答版本。",
        );
      }
    }
  }

  // ---- 复习问题引用与图示冻结集合 ----
  for (const [questionIndex, question] of data.reviewQuestions.entries()) {
    const questionPath = `reviewQuestions[${questionIndex}]`;
    const sourceNodeLocation = nodeById.get(question.sourceNodeId);
    if (sourceNodeLocation === undefined) {
      issueAt(
        issues,
        `${questionPath}.sourceNodeId`,
        "复习问题的来源节点不存在。",
      );
    }
    const sourceAnswerLocation = answerById.get(question.sourceAnswerVersionId);
    if (sourceAnswerLocation === undefined) {
      issueAt(
        issues,
        `${questionPath}.sourceAnswerVersionId`,
        "复习问题的来源回答版本不存在。",
      );
    } else {
      if (
        sourceNodeLocation === undefined ||
        sourceAnswerLocation.node.id !== question.sourceNodeId
      ) {
        issueAt(
          issues,
          `${questionPath}.sourceAnswerVersionId`,
          "复习问题的来源回答版本必须属于来源节点。",
        );
      }
      const availableDiagramIds = new Set(
        sourceAnswerLocation.answer.diagrams.map((diagram) => diagram.id),
      );
      question.diagramIds.forEach((diagramId, diagramIndex) => {
        if (!availableDiagramIds.has(diagramId)) {
          issueAt(
            issues,
            `${questionPath}.diagramIds[${diagramIndex}]`,
            "复习问题冻结的图示必须全部属于来源回答版本。",
          );
        }
      });
    }
  }

  // ---- 复习记录连续链 ----
  const recordIndexByRecord = new Map<ReviewRecord, number>();
  data.reviewRecords.forEach((record, index) => {
    if (!recordIndexByRecord.has(record)) {
      recordIndexByRecord.set(record, index);
    }
  });
  const recordPath = (record: ReviewRecord): string => {
    const index = recordIndexByRecord.get(record);
    return index === undefined ? "reviewRecords" : `reviewRecords[${index}]`;
  };

  for (const [recordIndex, record] of data.reviewRecords.entries()) {
    if (!questionById.has(record.reviewQuestionId)) {
      issueAt(
        issues,
        `reviewRecords[${recordIndex}].reviewQuestionId`,
        "复习记录引用的复习问题不存在。",
      );
    }
  }

  const reviewGroups = groupReviewRecordsByQuestion(data);
  for (const [questionIndex, question] of data.reviewQuestions.entries()) {
    const questionPath = `reviewQuestions[${questionIndex}]`;
    const records = reviewGroups.get(question.id) ?? [];

    if (records.length === 0) {
      if (question.lastRating !== null || question.lastReviewedAt !== null) {
        issueAt(
          issues,
          `${questionPath}.lastRating`,
          "没有复习记录时最近评分与最近评分时刻必须为空。",
        );
      }
      if (question.intervalDays !== INITIAL_REVIEW_INTERVAL_DAYS) {
        issueAt(
          issues,
          `${questionPath}.intervalDays`,
          "没有复习记录时间隔必须保持初始值 1 天。",
        );
      }
      continue;
    }

    const first = records[0];
    if (
      first !== undefined &&
      first.previousIntervalDays !== INITIAL_REVIEW_INTERVAL_DAYS
    ) {
      issueAt(
        issues,
        `${recordPath(first)}.previousIntervalDays`,
        "首次复习记录的 previousIntervalDays 必须为 1。",
      );
    }
    for (let recordIndex = 1; recordIndex < records.length; recordIndex += 1) {
      const previous = records[recordIndex - 1];
      const current = records[recordIndex];
      if (previous === undefined || current === undefined) {
        continue;
      }
      if (current.previousDueOn !== previous.dueOn) {
        issueAt(
          issues,
          `${recordPath(current)}.previousDueOn`,
          "复习记录的 previousDueOn 必须等于上一条记录的 dueOn。",
        );
      }
      if (current.previousIntervalDays !== previous.intervalDays) {
        issueAt(
          issues,
          `${recordPath(current)}.previousIntervalDays`,
          "复习记录的 previousIntervalDays 必须等于上一条记录的 intervalDays。",
        );
      }
    }

    const last = records[records.length - 1];
    if (last !== undefined) {
      if (question.dueOn !== last.dueOn) {
        issueAt(
          issues,
          `${questionPath}.dueOn`,
          "复习问题的 dueOn 必须等于最后一条复习记录的 dueOn。",
        );
      }
      if (question.intervalDays !== last.intervalDays) {
        issueAt(
          issues,
          `${questionPath}.intervalDays`,
          "复习问题的 intervalDays 必须等于最后一条复习记录的 intervalDays。",
        );
      }
      if (question.lastRating !== last.rating) {
        issueAt(
          issues,
          `${questionPath}.lastRating`,
          "复习问题的 lastRating 必须等于最后一条复习记录的 rating。",
        );
      }
      if (question.lastReviewedAt !== last.reviewedAt) {
        issueAt(
          issues,
          `${questionPath}.lastReviewedAt`,
          "复习问题的 lastReviewedAt 必须等于最后一条复习记录的 reviewedAt。",
        );
      }
    }
  }

  // ---- 盲测引用 ----
  for (const [blindTestIndex, blindTest] of data.blindTests.entries()) {
    for (const [itemIndex, item] of blindTest.items.entries()) {
      if (!questionById.has(item.questionId)) {
        issueAt(
          issues,
          `blindTests[${blindTestIndex}].items[${itemIndex}].questionId`,
          "盲测题目引用的复习问题不存在。",
        );
      }
    }
  }

  // ---- 数据预算 ----
  const byteLength = measureLearningDataBytes(data);
  if (byteLength > DATA_BUDGET_BYTES) {
    issueAt(
      issues,
      "data",
      `学习数据规范化 JSON 为 ${byteLength} 字节，超过 ${DATA_BUDGET_BYTES} 字节上限。`,
    );
  }

  return { ok: issues.length === 0, issues };
}

/**
 * 校验持久化的学习状态。
 *
 * 校验状态结构、操作回执上限与 `requestId` 唯一、回执版本不超过当前 revision，并复用
 * `validateLearningData` 校验全部数据与 8 MiB 预算。`recentRequests` 不进入快照与导出。
 */
export function validateLearningState(input: unknown): ValidationResult {
  const parsed = learningStateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: toValidationIssues(parsed.error) };
  }
  const state = parsed.data;
  const issues: ValidationIssue[] = [];

  const dataResult = validateLearningData(state.data);
  for (const issue of dataResult.issues) {
    issueAt(
      issues,
      issue.path === "data" ? "data" : `data.${issue.path}`,
      issue.message,
    );
  }

  const seenRequestIds = new Set<string>();
  state.recentRequests.forEach((request, index) => {
    if (seenRequestIds.has(request.requestId)) {
      issueAt(
        issues,
        `recentRequests[${index}].requestId`,
        `请求标识「${request.requestId}」重复。`,
      );
    } else {
      seenRequestIds.add(request.requestId);
    }
    if (request.revision > state.revision) {
      issueAt(
        issues,
        `recentRequests[${index}].revision`,
        "操作回执的 revision 不能大于当前状态 revision。",
      );
    }
  });

  return { ok: issues.length === 0, issues };
}
