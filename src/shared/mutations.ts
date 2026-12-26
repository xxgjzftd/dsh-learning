import { DATA_BUDGET_BYTES, INITIAL_REVIEW_INTERVAL_DAYS } from "./constants";
import {
  addCalendarDays,
  isDateKey,
  isValidTimeZone,
  nextReviewSchedule,
  toUtcInstant,
} from "./dates";
import { LearningDomainError } from "./errors";
import { matchAnchorQuote } from "./grammar";
import { mutationSchema } from "./schema";
import {
  toValidationIssues,
  validateDiagramSpec,
  validateLearningData,
  measureLearningDataBytes,
} from "./validation";
import type { Mutation, MutationContext } from "./protocol";
import type {
  Anchor,
  AnswerDraft,
  AnswerVersion,
  BlindTestRecord,
  DateKey,
  DiagramFocus,
  DiagramRecord,
  InquiryTree,
  LearningData,
  LearningNode,
  MutationResult,
  RetellRecord,
  ReviewQuestion,
  ReviewRecord,
  SupplementRecord,
  Topic,
  UtcInstant,
} from "./types";

/**
 * 纯变更归约。
 *
 * `applyMutation` 接收已提交的 `LearningData`，返回新数据与本次结果，不修改输入、不递增
 * revision、不写回执。Host 负责 revision、幂等回执与持久化。
 */

/** 纯归约结果。`data` 为应用变更后的新学习数据。`result` 为本次新建或变更的字段。 */
interface MutationOutcome {
  data: LearningData;
  result: MutationResult;
}

interface NodeLocation {
  node: LearningNode;
  index: number;
}

interface TreeLocation {
  tree: InquiryTree;
  index: number;
}

interface TopicLocation {
  topic: Topic;
  index: number;
}

interface ReviewQuestionLocation {
  question: ReviewQuestion;
  index: number;
}

function requireNode(data: LearningData, nodeId: string): NodeLocation {
  for (let index = 0; index < data.nodes.length; index += 1) {
    const node = data.nodes[index];
    if (node !== undefined && node.id === nodeId) {
      return { node, index };
    }
  }
  throw new LearningDomainError("NOT_FOUND", "未找到对应的节点。", { nodeId });
}

function requireTree(data: LearningData, treeId: string): TreeLocation {
  for (let index = 0; index < data.trees.length; index += 1) {
    const tree = data.trees[index];
    if (tree !== undefined && tree.id === treeId) {
      return { tree, index };
    }
  }
  throw new LearningDomainError("NOT_FOUND", "未找到对应的学习脉络。", {
    treeId,
  });
}

function requireTopic(data: LearningData, topicId: string): TopicLocation {
  for (let index = 0; index < data.topics.length; index += 1) {
    const topic = data.topics[index];
    if (topic !== undefined && topic.id === topicId) {
      return { topic, index };
    }
  }
  throw new LearningDomainError("NOT_FOUND", "未找到对应的分类。", { topicId });
}

function requireReviewQuestion(
  data: LearningData,
  questionId: string,
): ReviewQuestionLocation {
  for (let index = 0; index < data.reviewQuestions.length; index += 1) {
    const question = data.reviewQuestions[index];
    if (question !== undefined && question.id === questionId) {
      return { question, index };
    }
  }
  throw new LearningDomainError("NOT_FOUND", "未找到对应的复习问题。", {
    questionId,
  });
}

function findAnswer(
  node: LearningNode,
  answerVersionId: string,
): AnswerVersion | undefined {
  return node.answers.find((answer) => answer.id === answerVersionId);
}

function requireActiveAnswer(
  node: LearningNode,
  answerVersionId: string,
  staleMessage = "基准回答已不是活动回答，请刷新后重试。",
): AnswerVersion {
  const active = findAnswer(node, node.activeAnswerVersionId);
  if (active === undefined) {
    throw new LearningDomainError(
      "PRECONDITION_FAILED",
      "节点的活动回答版本不存在，请刷新后重试。",
    );
  }
  if (node.activeAnswerVersionId !== answerVersionId) {
    throw new LearningDomainError("PRECONDITION_FAILED", staleMessage);
  }
  return active;
}

interface NormalizedContext {
  now: UtcInstant;
  today: DateKey;
}

function normalizeContext(context: MutationContext): NormalizedContext {
  if (!isValidTimeZone(context.timeZone)) {
    throw new LearningDomainError(
      "BAD_REQUEST",
      "timeZone 必须为有效的 IANA 时区名称。",
    );
  }
  if (!isDateKey(context.today)) {
    throw new LearningDomainError(
      "BAD_REQUEST",
      "today 必须为有效的 YYYY-MM-DD 日期。",
    );
  }
  if (typeof context.ids !== "function") {
    throw new LearningDomainError("BAD_REQUEST", "ids 必须为 ID 生成函数。");
  }
  let now: UtcInstant;
  try {
    now = toUtcInstant(context.now);
  } catch {
    throw new LearningDomainError("BAD_REQUEST", "now 必须为有效时刻。");
  }
  return { now, today: context.today };
}

function allocateId(context: MutationContext): string {
  const id = context.ids();
  if (typeof id !== "string" || id.trim().length === 0) {
    throw new LearningDomainError("INTERNAL", "ID 生成器返回了无效的 ID。");
  }
  return id;
}

function buildAnswerVersion(
  id: string,
  kind: "initial" | "reexplanation",
  draft: AnswerDraft,
  createdAt: UtcInstant,
): AnswerVersion {
  return {
    id,
    kind,
    markdown: draft.markdown,
    concepts: draft.concepts.map((concept) => concept.trim()),
    suggestedQuestions: draft.suggestedQuestions.map((question) =>
      question.trim(),
    ),
    diagrams: [],
    createdAt,
  };
}

function copyAnchor(anchor: Anchor): Anchor {
  const copy: Anchor = {
    answerVersionId: anchor.answerVersionId,
    origin: anchor.origin,
    quote: anchor.quote,
  };
  if (anchor.contextBefore !== undefined) {
    copy.contextBefore = anchor.contextBefore;
  }
  if (anchor.contextAfter !== undefined) {
    copy.contextAfter = anchor.contextAfter;
  }
  return copy;
}

function copyFocus(focus: DiagramFocus): DiagramFocus {
  const copy: DiagramFocus = { quote: focus.quote };
  if (focus.contextBefore !== undefined) {
    copy.contextBefore = focus.contextBefore;
  }
  if (focus.contextAfter !== undefined) {
    copy.contextAfter = focus.contextAfter;
  }
  return copy;
}

function replaceNode(
  data: LearningData,
  index: number,
  node: LearningNode,
): LearningData {
  const nodes = data.nodes.slice();
  nodes[index] = node;
  return { ...data, nodes };
}

function replaceTree(
  data: LearningData,
  index: number,
  tree: InquiryTree,
): LearningData {
  const trees = data.trees.slice();
  trees[index] = tree;
  return { ...data, trees };
}

function replaceReviewQuestion(
  data: LearningData,
  index: number,
  question: ReviewQuestion,
): LearningData {
  const reviewQuestions = data.reviewQuestions.slice();
  reviewQuestions[index] = question;
  return { ...data, reviewQuestions };
}

function assertAnchorInAnswer(active: AnswerVersion, anchor: Anchor): void {
  if (anchor.origin === "direct") {
    return;
  }
  const mismatch = matchAnchorQuote(anchor, active);
  if (mismatch === "empty") {
    throw new LearningDomainError("BAD_REQUEST", "锚点引文不能为空。");
  }
  if (mismatch === "selection") {
    throw new LearningDomainError(
      "PRECONDITION_FAILED",
      "锚点引文不在父节点当前活动回答的可见文本中，请重新选择后追问。",
    );
  }
  if (mismatch === "concept") {
    throw new LearningDomainError(
      "PRECONDITION_FAILED",
      "概念锚点必须引用父节点当前活动回答的一个概念。",
    );
  }
}

function assertBudget(data: LearningData): void {
  const byteLength = measureLearningDataBytes(data);
  if (byteLength > DATA_BUDGET_BYTES) {
    throw new LearningDomainError(
      "PAYLOAD_TOO_LARGE",
      `提交后的学习数据为 ${byteLength} 字节，超过 ${DATA_BUDGET_BYTES} 字节上限。`,
    );
  }
}

/**
 * 应用一条变更并返回新数据与结果。
 *
 * 所有新建记录的 `createdAt`、`reviewedAt` 取上下文 `now` 规范化后的 UTC 时刻。初始到期日与
 * `reviewedOn` 取上下文 `today`。全部新 ID 由 `context.ids()` 依次生成。输入数据不被修改。
 * 新锚点与新增图示、复述、摘要、复习问题只引用节点当前活动回答版本。摘要追加至来源节点的
 * 父节点补充区。复习评分只接受到期问题并按三档间隔追加记录。删除分类时同一次归约清空相关
 * 学习脉络归类。删除学习脉络时级联移除其节点、复习问题、复习记录与相关盲测记录。归约后执行
 * 8 MiB 数据预算与完整 `validateLearningData` 校验。
 *
 * ID 生成顺序：`create-root` 为 tree、node、answer。`create-follow-up` 为 node、answer。
 * `append-answer` 为 answer。其余变更按创建的单条记录生成。
 *
 * @throws {LearningDomainError} 输入无效为 `BAD_REQUEST`，引用不存在为 `NOT_FOUND`，
 *   前提不满足或评分未到期为 `PRECONDITION_FAILED`/`NOT_DUE`，数据超预算为 `PAYLOAD_TOO_LARGE`。
 */
export function applyMutation(
  data: LearningData,
  mutation: Mutation,
  context: MutationContext,
): MutationOutcome {
  const { now, today } = normalizeContext(context);
  const parsedMutation = mutationSchema.safeParse(mutation);
  if (!parsedMutation.success) {
    throw new LearningDomainError("BAD_REQUEST", "变更内容无效。", {
      issues: toValidationIssues(parsedMutation.error),
    });
  }
  const input: Mutation = parsedMutation.data;

  let nextData: LearningData;
  let result: MutationResult;

  switch (input.type) {
    case "create-root": {
      const treeId = allocateId(context);
      const nodeId = allocateId(context);
      const answerVersionId = allocateId(context);
      const tree: InquiryTree = {
        id: treeId,
        topicId: null,
        rootNodeId: nodeId,
        createdAt: now,
      };
      const node: LearningNode = {
        id: nodeId,
        treeId,
        parentId: null,
        anchor: null,
        question: input.question.trim(),
        understanding: "answered",
        answers: [
          buildAnswerVersion(answerVersionId, "initial", input.answer, now),
        ],
        activeAnswerVersionId: answerVersionId,
        supplements: [],
        retell: null,
        createdAt: now,
      };
      nextData = {
        ...data,
        trees: [...data.trees, tree],
        nodes: [...data.nodes, node],
      };
      result = { treeId, nodeId, answerVersionId };
      break;
    }
    case "create-follow-up": {
      const parentLocation = requireNode(data, input.parentNodeId);
      const parent = parentLocation.node;
      const active = requireActiveAnswer(
        parent,
        input.anchor.answerVersionId,
        "锚点必须引用父节点当前的活动回答，请刷新后重试。",
      );
      assertAnchorInAnswer(active, input.anchor);
      const nodeId = allocateId(context);
      const answerVersionId = allocateId(context);
      const node: LearningNode = {
        id: nodeId,
        treeId: parent.treeId,
        parentId: parent.id,
        anchor: copyAnchor(input.anchor),
        question: input.question.trim(),
        understanding: "answered",
        answers: [
          buildAnswerVersion(answerVersionId, "initial", input.answer, now),
        ],
        activeAnswerVersionId: answerVersionId,
        supplements: [],
        retell: null,
        createdAt: now,
      };
      nextData = { ...data, nodes: [...data.nodes, node] };
      result = { treeId: parent.treeId, nodeId, answerVersionId };
      break;
    }
    case "append-answer": {
      const location = requireNode(data, input.nodeId);
      const node = location.node;
      requireActiveAnswer(node, input.baseAnswerVersionId);
      const answerVersionId = allocateId(context);
      const answer = buildAnswerVersion(
        answerVersionId,
        "reexplanation",
        input.answer,
        now,
      );
      const nextNode: LearningNode = {
        ...node,
        answers: [...node.answers, answer],
        activeAnswerVersionId: answerVersionId,
        understanding: "answered",
      };
      nextData = replaceNode(data, location.index, nextNode);
      result = { treeId: node.treeId, nodeId: node.id, answerVersionId };
      break;
    }
    case "set-understanding": {
      const location = requireNode(data, input.nodeId);
      const node = location.node;
      nextData = replaceNode(data, location.index, {
        ...node,
        understanding: input.understanding,
      });
      result = { treeId: node.treeId, nodeId: node.id };
      break;
    }
    case "append-summary": {
      const sourceLocation = requireNode(data, input.nodeId);
      const sourceNode = sourceLocation.node;
      if (sourceNode.parentId === null) {
        throw new LearningDomainError(
          "PRECONDITION_FAILED",
          "根节点不能生成摘要回写。",
        );
      }
      if (sourceNode.understanding !== "understood") {
        throw new LearningDomainError(
          "PRECONDITION_FAILED",
          "只有已理解的非根节点才能追加摘要回写。",
        );
      }
      const active = requireActiveAnswer(sourceNode, input.baseAnswerVersionId);
      const parentLocation = requireNode(data, sourceNode.parentId);
      const supplementId = allocateId(context);
      const supplement: SupplementRecord = {
        id: supplementId,
        sourceNodeId: sourceNode.id,
        sourceAnswerVersionId: active.id,
        text: input.text.trim(),
        createdAt: now,
      };
      const nextParent: LearningNode = {
        ...parentLocation.node,
        supplements: [...parentLocation.node.supplements, supplement],
      };
      nextData = replaceNode(data, parentLocation.index, nextParent);
      result = {
        treeId: parentLocation.node.treeId,
        nodeId: parentLocation.node.id,
        supplementId,
      };
      break;
    }
    case "save-retell": {
      const location = requireNode(data, input.nodeId);
      const node = location.node;
      const active = requireActiveAnswer(node, input.answerVersionId);
      const retellId = allocateId(context);
      const retell: RetellRecord = {
        id: retellId,
        answerVersionId: active.id,
        explanation: input.explanation.trim(),
        verdict: input.evaluation.verdict,
        basis: input.evaluation.basis.trim(),
        issues: input.evaluation.issues.map((issue) => ({
          kind: issue.kind,
          detail: issue.detail.trim(),
        })),
        insufficientEvidence: input.evaluation.insufficientEvidence,
        createdAt: now,
      };
      nextData = replaceNode(data, location.index, { ...node, retell });
      result = { treeId: node.treeId, nodeId: node.id, retellId };
      break;
    }
    case "save-diagram": {
      const location = requireNode(data, input.nodeId);
      const node = location.node;
      const active = requireActiveAnswer(node, input.answerVersionId);
      const focus = input.focus ?? null;
      const validation = validateDiagramSpec(input.spec, {
        question: node.question,
        answerMarkdown: active.markdown,
        ...(focus !== null ? { focusQuote: focus.quote } : {}),
      });
      if (!validation.ok) {
        throw new LearningDomainError(
          "BAD_REQUEST",
          "图示规格无效，请重新生成。",
          {
            issues: validation.issues,
          },
        );
      }
      const diagramId = allocateId(context);
      const diagram: DiagramRecord = {
        id: diagramId,
        focus: focus === null ? null : copyFocus(focus),
        spec: input.spec,
        createdAt: now,
      };
      const nextAnswer: AnswerVersion = {
        ...active,
        diagrams: [...active.diagrams, diagram],
      };
      const nextNode: LearningNode = {
        ...node,
        answers: node.answers.map((answer) =>
          answer.id === active.id ? nextAnswer : answer,
        ),
      };
      nextData = replaceNode(data, location.index, nextNode);
      result = {
        treeId: node.treeId,
        nodeId: node.id,
        answerVersionId: active.id,
        diagramId,
      };
      break;
    }
    case "create-review-question": {
      const location = requireNode(data, input.nodeId);
      const node = location.node;
      const active = requireActiveAnswer(node, input.answerVersionId);
      const reviewQuestionId = allocateId(context);
      const reviewQuestion: ReviewQuestion = {
        id: reviewQuestionId,
        sourceNodeId: node.id,
        sourceAnswerVersionId: active.id,
        question: input.question.trim(),
        referenceAnswer: input.referenceAnswer.trim(),
        explanation: input.explanation.trim(),
        diagramIds: active.diagrams.map((diagram) => diagram.id),
        intervalDays: INITIAL_REVIEW_INTERVAL_DAYS,
        dueOn: addCalendarDays(today, INITIAL_REVIEW_INTERVAL_DAYS),
        lastRating: null,
        lastReviewedAt: null,
        createdAt: now,
      };
      nextData = {
        ...data,
        reviewQuestions: [...data.reviewQuestions, reviewQuestion],
      };
      result = {
        treeId: node.treeId,
        nodeId: node.id,
        answerVersionId: active.id,
        reviewQuestionId,
        dueOn: reviewQuestion.dueOn,
      };
      break;
    }
    case "rate-review": {
      const location = requireReviewQuestion(data, input.questionId);
      const question = location.question;
      if (question.dueOn > today) {
        throw new LearningDomainError(
          "NOT_DUE",
          "该复习问题尚未到期，请刷新到期列表。",
        );
      }
      const schedule = nextReviewSchedule({
        rating: input.rating,
        reviewedOn: today,
        previousIntervalDays: question.intervalDays,
      });
      const sourceLocation = requireNode(data, question.sourceNodeId);
      const reviewRecordId = allocateId(context);
      const record: ReviewRecord = {
        id: reviewRecordId,
        reviewQuestionId: question.id,
        rating: input.rating,
        reviewedAt: now,
        reviewedOn: today,
        previousDueOn: question.dueOn,
        dueOn: schedule.dueOn,
        previousIntervalDays: question.intervalDays,
        intervalDays: schedule.intervalDays,
      };
      const nextQuestion: ReviewQuestion = {
        ...question,
        intervalDays: schedule.intervalDays,
        dueOn: schedule.dueOn,
        lastRating: input.rating,
        lastReviewedAt: now,
      };
      nextData = {
        ...replaceReviewQuestion(data, location.index, nextQuestion),
        reviewRecords: [...data.reviewRecords, record],
      };
      result = {
        treeId: sourceLocation.node.treeId,
        nodeId: sourceLocation.node.id,
        reviewQuestionId: question.id,
        reviewRecordId,
        dueOn: schedule.dueOn,
      };
      break;
    }
    case "save-blind-test": {
      for (const item of input.items) {
        requireReviewQuestion(data, item.questionId);
      }
      const blindTestId = allocateId(context);
      const blindTest: BlindTestRecord = {
        id: blindTestId,
        items: input.items.map((item) => ({
          questionId: item.questionId,
          correct: item.correct,
        })),
        createdAt: now,
      };
      nextData = { ...data, blindTests: [...data.blindTests, blindTest] };
      result = { blindTestId };
      break;
    }
    case "create-topic": {
      const topicId = allocateId(context);
      const topic: Topic = {
        id: topicId,
        name: input.name.trim(),
        createdAt: now,
      };
      nextData = { ...data, topics: [...data.topics, topic] };
      result = { topicId };
      break;
    }
    case "rename-topic": {
      const location = requireTopic(data, input.topicId);
      const nextTopic: Topic = {
        ...location.topic,
        name: input.name.trim(),
      };
      nextData = {
        ...data,
        topics: data.topics.map((topic, index) =>
          index === location.index ? nextTopic : topic,
        ),
      };
      result = { topicId: location.topic.id };
      break;
    }
    case "delete-topic": {
      const location = requireTopic(data, input.topicId);
      const trees = data.trees.map((tree) =>
        tree.topicId === location.topic.id ? { ...tree, topicId: null } : tree,
      );
      nextData = {
        ...data,
        topics: data.topics.filter((_, index) => index !== location.index),
        trees,
      };
      result = { topicId: location.topic.id };
      break;
    }
    case "delete-tree": {
      const location = requireTree(data, input.treeId);
      const removedNodeIds = new Set(
        data.nodes
          .filter((node) => node.treeId === location.tree.id)
          .map((node) => node.id),
      );
      const removedQuestionIds = new Set(
        data.reviewQuestions
          .filter((question) => removedNodeIds.has(question.sourceNodeId))
          .map((question) => question.id),
      );
      nextData = {
        ...data,
        trees: data.trees.filter((_, index) => index !== location.index),
        nodes: data.nodes.filter((node) => !removedNodeIds.has(node.id)),
        reviewQuestions: data.reviewQuestions.filter(
          (question) => !removedQuestionIds.has(question.id),
        ),
        reviewRecords: data.reviewRecords.filter(
          (record) => !removedQuestionIds.has(record.reviewQuestionId),
        ),
        blindTests: data.blindTests.filter(
          (blindTest) =>
            !blindTest.items.some((item) =>
              removedQuestionIds.has(item.questionId),
            ),
        ),
      };
      result = { treeId: location.tree.id };
      break;
    }
    case "assign-tree-topic": {
      const location = requireTree(data, input.treeId);
      if (input.topicId !== null) {
        requireTopic(data, input.topicId);
      }
      const nextTree: InquiryTree = {
        ...location.tree,
        topicId: input.topicId,
      };
      nextData = replaceTree(data, location.index, nextTree);
      result = { treeId: location.tree.id, topicId: input.topicId };
      break;
    }
  }

  assertBudget(nextData);
  const validation = validateLearningData(nextData);
  if (!validation.ok) {
    throw new LearningDomainError("INTERNAL", "变更后的学习数据未通过校验。", {
      issues: validation.issues,
    });
  }
  return { data: nextData, result };
}
