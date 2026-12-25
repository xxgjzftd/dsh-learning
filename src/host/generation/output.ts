import type { ZodType } from 'zod';
import {
  answerDraftSchema,
  diagramGenerationResultSchema,
  retellEvaluationSchema,
  reviewDraftSchema,
  summaryDraftSchema,
} from '../../shared/schema';
import type { ReviewDraft, SummaryDraft } from '../../shared/protocol';
import type {
  AnswerDraft,
  DiagramGenerationResult,
  DiagramValidationContext,
  RetellEvaluation,
  ValidationIssue,
} from '../../shared/types';
import { validateDiagramSpec, toValidationIssues } from '../../shared/validation';

/**
 * 模型输出提取与校验。
 *
 * 模型文本先提取唯一的 JSON 对象，再执行共享 Zod schema 与业务校验。回答草稿的
 * `answerDraftSchema` 已包含 `validateAnswerLinks` 的链接校验。图示结果在 schema 之后
 * 再由 `validateDiagramSpec` 校验逐字引文、数值来源与焦点。
 */

/** 输出校验结果。失败时 `issues` 为可直接显示与用于修复的中文问题列表。 */
export type OutputValidation<T> =
  | { ok: true; value: T }
  | { ok: false; issues: ValidationIssue[] };

function outputIssue(message: string): ValidationIssue {
  return { path: '$', message };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function tryParseObject(text: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return isPlainObject(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 扫描文本中括号配平的 `{...}` 片段。
 *
 * 只在对象内部识别字符串与转义，避免说明文字中的引号干扰。片段是否合法仍由
 * `JSON.parse` 决定。
 */
function scanObjectSpans(text: string): string[] {
  const spans: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (depth === 0) {
      if (char === '{') {
        depth = 1;
        start = index;
      }
      continue;
    }
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        spans.push(text.slice(start, index + 1));
        start = -1;
      }
    }
  }
  return spans;
}

/**
 * 从模型文本中提取单个 JSON 对象。
 *
 * 整段文本本身必须是 JSON 对象。也允许对象被代码围栏或说明文字包围，但文本中只能存在
 * 一个可解析的 JSON 对象。顶层数组、标量、多个对象、无对象与非法 JSON 均返回问题列表。
 */
export function parseJsonObject(text: string): OutputValidation<Record<string, unknown>> {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, issues: [outputIssue('模型没有返回任何文本。')] };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (isPlainObject(parsed)) {
      return { ok: true, value: parsed };
    }
    return { ok: false, issues: [outputIssue('输出必须是单个 JSON 对象。')] };
  } catch {
    // 继续尝试提取被围栏或说明文字包围的对象。
  }

  const deFenced = trimmed
    .replace(/^```[A-Za-z0-9_-]*[ \t]*\r?\n?/, '')
    .replace(/\r?\n?```$/, '')
    .trim();
  if (deFenced !== trimmed && deFenced.length > 0) {
    try {
      const parsed: unknown = JSON.parse(deFenced);
      if (isPlainObject(parsed)) {
        return { ok: true, value: parsed };
      }
      return { ok: false, issues: [outputIssue('输出必须是单个 JSON 对象。')] };
    } catch {
      // 围栏内的内容不是独立 JSON，继续扫描。
    }
  }

  const objects: Record<string, unknown>[] = [];
  for (const span of scanObjectSpans(trimmed)) {
    const parsed = tryParseObject(span);
    if (parsed !== undefined) {
      objects.push(parsed);
    }
  }
  if (objects.length === 1 && objects[0] !== undefined) {
    return { ok: true, value: objects[0] };
  }
  if (objects.length > 1) {
    return { ok: false, issues: [outputIssue('只能返回一个 JSON 对象。')] };
  }
  return { ok: false, issues: [outputIssue('未找到合法的 JSON 对象。')] };
}

function validateWithSchema<T>(text: string, schema: ZodType<T>): OutputValidation<T> {
  const extracted = parseJsonObject(text);
  if (!extracted.ok) {
    return extracted;
  }
  const parsed = schema.safeParse(extracted.value);
  if (!parsed.success) {
    return { ok: false, issues: toValidationIssues(parsed.error) };
  }
  return { ok: true, value: parsed.data };
}

/**
 * 校验回答草稿输出。
 *
 * `answerDraftSchema` 同时校验字段集合、Markdown 可见文本、概念与建议追问上限和去重、
 * 概念出现在回答可见文本中，以及通过共享 `validateAnswerLinks` 校验链接。
 */
export function validateAnswerDraftOutput(text: string): OutputValidation<AnswerDraft> {
  return validateWithSchema(text, answerDraftSchema);
}

/**
 * 校验图示输出。
 *
 * 先校验 `applicable` 判别联合，适用时再按当前问题、目标回答与焦点校验结构、逐字引文、
 * 数值来源与文本安全。
 */
export function validateDiagramOutput(
  text: string,
  context: DiagramValidationContext,
): OutputValidation<DiagramGenerationResult> {
  const result = validateWithSchema(text, diagramGenerationResultSchema);
  if (!result.ok || !result.value.applicable) {
    return result;
  }
  const business = validateDiagramSpec(result.value.spec, context);
  if (!business.ok) {
    return { ok: false, issues: business.issues };
  }
  return result;
}

/** 校验复述评判输出。 */
export function validateRetellOutput(text: string): OutputValidation<RetellEvaluation> {
  return validateWithSchema(text, retellEvaluationSchema);
}

/** 校验摘要草稿输出。 */
export function validateSummaryOutput(text: string): OutputValidation<SummaryDraft> {
  return validateWithSchema(text, summaryDraftSchema);
}

/** 校验复习问题草稿输出。 */
export function validateReviewOutput(text: string): OutputValidation<ReviewDraft> {
  return validateWithSchema(text, reviewDraftSchema);
}
