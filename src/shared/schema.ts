import { z } from "zod";
import {
  ANCHOR_ORIGINS,
  ANSWER_KINDS,
  BLIND_TEST_MAX_QUESTIONS,
  BLIND_TEST_MIN_QUESTIONS,
  DIAGRAM_LIMITS,
  GENERATION_TASKS,
  MAX_CONCEPTS,
  MAX_RECENT_REQUESTS,
  MAX_REVIEW_INTERVAL_DAYS,
  MAX_SOURCE_QUOTES,
  MAX_SUGGESTED_QUESTIONS,
  MIN_REVIEW_INTERVAL_DAYS,
  MIN_SOURCE_QUOTES,
  MUTATION_TYPES,
  RETELL_ISSUE_KINDS,
  RETELL_VERDICTS,
  REVIEW_RATINGS,
  UNDERSTANDING_STATES,
} from "./constants";
import {
  isDateKey,
  isUtcInstant,
  isValidTimeZone,
  nextReviewSchedule,
} from "./dates";
import { isSafeDiagramText } from "./diagram";
import { ERROR_CODES } from "./errors";
import {
  answerPlainText,
  normalizePlainText,
  validateAnswerLinks,
} from "./markdown";

/**
 * 共享 Zod 4 schema。
 *
 * 覆盖持久化状态、导入数据、全部变更、生成任务输入输出与 HTTP 请求响应。结构校验不修改
 * 输入值。业务文本由纯函数校验。Host 与测试加载本模块，Client 不引用本模块。
 */

// ---------------------------------------------------------------------------
// 基础字段
// ---------------------------------------------------------------------------

function requiredText(label: string) {
  return z.string().refine((value) => value.trim().length > 0, {
    message: `${label}不能为空。`,
  });
}

/** 实体 ID，去除首尾空白后非空。 */
export const idSchema = requiredText("ID");
/** 本地日历日。 */
export const dateKeySchema = z.string().refine(isDateKey, {
  message: "必须为有效的 YYYY-MM-DD 日期。",
});
/** UTC ISO 8601 时刻。 */
export const utcInstantSchema = z.string().refine(isUtcInstant, {
  message: "必须为 UTC ISO 8601 时刻。",
});
/** IANA 时区名称。 */
export const timeZoneSchema = z.string().refine(isValidTimeZone, {
  message: "必须为有效的 IANA 时区名称。",
});
/** 非负整数 revision。 */
export const revisionSchema = z.number().int().nonnegative();
/** 复习间隔，单位为日历日。 */
export const intervalDaysSchema = z
  .number()
  .int()
  .min(MIN_REVIEW_INTERVAL_DAYS)
  .max(MAX_REVIEW_INTERVAL_DAYS);

export const understandingStateSchema = z.enum(UNDERSTANDING_STATES);
export const answerKindSchema = z.enum(ANSWER_KINDS);
export const anchorOriginSchema = z.enum(ANCHOR_ORIGINS);
export const retellVerdictSchema = z.enum(RETELL_VERDICTS);
export const retellIssueKindSchema = z.enum(RETELL_ISSUE_KINDS);
export const reviewRatingSchema = z.enum(REVIEW_RATINGS);
export const errorCodeSchema = z.enum(ERROR_CODES);
export const generationTaskSchema = z.enum(GENERATION_TASKS);
export const mutationTypeSchema = z.enum(MUTATION_TYPES);

// ---------------------------------------------------------------------------
// 锚点、图示与复述
// ---------------------------------------------------------------------------

const quoteContextShape = {
  quote: requiredText("引文"),
  contextBefore: z.string().optional(),
  contextAfter: z.string().optional(),
};

/** 锚点。 */
export const anchorSchema = z.strictObject({
  answerVersionId: idSchema,
  origin: anchorOriginSchema,
  ...quoteContextShape,
});

/** 图示焦点。 */
export const diagramFocusSchema = z.strictObject({
  ...quoteContextShape,
});

function diagramText(label: string) {
  return requiredText(label).refine(isSafeDiagramText, {
    message: `${label}不能包含 HTML、SVG、Mermaid 或链接。`,
  });
}

const diagramTitleSchema = diagramText("图示标题");
const diagramDescriptionSchema = diagramText("图示说明");
const sourceQuotesSchema = z
  .array(diagramText("图示依据引文"))
  .min(MIN_SOURCE_QUOTES)
  .max(MAX_SOURCE_QUOTES);

const comparisonRowSchema = z.strictObject({
  label: diagramText("行标题"),
  cells: z.array(diagramText("单元格")),
});

/** 对比表规格。 */
export const comparisonDiagramSpecSchema = z.strictObject({
  kind: z.literal("comparison"),
  title: diagramTitleSchema,
  description: diagramDescriptionSchema,
  sourceQuotes: sourceQuotesSchema,
  columns: z
    .array(diagramText("列标题"))
    .min(DIAGRAM_LIMITS.comparison.columnsMin)
    .max(DIAGRAM_LIMITS.comparison.columnsMax),
  rows: z
    .array(comparisonRowSchema)
    .min(DIAGRAM_LIMITS.comparison.rowsMin)
    .max(DIAGRAM_LIMITS.comparison.rowsMax),
});

const flowNodeSchema = z.strictObject({
  id: idSchema,
  label: diagramText("流程节点标签"),
});

const flowEdgeSchema = z.strictObject({
  id: idSchema,
  from: idSchema,
  to: idSchema,
  label: diagramText("流程边标签").optional(),
});

/** 流程图规格。 */
export const flowDiagramSpecSchema = z.strictObject({
  kind: z.literal("flow"),
  title: diagramTitleSchema,
  description: diagramDescriptionSchema,
  sourceQuotes: sourceQuotesSchema,
  startId: idSchema,
  nodes: z
    .array(flowNodeSchema)
    .min(DIAGRAM_LIMITS.flow.nodesMin)
    .max(DIAGRAM_LIMITS.flow.nodesMax),
  edges: z
    .array(flowEdgeSchema)
    .min(DIAGRAM_LIMITS.flow.edgesMin)
    .max(DIAGRAM_LIMITS.flow.edgesMax),
});

const stateMachineStateSchema = z.strictObject({
  id: idSchema,
  label: diagramText("状态标签"),
});

const stateMachineTransitionSchema = z.strictObject({
  id: idSchema,
  from: idSchema,
  to: idSchema,
  label: diagramText("状态迁移标签"),
});

/** 状态机规格。 */
export const stateMachineDiagramSpecSchema = z.strictObject({
  kind: z.literal("state_machine"),
  title: diagramTitleSchema,
  description: diagramDescriptionSchema,
  sourceQuotes: sourceQuotesSchema,
  initialStateId: idSchema,
  finalStateIds: z
    .array(idSchema)
    .max(DIAGRAM_LIMITS.state_machine.statesMax)
    .optional(),
  states: z
    .array(stateMachineStateSchema)
    .min(DIAGRAM_LIMITS.state_machine.statesMin)
    .max(DIAGRAM_LIMITS.state_machine.statesMax),
  transitions: z
    .array(stateMachineTransitionSchema)
    .min(DIAGRAM_LIMITS.state_machine.transitionsMin)
    .max(DIAGRAM_LIMITS.state_machine.transitionsMax),
});

const sequenceParticipantSchema = z.strictObject({
  id: idSchema,
  label: diagramText("参与者标签"),
});

const sequenceMessageSchema = z.strictObject({
  id: idSchema,
  from: idSchema,
  to: idSchema,
  label: diagramText("消息标签"),
});

/** 时序图规格。 */
export const sequenceDiagramSpecSchema = z.strictObject({
  kind: z.literal("sequence"),
  title: diagramTitleSchema,
  description: diagramDescriptionSchema,
  sourceQuotes: sourceQuotesSchema,
  participants: z
    .array(sequenceParticipantSchema)
    .min(DIAGRAM_LIMITS.sequence.participantsMin)
    .max(DIAGRAM_LIMITS.sequence.participantsMax),
  messages: z
    .array(sequenceMessageSchema)
    .min(DIAGRAM_LIMITS.sequence.messagesMin)
    .max(DIAGRAM_LIMITS.sequence.messagesMax),
});

const conceptMapNodeSchema = z.strictObject({
  id: idSchema,
  label: diagramText("概念标签"),
});

const conceptMapRelationSchema = z.strictObject({
  id: idSchema,
  from: idSchema,
  to: idSchema,
  label: diagramText("关系标签"),
});

/** 概念关系图规格。 */
export const conceptMapDiagramSpecSchema = z.strictObject({
  kind: z.literal("concept_map"),
  title: diagramTitleSchema,
  description: diagramDescriptionSchema,
  sourceQuotes: sourceQuotesSchema,
  nodes: z
    .array(conceptMapNodeSchema)
    .min(DIAGRAM_LIMITS.concept_map.nodesMin)
    .max(DIAGRAM_LIMITS.concept_map.nodesMax),
  relations: z
    .array(conceptMapRelationSchema)
    .min(DIAGRAM_LIMITS.concept_map.relationsMin)
    .max(DIAGRAM_LIMITS.concept_map.relationsMax),
});

type DiagramRefinementContext = {
  addIssue: (issue: {
    code: "custom";
    message: string;
    path: (string | number)[];
  }) => void;
};

interface IdentifiedDiagramItem {
  id: string;
}

function checkDiagramIds(
  items: readonly (IdentifiedDiagramItem & {
    pathPrefix: string;
    index: number;
  })[],
  ctx: DiagramRefinementContext,
): void {
  const seen = new Map<string, string>();
  for (const item of items) {
    const previous = seen.get(item.id);
    if (previous !== undefined) {
      ctx.addIssue({
        code: "custom",
        message: `图示 ID「${item.id}」重复，已用于 ${previous}。`,
        path: [item.pathPrefix, item.index, "id"],
      });
    } else {
      seen.set(item.id, `${item.pathPrefix}[${item.index}]`);
    }
  }
}

function checkDiagramEndpoint(
  ids: ReadonlySet<string>,
  targetId: string,
  path: (string | number)[],
  ctx: DiagramRefinementContext,
): void {
  if (!ids.has(targetId)) {
    ctx.addIssue({
      code: "custom",
      message: `图示端点「${targetId}」不存在。`,
      path,
    });
  }
}

/**
 * 五类图示规格的结构 schema。
 *
 * 校验标题、说明、1 至 3 条引文、各类型结构与数量上限、非空且安全的文本、图内 ID 唯一、
 * 端点存在与对比表单元格数。引文来源与数值来源由 `validateDiagramSpec` 结合回答上下文校验。
 */
export const diagramSpecSchema = z
  .discriminatedUnion("kind", [
    comparisonDiagramSpecSchema,
    flowDiagramSpecSchema,
    stateMachineDiagramSpecSchema,
    sequenceDiagramSpecSchema,
    conceptMapDiagramSpecSchema,
  ])
  .superRefine((spec, ctx) => {
    const refinementContext: DiagramRefinementContext = {
      addIssue: (issue) => ctx.addIssue(issue),
    };

    switch (spec.kind) {
      case "comparison": {
        spec.rows.forEach((row, index) => {
          if (row.cells.length !== spec.columns.length) {
            ctx.addIssue({
              code: "custom",
              message: `对比表第 ${index + 1} 行必须恰好有 ${spec.columns.length} 个单元格。`,
              path: ["rows", index, "cells"],
            });
          }
        });
        return;
      }
      case "flow": {
        checkDiagramIds(
          [
            ...spec.nodes.map((node, index) => ({
              id: node.id,
              pathPrefix: "nodes",
              index,
            })),
            ...spec.edges.map((edge, index) => ({
              id: edge.id,
              pathPrefix: "edges",
              index,
            })),
          ],
          refinementContext,
        );
        const nodeIds = new Set(spec.nodes.map((node) => node.id));
        checkDiagramEndpoint(
          nodeIds,
          spec.startId,
          ["startId"],
          refinementContext,
        );
        spec.edges.forEach((edge, index) => {
          checkDiagramEndpoint(
            nodeIds,
            edge.from,
            ["edges", index, "from"],
            refinementContext,
          );
          checkDiagramEndpoint(
            nodeIds,
            edge.to,
            ["edges", index, "to"],
            refinementContext,
          );
        });
        return;
      }
      case "state_machine": {
        checkDiagramIds(
          [
            ...spec.states.map((state, index) => ({
              id: state.id,
              pathPrefix: "states",
              index,
            })),
            ...spec.transitions.map((transition, index) => ({
              id: transition.id,
              pathPrefix: "transitions",
              index,
            })),
          ],
          refinementContext,
        );
        const stateIds = new Set(spec.states.map((state) => state.id));
        checkDiagramEndpoint(
          stateIds,
          spec.initialStateId,
          ["initialStateId"],
          refinementContext,
        );
        const finalSeen = new Set<string>();
        spec.finalStateIds?.forEach((id, index) => {
          if (finalSeen.has(id)) {
            ctx.addIssue({
              code: "custom",
              message: `终态 ID「${id}」重复。`,
              path: ["finalStateIds", index],
            });
          } else {
            finalSeen.add(id);
          }
          checkDiagramEndpoint(
            stateIds,
            id,
            ["finalStateIds", index],
            refinementContext,
          );
        });
        spec.transitions.forEach((transition, index) => {
          checkDiagramEndpoint(
            stateIds,
            transition.from,
            ["transitions", index, "from"],
            refinementContext,
          );
          checkDiagramEndpoint(
            stateIds,
            transition.to,
            ["transitions", index, "to"],
            refinementContext,
          );
        });
        return;
      }
      case "sequence": {
        checkDiagramIds(
          [
            ...spec.participants.map((participant, index) => ({
              id: participant.id,
              pathPrefix: "participants",
              index,
            })),
            ...spec.messages.map((message, index) => ({
              id: message.id,
              pathPrefix: "messages",
              index,
            })),
          ],
          refinementContext,
        );
        const participantIds = new Set(
          spec.participants.map((participant) => participant.id),
        );
        spec.messages.forEach((message, index) => {
          checkDiagramEndpoint(
            participantIds,
            message.from,
            ["messages", index, "from"],
            refinementContext,
          );
          checkDiagramEndpoint(
            participantIds,
            message.to,
            ["messages", index, "to"],
            refinementContext,
          );
        });
        return;
      }
      case "concept_map": {
        checkDiagramIds(
          [
            ...spec.nodes.map((node, index) => ({
              id: node.id,
              pathPrefix: "nodes",
              index,
            })),
            ...spec.relations.map((relation, index) => ({
              id: relation.id,
              pathPrefix: "relations",
              index,
            })),
          ],
          refinementContext,
        );
        const nodeIds = new Set(spec.nodes.map((node) => node.id));
        spec.relations.forEach((relation, index) => {
          checkDiagramEndpoint(
            nodeIds,
            relation.from,
            ["relations", index, "from"],
            refinementContext,
          );
          checkDiagramEndpoint(
            nodeIds,
            relation.to,
            ["relations", index, "to"],
            refinementContext,
          );
        });
        return;
      }
    }
  });

/** 图示记录。 */
export const diagramRecordSchema = z.strictObject({
  id: idSchema,
  focus: diagramFocusSchema.nullable(),
  spec: diagramSpecSchema,
  createdAt: utcInstantSchema,
});

const retellIssueSchema = z.strictObject({
  kind: retellIssueKindSchema,
  detail: requiredText("问题或遗漏说明"),
});

const retellEvaluationShape = {
  verdict: retellVerdictSchema,
  basis: requiredText("评判依据"),
  issues: z.array(retellIssueSchema),
  insufficientEvidence: z.boolean(),
};

/** 复述评判结果。结论不是正确时至少有一项问题或遗漏。 */
export const retellEvaluationSchema = z
  .strictObject(retellEvaluationShape)
  .superRefine((evaluation, ctx) => {
    if (evaluation.verdict !== "correct" && evaluation.issues.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "结论不是正确时至少需要一项问题或遗漏。",
        path: ["issues"],
      });
    }
  });

/** 节点的最近一次复述记录。 */
export const retellRecordSchema = retellEvaluationSchema.extend({
  id: idSchema,
  answerVersionId: idSchema,
  explanation: requiredText("讲解"),
  createdAt: utcInstantSchema,
});

/** 摘要回写记录。 */
export const supplementRecordSchema = z.strictObject({
  id: idSchema,
  sourceNodeId: idSchema,
  sourceAnswerVersionId: idSchema,
  text: requiredText("摘要"),
  createdAt: utcInstantSchema,
});

// ---------------------------------------------------------------------------
// 回答版本
// ---------------------------------------------------------------------------

/**
 * 回答生成草稿。
 *
 * 校验 Markdown 非空且存在可见文本、链接合法、概念与建议追问上限及去重、概念出现在可见文本中。
 */
export const answerDraftSchema = z
  .strictObject({
    markdown: requiredText("回答"),
    concepts: z.array(requiredText("概念")).max(MAX_CONCEPTS),
    suggestedQuestions: z
      .array(requiredText("建议追问"))
      .max(MAX_SUGGESTED_QUESTIONS),
  })
  .superRefine((draft, ctx) => {
    const plainText = answerPlainText(draft.markdown);
    if (plainText.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "回答去除 Markdown 标记后没有可见文本。",
        path: ["markdown"],
      });
    }

    for (const issue of validateAnswerLinks(draft.markdown).issues) {
      ctx.addIssue({
        code: "custom",
        message: issue.message,
        path: ["markdown"],
      });
    }

    const seenConcepts = new Set<string>();
    draft.concepts.forEach((concept, index) => {
      const trimmed = concept.trim();
      if (seenConcepts.has(trimmed)) {
        ctx.addIssue({
          code: "custom",
          message: `概念「${trimmed}」重复。`,
          path: ["concepts", index],
        });
      } else {
        seenConcepts.add(trimmed);
      }
      const normalized = normalizePlainText(concept);
      if (normalized.length === 0 || !plainText.includes(normalized)) {
        ctx.addIssue({
          code: "custom",
          message: `概念「${trimmed}」未出现在回答可见文本中。`,
          path: ["concepts", index],
        });
      }
    });

    const seenSuggested = new Set<string>();
    draft.suggestedQuestions.forEach((question, index) => {
      const trimmed = question.trim();
      if (seenSuggested.has(trimmed)) {
        ctx.addIssue({
          code: "custom",
          message: `建议追问「${trimmed}」重复。`,
          path: ["suggestedQuestions", index],
        });
      } else {
        seenSuggested.add(trimmed);
      }
    });
  });

/** 回答版本。 */
export const answerVersionSchema = answerDraftSchema.extend({
  id: idSchema,
  kind: answerKindSchema,
  diagrams: z.array(diagramRecordSchema),
  createdAt: utcInstantSchema,
});

// ---------------------------------------------------------------------------
// 节点、学习脉络、分类、复习与盲测
// ---------------------------------------------------------------------------

/** 分类。 */
export const topicSchema = z.strictObject({
  id: idSchema,
  name: requiredText("分类名称"),
  createdAt: utcInstantSchema,
});

/** 学习脉络。 */
export const inquiryTreeSchema = z.strictObject({
  id: idSchema,
  topicId: idSchema.nullable(),
  rootNodeId: idSchema,
  createdAt: utcInstantSchema,
});

/** 节点。 */
export const learningNodeSchema = z
  .strictObject({
    id: idSchema,
    treeId: idSchema,
    parentId: idSchema.nullable(),
    anchor: anchorSchema.nullable(),
    question: requiredText("问题"),
    understanding: understandingStateSchema,
    answers: z.array(answerVersionSchema).min(1),
    activeAnswerVersionId: idSchema,
    supplements: z.array(supplementRecordSchema),
    retell: retellRecordSchema.nullable(),
    createdAt: utcInstantSchema,
  })
  .superRefine((node, ctx) => {
    node.answers.forEach((answer, index) => {
      if (index === 0 && answer.kind !== "initial") {
        ctx.addIssue({
          code: "custom",
          message: "首个回答版本类型必须为 initial。",
          path: ["answers", index, "kind"],
        });
      }
      if (index > 0 && answer.kind !== "reexplanation") {
        ctx.addIssue({
          code: "custom",
          message: "后续回答版本类型必须为 reexplanation。",
          path: ["answers", index, "kind"],
        });
      }
    });
    if (
      !node.answers.some((answer) => answer.id === node.activeAnswerVersionId)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "活动回答版本必须指向本节点的一个回答版本。",
        path: ["activeAnswerVersionId"],
      });
    }
  });

/** 复习问题。 */
export const reviewQuestionSchema = z
  .strictObject({
    id: idSchema,
    sourceNodeId: idSchema,
    sourceAnswerVersionId: idSchema,
    question: requiredText("复习问题"),
    referenceAnswer: requiredText("参考答案"),
    explanation: z.string(),
    diagramIds: z.array(idSchema),
    intervalDays: intervalDaysSchema,
    dueOn: dateKeySchema,
    lastRating: reviewRatingSchema.nullable(),
    lastReviewedAt: utcInstantSchema.nullable(),
    createdAt: utcInstantSchema,
  })
  .superRefine((question, ctx) => {
    const seen = new Set<string>();
    question.diagramIds.forEach((diagramId, index) => {
      if (seen.has(diagramId)) {
        ctx.addIssue({
          code: "custom",
          message: `图示 ID「${diagramId}」重复。`,
          path: ["diagramIds", index],
        });
      } else {
        seen.add(diagramId);
      }
    });
    if ((question.lastRating === null) !== (question.lastReviewedAt === null)) {
      ctx.addIssue({
        code: "custom",
        message: "最近评分与最近评分时刻必须同时为空或同时存在。",
        path: ["lastRating"],
      });
    }
  });

/** 复习记录。单条记录的调度与日期关系在 schema 中校验，链关系在 `validateLearningData` 中校验。 */
export const reviewRecordSchema = z
  .strictObject({
    id: idSchema,
    reviewQuestionId: idSchema,
    rating: reviewRatingSchema,
    reviewedAt: utcInstantSchema,
    reviewedOn: dateKeySchema,
    previousDueOn: dateKeySchema,
    dueOn: dateKeySchema,
    previousIntervalDays: intervalDaysSchema,
    intervalDays: intervalDaysSchema,
  })
  .superRefine((record, ctx) => {
    if (record.reviewedOn < record.previousDueOn) {
      ctx.addIssue({
        code: "custom",
        message: "复习日不能早于上次到期日。",
        path: ["reviewedOn"],
      });
    }
    const expected = nextReviewSchedule({
      rating: record.rating,
      reviewedOn: record.reviewedOn,
      previousIntervalDays: record.previousIntervalDays,
    });
    if (record.intervalDays !== expected.intervalDays) {
      ctx.addIssue({
        code: "custom",
        message: `该评分后的间隔必须为 ${expected.intervalDays} 天。`,
        path: ["intervalDays"],
      });
    }
    if (record.dueOn !== expected.dueOn) {
      ctx.addIssue({
        code: "custom",
        message: `到期日必须为复习日加 ${expected.intervalDays} 天，即 ${expected.dueOn}。`,
        path: ["dueOn"],
      });
    }
  });

/** 盲测题目。 */
export const blindTestItemSchema = z.strictObject({
  questionId: idSchema,
  correct: z.boolean(),
});

/** 盲测题目列表，3 至 5 道且问题不重复。 */
export const blindTestItemsSchema = z
  .array(blindTestItemSchema)
  .min(BLIND_TEST_MIN_QUESTIONS)
  .max(BLIND_TEST_MAX_QUESTIONS)
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    items.forEach((item, index) => {
      if (seen.has(item.questionId)) {
        ctx.addIssue({
          code: "custom",
          message: `盲测题目「${item.questionId}」重复。`,
          path: [index, "questionId"],
        });
      } else {
        seen.add(item.questionId);
      }
    });
  });

/** 盲测记录。 */
export const blindTestRecordSchema = z.strictObject({
  id: idSchema,
  items: blindTestItemsSchema,
  createdAt: utcInstantSchema,
});

/** 学习数据。 */
export const learningDataSchema = z.strictObject({
  topics: z.array(topicSchema),
  trees: z.array(inquiryTreeSchema),
  nodes: z.array(learningNodeSchema),
  reviewQuestions: z.array(reviewQuestionSchema),
  reviewRecords: z.array(reviewRecordSchema),
  blindTests: z.array(blindTestRecordSchema),
});

/** 变更结果字段。全部字段可省略，`topicId` 为 `null` 表示取消归类。 */
export const mutationResultSchema = z.strictObject({
  treeId: idSchema.optional(),
  nodeId: idSchema.optional(),
  answerVersionId: idSchema.optional(),
  diagramId: idSchema.optional(),
  retellId: idSchema.optional(),
  supplementId: idSchema.optional(),
  reviewQuestionId: idSchema.optional(),
  reviewRecordId: idSchema.optional(),
  blindTestId: idSchema.optional(),
  topicId: idSchema.nullable().optional(),
  dueOn: dateKeySchema.optional(),
});

/** 操作回执。 */
export const appliedRequestSchema = z.strictObject({
  requestId: requiredText("请求标识"),
  requestHash: requiredText("请求摘要"),
  result: mutationResultSchema,
  revision: revisionSchema,
});

/** 持久化学习状态。 */
export const learningStateSchema = z.strictObject({
  revision: revisionSchema,
  data: learningDataSchema,
  recentRequests: z.array(appliedRequestSchema).max(MAX_RECENT_REQUESTS),
});

/** 只读学习快照。 */
export const learningSnapshotSchema = z.strictObject({
  revision: revisionSchema,
  data: learningDataSchema,
  today: dateKeySchema,
  timeZone: timeZoneSchema,
});

// ---------------------------------------------------------------------------
// 变更
// ---------------------------------------------------------------------------

export const createRootMutationSchema = z.strictObject({
  type: z.literal("create-root"),
  question: requiredText("问题"),
  answer: answerDraftSchema,
});

export const createFollowUpMutationSchema = z.strictObject({
  type: z.literal("create-follow-up"),
  parentNodeId: idSchema,
  anchor: anchorSchema,
  question: requiredText("问题"),
  answer: answerDraftSchema,
});

export const appendAnswerMutationSchema = z.strictObject({
  type: z.literal("append-answer"),
  nodeId: idSchema,
  baseAnswerVersionId: idSchema,
  answer: answerDraftSchema,
});

export const setUnderstandingMutationSchema = z.strictObject({
  type: z.literal("set-understanding"),
  nodeId: idSchema,
  understanding: understandingStateSchema,
});

export const appendSummaryMutationSchema = z.strictObject({
  type: z.literal("append-summary"),
  nodeId: idSchema,
  baseAnswerVersionId: idSchema,
  text: requiredText("摘要"),
});

export const saveRetellMutationSchema = z.strictObject({
  type: z.literal("save-retell"),
  nodeId: idSchema,
  answerVersionId: idSchema,
  explanation: requiredText("讲解"),
  evaluation: retellEvaluationSchema,
});

export const saveDiagramMutationSchema = z.strictObject({
  type: z.literal("save-diagram"),
  nodeId: idSchema,
  answerVersionId: idSchema,
  focus: diagramFocusSchema.nullable().optional(),
  spec: diagramSpecSchema,
});

export const createReviewQuestionMutationSchema = z.strictObject({
  type: z.literal("create-review-question"),
  nodeId: idSchema,
  answerVersionId: idSchema,
  question: requiredText("复习问题"),
  referenceAnswer: requiredText("参考答案"),
  explanation: z.string(),
});

export const rateReviewMutationSchema = z.strictObject({
  type: z.literal("rate-review"),
  questionId: idSchema,
  rating: reviewRatingSchema,
});

export const saveBlindTestMutationSchema = z.strictObject({
  type: z.literal("save-blind-test"),
  items: blindTestItemsSchema,
});

export const createTopicMutationSchema = z.strictObject({
  type: z.literal("create-topic"),
  name: requiredText("分类名称"),
});

export const renameTopicMutationSchema = z.strictObject({
  type: z.literal("rename-topic"),
  topicId: idSchema,
  name: requiredText("分类名称"),
});

export const deleteTopicMutationSchema = z.strictObject({
  type: z.literal("delete-topic"),
  topicId: idSchema,
});

export const assignTreeTopicMutationSchema = z.strictObject({
  type: z.literal("assign-tree-topic"),
  treeId: idSchema,
  topicId: idSchema.nullable(),
});

/** 全部提交变更的 schema。 */
export const mutationSchema = z.discriminatedUnion("type", [
  createRootMutationSchema,
  createFollowUpMutationSchema,
  appendAnswerMutationSchema,
  setUnderstandingMutationSchema,
  appendSummaryMutationSchema,
  saveRetellMutationSchema,
  saveDiagramMutationSchema,
  createReviewQuestionMutationSchema,
  rateReviewMutationSchema,
  saveBlindTestMutationSchema,
  createTopicMutationSchema,
  renameTopicMutationSchema,
  deleteTopicMutationSchema,
  assignTreeTopicMutationSchema,
]);

// ---------------------------------------------------------------------------
// 生成
// ---------------------------------------------------------------------------

export const answerInitialInputSchema = z.strictObject({
  question: requiredText("问题"),
});

export const answerFollowupInputSchema = z.strictObject({
  parentNodeId: idSchema,
  anchor: anchorSchema,
  question: requiredText("问题"),
});

export const answerReexplainInputSchema = z.strictObject({
  nodeId: idSchema,
  baseAnswerVersionId: idSchema,
});

export const diagramGenerationInputSchema = z.strictObject({
  nodeId: idSchema,
  answerVersionId: idSchema,
  focus: diagramFocusSchema.nullable().optional(),
});

export const retellEvaluateInputSchema = z.strictObject({
  nodeId: idSchema,
  answerVersionId: idSchema,
  explanation: requiredText("讲解"),
});

export const summaryDraftInputSchema = z.strictObject({
  nodeId: idSchema,
  baseAnswerVersionId: idSchema,
});

export const reviewDraftInputSchema = z.strictObject({
  nodeId: idSchema,
  sourceAnswerVersionId: idSchema,
});

/** 生成请求，`task` 与 `input` 按任务配对。 */
export const generateRequestSchema = z.discriminatedUnion("task", [
  z.strictObject({
    expectedRevision: revisionSchema,
    task: z.literal("answer-initial"),
    input: answerInitialInputSchema,
  }),
  z.strictObject({
    expectedRevision: revisionSchema,
    task: z.literal("answer-followup"),
    input: answerFollowupInputSchema,
  }),
  z.strictObject({
    expectedRevision: revisionSchema,
    task: z.literal("answer-reexplain"),
    input: answerReexplainInputSchema,
  }),
  z.strictObject({
    expectedRevision: revisionSchema,
    task: z.literal("diagram"),
    input: diagramGenerationInputSchema,
  }),
  z.strictObject({
    expectedRevision: revisionSchema,
    task: z.literal("retell-evaluate"),
    input: retellEvaluateInputSchema,
  }),
  z.strictObject({
    expectedRevision: revisionSchema,
    task: z.literal("summary-draft"),
    input: summaryDraftInputSchema,
  }),
  z.strictObject({
    expectedRevision: revisionSchema,
    task: z.literal("review-draft"),
    input: reviewDraftInputSchema,
  }),
]);

/** 图示生成结果。 */
export const diagramGenerationResultSchema = z.union([
  z.strictObject({
    applicable: z.literal(false),
    reason: requiredText("不可图示原因"),
  }),
  z.strictObject({
    applicable: z.literal(true),
    spec: diagramSpecSchema,
  }),
]);

/** 摘要草稿。 */
export const summaryDraftSchema = z.strictObject({
  text: requiredText("摘要"),
});

/** 复习问题草稿。 */
export const reviewDraftSchema = z.strictObject({
  question: requiredText("复习问题"),
  referenceAnswer: requiredText("参考答案"),
  explanation: z.string(),
});

/** 任一生成任务的结果。 */
export const generationResultSchema = z.union([
  answerDraftSchema,
  diagramGenerationResultSchema,
  retellEvaluationSchema,
  summaryDraftSchema,
  reviewDraftSchema,
]);

// ---------------------------------------------------------------------------
// HTTP 请求与响应
// ---------------------------------------------------------------------------

const validationIssueSchema = z.strictObject({
  path: z.string(),
  message: z.string(),
});

/** 错误附加信息。 */
export const errorDetailsSchema = z.looseObject({
  currentRevision: revisionSchema.optional(),
  outcome: z.literal("unknown").optional(),
  issues: z.array(validationIssueSchema).optional(),
});

/** 接口错误体。 */
export const apiErrorSchema = z.strictObject({
  code: errorCodeSchema,
  message: requiredText("错误消息"),
  retryable: z.boolean(),
  details: errorDetailsSchema.optional(),
});

/** 失败响应包络。 */
export const apiFailureSchema = z.strictObject({
  ok: z.literal(false),
  error: apiErrorSchema,
});

/** 成功响应包络工厂。 */
export function apiSuccessSchema<T extends z.ZodType>(data: T) {
  return z.strictObject({
    ok: z.literal(true),
    data,
  });
}

/** 查询请求。 */
export const queryRequestSchema = z.strictObject({
  timeZone: timeZoneSchema,
});

/** 查询响应。 */
export const queryResponseSchema = z.union([
  apiSuccessSchema(learningSnapshotSchema),
  apiFailureSchema,
]);

/** 提交请求。 */
export const commitRequestSchema = z.strictObject({
  expectedRevision: revisionSchema,
  requestId: requiredText("请求标识"),
  timeZone: timeZoneSchema,
  mutation: mutationSchema,
});

/** 提交响应。 */
export const commitResponseSchema = z.union([
  apiSuccessSchema(
    z.strictObject({
      snapshot: learningSnapshotSchema,
      result: mutationResultSchema,
    }),
  ),
  apiFailureSchema,
]);

/** 生成响应。 */
export const generateResponseSchema = z.union([
  apiSuccessSchema(
    z.strictObject({
      baseRevision: revisionSchema,
      result: generationResultSchema,
    }),
  ),
  apiFailureSchema,
]);

const importRevisionInputSchema = z.preprocess(
  (value) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  revisionSchema,
);

const importConfirmInputSchema = z.preprocess(
  (value) => (value === "true" ? true : value),
  z.literal(true),
);

/**
 * 导入请求的查询参数。
 *
 * 逻辑形态为 `{ expectedRevision: number, requestId, confirm: true, timeZone }`，同时接受
 * URL 查询中的十进制字符串 `expectedRevision` 与字符串 `'true'`，转换后的输出类型不变。
 */
export const importRequestSchema = z.strictObject({
  expectedRevision: importRevisionInputSchema,
  requestId: requiredText("请求标识"),
  confirm: importConfirmInputSchema,
  timeZone: timeZoneSchema,
});

/** 导入响应。 */
export const importResponseSchema = z.union([
  apiSuccessSchema(
    z.strictObject({
      snapshot: learningSnapshotSchema,
    }),
  ),
  apiFailureSchema,
]);
