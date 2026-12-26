import { answerPlainText, normalizePlainText } from "./markdown";
import type { Anchor, AnswerVersion } from "./types";

/**
 * 引文匹配的共享纯规则。
 *
 * 本模块不依赖 Zod、Node、DOM 或 DSH。函数只返回匹配结果，错误码、issue 路径与中文
 * 文案由 validation、mutations 与生成上下文按各自语义映射。
 */

/** 锚点引文匹配结果。非 ok 时为空引文、选区引文不存在或概念不全等。 */
export type AnchorQuoteMismatch = "ok" | "empty" | "selection" | "concept";

/**
 * 判断锚点引文是否匹配来源回答。
 *
 * direct 锚点没有引文，直接返回 ok；结构约束由 anchorSchema 负责。
 */
export function matchAnchorQuote(
  anchor: Pick<Anchor, "origin" | "quote">,
  answer: Pick<AnswerVersion, "markdown" | "concepts">,
): AnchorQuoteMismatch {
  if (anchor.origin === "direct") {
    return "ok";
  }
  const quote = normalizePlainText(anchor.quote);
  if (quote.length === 0) {
    return "empty";
  }
  if (anchor.origin === "selection") {
    return answerPlainText(answer.markdown).includes(quote)
      ? "ok"
      : "selection";
  }
  return answer.concepts.some(
    (concept) => normalizePlainText(concept) === quote,
  )
    ? "ok"
    : "concept";
}

/** 焦点引文匹配结果。`answerText` 必须是 `answerPlainText` 的结果。 */
export type FocusQuoteMismatch = "ok" | "empty" | "absent";

/** 判断焦点引文规范化后是否出现在目标回答的可见文本中。 */
export function matchFocusQuote(
  quote: string,
  answerText: string,
): FocusQuoteMismatch {
  const normalized = normalizePlainText(quote);
  if (normalized.length === 0) {
    return "empty";
  }
  return answerText.includes(normalized) ? "ok" : "absent";
}
