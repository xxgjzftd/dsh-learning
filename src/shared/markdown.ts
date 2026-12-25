import { toString } from "mdast-util-to-string";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { ValidationIssue, ValidationResult } from "./types";

/**
 * Markdown 可见文本投影与回答链接校验。
 *
 * 解析链与 Client 的 react-markdown 一致，使用 unified、remark-parse 与 remark-gfm。
 * 本模块不依赖 Zod、Node、DOM 或 DSH，是纯函数模块。
 */

interface MarkdownNode {
  type: string;
  value?: string;
  url?: string;
  alt?: string | null;
  identifier?: string;
  children?: MarkdownNode[];
  position?: {
    start?: { offset?: number };
    end?: { offset?: number };
  };
}

const markdownProcessor = unified().use(remarkParse).use(remarkGfm);

function parseMarkdown(markdown: string): MarkdownNode {
  return markdownProcessor.parse(markdown) as unknown as MarkdownNode;
}

/**
 * 将文本规范化为唯一比较形式。
 *
 * 先做 Unicode NFKC 兼容归一化，再把连续空白折叠为一个 ASCII 空格并去除首尾空白。
 * 引文、概念、数值 token 与可见文本的比较统一使用该函数。
 */
export function normalizePlainText(text: string): string {
  return text.normalize("NFKC").replace(/\s+/gu, " ").trim();
}

function nodeText(node: MarkdownNode): string {
  return toString(node, { includeHtml: false, includeImageAlt: true });
}

function inlineChildrenText(node: MarkdownNode): string {
  return (node.children ?? []).map(inlineText).join("");
}

function inlineText(node: MarkdownNode): string {
  switch (node.type) {
    case "text":
    case "inlineCode":
    case "image":
    case "imageReference":
      return nodeText(node);
    case "break":
      return " ";
    case "html":
    case "footnoteReference":
      return "";
    case "link":
    case "linkReference":
    case "emphasis":
    case "strong":
    case "delete":
      return inlineChildrenText(node);
    default:
      return nodeText(node);
  }
}

function blockChildrenText(nodes: readonly MarkdownNode[]): string {
  return nodes
    .map(blockText)
    .filter((part) => part.length > 0)
    .join(" ");
}

function blockText(node: MarkdownNode): string {
  switch (node.type) {
    case "root":
    case "list":
    case "listItem":
    case "blockquote":
    case "table":
    case "footnoteDefinition":
      return blockChildrenText(node.children ?? []);
    case "paragraph":
    case "heading":
    case "tableCell":
      return inlineChildrenText(node);
    case "tableRow":
      return (node.children ?? [])
        .map(blockText)
        .filter((part) => part.length > 0)
        .join(" ");
    case "code":
      return nodeText(node);
    case "html":
    case "definition":
    case "thematicBreak":
    case "yaml":
    case "toml":
      return "";
    default:
      return node.children === undefined
        ? nodeText(node)
        : blockChildrenText(node.children);
  }
}

/**
 * 生成回答 Markdown 的可见文本投影。
 *
 * 按文档顺序提取标题、段落、列表项、表格单元格、引用、链接文字、图片替代文本、行内代码、
 * 代码块与脚注内容，忽略原始 HTML 标签、链接目标与格式标记，再做 NFKC 与空白折叠。
 * 块、列表项与表格单元格之间以空格分隔。行内元素直接拼接。
 */
export function answerPlainText(markdown: string): string {
  return normalizePlainText(blockText(parseMarkdown(markdown)));
}

function linkTargetError(url: string | undefined): string | null {
  if (typeof url !== "string" || url.trim().length === 0) {
    return "链接目标为空。";
  }
  if (!/^https?:\/\//i.test(url)) {
    return "链接仅允许 http 或 https 协议。";
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "链接目标无法解析。";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "链接仅允许 http 或 https 协议。";
  }
  if (parsed.hostname.length === 0) {
    return "链接目标无法解析。";
  }
  return null;
}

function rawSource(markdown: string, node: MarkdownNode): string | undefined {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (typeof start !== "number" || typeof end !== "number") {
    return undefined;
  }
  return markdown.slice(start, end);
}

/**
 * 校验回答 Markdown 中的链接。
 *
 * 只接受显式 Markdown 链接与尖括号自动链接，目标必须为可解析的 http 或 https URL。
 * 代码块与行内代码中的文本不参与校验。代码外由 GFM 自动链接的裸 URL、裸邮箱、
 * 非法协议、相对地址与无法解析的目标均产生问题。图片只作为替代文本显示，其目标不是来源链接，
 * 不参与校验。引用式链接按其定义校验。
 *
 * @returns `ok` 为假时，`issues` 逐条给出路径与中文原因。
 */
export function validateAnswerLinks(markdown: string): ValidationResult {
  let tree: MarkdownNode;
  try {
    tree = parseMarkdown(markdown);
  } catch {
    return {
      ok: false,
      issues: [{ path: "markdown", message: "回答 Markdown 无法解析。" }],
    };
  }

  const issues: ValidationIssue[] = [];
  const definitions = new Map<string, string>();
  const nodes: MarkdownNode[] = [];

  const collect = (node: MarkdownNode): void => {
    nodes.push(node);
    for (const child of node.children ?? []) {
      collect(child);
    }
  };
  collect(tree);

  for (const node of nodes) {
    if (node.type === "definition" && node.identifier !== undefined) {
      if (!definitions.has(node.identifier)) {
        definitions.set(node.identifier, node.url ?? "");
      }
    }
  }

  let linkIndex = 0;
  let definitionIndex = 0;
  let bareUrlIndex = 0;

  const visit = (node: MarkdownNode): void => {
    switch (node.type) {
      case "html":
      case "image":
      case "imageReference":
      case "code":
      case "inlineCode":
        return;
      case "link": {
        const path = `links[${linkIndex}]`;
        linkIndex += 1;
        const raw = rawSource(markdown, node);
        if (raw !== undefined && !raw.startsWith("[") && !raw.startsWith("<")) {
          issues.push({
            path,
            message: "裸 URL 不是 Markdown 链接，请改写为 [文字](URL)。",
          });
        }
        const error = linkTargetError(node.url);
        if (error !== null) {
          issues.push({ path, message: error });
        }
        return;
      }
      case "linkReference": {
        const path = `links[${linkIndex}]`;
        linkIndex += 1;
        const identifier = node.identifier ?? "";
        if (!definitions.has(identifier)) {
          issues.push({ path, message: "引用式链接缺少定义。" });
        }
        return;
      }
      case "definition": {
        const path = `definitions[${definitionIndex}]`;
        definitionIndex += 1;
        const error = linkTargetError(node.url);
        if (error !== null) {
          issues.push({ path, message: error });
        }
        return;
      }
      default:
        // GFM autolinks only a subset of HTTP(S) literals (for example, it leaves
        // underscore hostnames and IPv6 authorities alone). Scan plain text too so
        // every code-external bare URL still requires an explicit Markdown link.
        if (
          node.type === "text"
          && typeof node.value === "string"
          && /https?:\/\//i.test(node.value)
        ) {
          issues.push({
            path: `bareUrls[${bareUrlIndex}]`,
            message: "裸 URL 不是 Markdown 链接，请改写为 [文字](URL)。",
          });
          bareUrlIndex += 1;
        }
        for (const child of node.children ?? []) {
          visit(child);
        }
    }
  };
  visit(tree);

  return { ok: issues.length === 0, issues };
}
