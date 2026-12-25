import type { ReactElement } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * 安全 Markdown 组件与样式。
 *
 * 使用与共享文本投影一致的 `react-markdown`、`remark-gfm` 解析链，不启用原始 HTML。
 * 图片只显示替代文本且不产生图片元素。链接只允许 HTTP(S)，使用新窗口并设置
 * `noopener noreferrer`。其他协议与相对地址渲染为纯文本。代码块保留并由 React 安全转义。
 */

/** `Markdown` 的属性。 */
export interface MarkdownProps {
  /** 待渲染的回答、解释或笔记 Markdown 原文。 */
  markdown: string;
  /** 追加到根容器的类名，用于视图层排版。 */
  className?: string;
}

function safeHttpHref(value: string | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const candidate = value.trim();
  if (!/^https?:\/\//i.test(candidate)) {
    return null;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.hostname.length === 0) {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

/**
 * 统一净化 Markdown 的 URL 属性。
 *
 * 图片目标始终清空。链接只保留可解析的 HTTP(S) 地址。非法协议与相对地址返回空串，随后由
 * 自定义 `a` 组件降级为文本。
 */
function transformMarkdownUrl(url: string, key: string): string {
  if (key === 'src') {
    return '';
  }
  return safeHttpHref(url) ?? '';
}

const markdownComponents: Components = {
  a({ href, children, title }) {
    const safeHref = safeHttpHref(href);
    if (safeHref === null) {
      return <span className="dsh-learning-markdown-link-disabled">{children}</span>;
    }
    return (
      <a
        className="dsh-learning-markdown-link"
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        title={typeof title === 'string' ? title : undefined}
      >
        {children}
      </a>
    );
  },
  img({ alt }) {
    if (typeof alt !== 'string' || alt.length === 0) {
      return null;
    }
    return (
      <span className="dsh-learning-markdown-image-alt" role="img" aria-label={alt}>
        {alt}
      </span>
    );
  },
  pre({ children }) {
    return (
      <pre className="dsh-learning-markdown-pre" tabIndex={0}>
        {children}
      </pre>
    );
  },
  code({ className, children }) {
    const match = /(?:^|\s)language-([A-Za-z0-9_+-]+)/u.exec(className ?? '');
    const language = match?.[1]?.toLowerCase().replace(/[^a-z0-9_-]/gu, '');
    const languageClass =
      language === undefined || language.length === 0
        ? ''
        : ` dsh-learning-markdown-code-${language}`;
    return <code className={`dsh-learning-markdown-code${languageClass}`}>{children}</code>;
  },
  ul({ className, children }) {
    const isTaskList =
      typeof className === 'string' && className.split(/\s+/u).includes('contains-task-list');
    return (
      <ul className={isTaskList ? 'dsh-learning-markdown-task-list' : undefined}>{children}</ul>
    );
  },
  li({ className, children }) {
    const isTaskItem =
      typeof className === 'string' && className.split(/\s+/u).includes('task-list-item');
    return (
      <li className={isTaskItem ? 'dsh-learning-markdown-task-item' : undefined}>{children}</li>
    );
  },
  section({ className, children }) {
    const isFootnotes =
      typeof className === 'string' && className.split(/\s+/u).includes('footnotes');
    return (
      <section
        className={
          isFootnotes ? 'dsh-learning-markdown-footnotes' : 'dsh-learning-markdown-section'
        }
      >
        {children}
      </section>
    );
  },
  h2({ className, id, children }) {
    const isFootnoteLabel =
      typeof className === 'string' && className.split(/\s+/u).includes('sr-only');
    return (
      <h2 id={id} className={isFootnoteLabel ? 'dsh-learning-markdown-footnote-label' : undefined}>
        {children}
      </h2>
    );
  },
  table({ children }) {
    return (
      <div
        className="dsh-learning-markdown-table-wrap"
        role="region"
        aria-label="Markdown 表格（可横向滚动）"
        tabIndex={0}
      >
        <table className="dsh-learning-markdown-table">{children}</table>
      </div>
    );
  },
};

/**
 * 渲染安全的回答 Markdown。
 *
 * @param props.markdown 回答、解释或笔记的 Markdown 原文。
 * @param props.className 追加到 `.dsh-learning-markdown` 根容器的类名。
 * @returns 不含原始 HTML、远程图片与非法协议链接的 React 元素。
 */
export function Markdown({ markdown, className }: MarkdownProps): ReactElement {
  const rootClassName =
    className === undefined || className.trim().length === 0
      ? 'dsh-learning-markdown'
      : `dsh-learning-markdown ${className}`;
  return (
    <div className={rootClassName}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={transformMarkdownUrl}
        components={markdownComponents}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

export default Markdown;

/**
 * Markdown 组件的样式字符串。
 *
 * 全部选择器位于 `.dsh-learning-markdown` 作用域内，颜色读取 DSH 配色变量并带安全回退色。
 * 代码块与宽表在自身容器内横向滚动，不对整段文字做缩放。
 */
export const markdownCss = `
.dsh-learning-markdown,
.dsh-learning-markdown * {
  box-sizing: border-box;
}

.dsh-learning-markdown {
  --dsh-learning-md-fg: var(--dsw-alias-label-primary, #1f2328);
  --dsh-learning-md-fg-muted: var(--dsw-alias-label-secondary, #57606a);
  --dsh-learning-md-border: var(--dsw-alias-border-l4, #c7cdd4);
  --dsh-learning-md-strong-border: var(--dsw-alias-label-tertiary, #6b7280);
  --dsh-learning-md-link: var(--dsw-alias-link, #0b5cad);
  --dsh-learning-md-link-strong: color-mix(in srgb, var(--dsh-learning-md-link) 80%, var(--dsw-alias-label-primary, #1f2328));
  --dsh-learning-md-code-bg: var(--dsw-alias-markdown-code-block, #f6f8fa);
  --dsh-learning-md-inline-code-bg: var(--dsw-alias-markdown-inline-code, #f2f4f6);
  --dsh-learning-md-quote-bg: var(--dsw-alias-bg-layer-2, #f7f8fa);
  --dsh-learning-md-table-head: var(--dsw-alias-bg-layer-2, #f7f8fa);
  --dsh-learning-md-focus: var(--dsw-focus-ring-color, #4176e6);
  --dsh-learning-md-font: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif);
  --dsh-learning-md-code-font: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace);
  min-width: 0;
  max-width: 100%;
  color: var(--dsh-learning-md-fg);
  font-family: var(--dsh-learning-md-font);
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.dsh-learning-markdown > :first-child {
  margin-top: 0;
}

.dsh-learning-markdown > :last-child {
  margin-bottom: 0;
}

.dsh-learning-markdown p {
  margin: 0.65em 0;
}

.dsh-learning-markdown h1,
.dsh-learning-markdown h2,
.dsh-learning-markdown h3,
.dsh-learning-markdown h4,
.dsh-learning-markdown h5,
.dsh-learning-markdown h6 {
  margin: 1.15em 0 0.55em;
  color: var(--dsh-learning-md-fg);
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.dsh-learning-markdown h1 {
  font-size: 1.5em;
}

.dsh-learning-markdown h2 {
  font-size: 1.3em;
}

.dsh-learning-markdown h3 {
  font-size: 1.15em;
}

.dsh-learning-markdown h4 {
  font-size: 1.05em;
}

.dsh-learning-markdown h5 {
  font-size: 1em;
}

.dsh-learning-markdown h6 {
  font-size: 0.95em;
  color: var(--dsh-learning-md-fg-muted);
}

.dsh-learning-markdown ul,
.dsh-learning-markdown ol {
  margin: 0.65em 0;
  padding-left: 1.5em;
}

.dsh-learning-markdown li {
  margin: 0.25em 0;
}

.dsh-learning-markdown li > p {
  margin: 0.3em 0;
}

.dsh-learning-markdown li::marker {
  color: var(--dsh-learning-md-fg-muted);
}

.dsh-learning-markdown .dsh-learning-markdown-task-list {
  margin: 0.65em 0;
  padding-left: 1.5em;
}

.dsh-learning-markdown .dsh-learning-markdown-task-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0.3em 0;
  list-style: none;
}

.dsh-learning-markdown .dsh-learning-markdown-task-item > input[type='checkbox'] {
  flex: 0 0 auto;
  margin: 0.38em 0 0;
  accent-color: var(--dsw-alias-state-business-primary, #2563eb);
}

.dsh-learning-markdown blockquote {
  margin: 0.8em 0;
  padding: 0.45em 0.95em;
  border-left: 3px solid var(--dsh-learning-md-strong-border);
  border-radius: 0 6px 6px 0;
  background: var(--dsh-learning-md-quote-bg);
  color: var(--dsh-learning-md-fg-muted);
}

.dsh-learning-markdown blockquote p {
  margin: 0.35em 0;
}

.dsh-learning-markdown a {
  color: var(--dsh-learning-md-link);
  color: var(--dsh-learning-md-link-strong);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 2px;
  overflow-wrap: anywhere;
}

.dsh-learning-markdown a:hover {
  text-decoration-thickness: 2px;
}

.dsh-learning-markdown a:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsh-learning-md-focus);
  outline-offset: 2px;
  border-radius: 2px;
}

.dsh-learning-markdown .dsh-learning-markdown-link-disabled {
  color: inherit;
}

.dsh-learning-markdown .dsh-learning-markdown-image-alt {
  color: var(--dsh-learning-md-fg-muted);
  font-style: italic;
  overflow-wrap: anywhere;
}

.dsh-learning-markdown .dsh-learning-markdown-code {
  padding: 0.12em 0.38em;
  border: 1px solid var(--dsh-learning-md-border);
  border-radius: 4px;
  background: var(--dsh-learning-md-inline-code-bg);
  color: var(--dsh-learning-md-fg);
  font-family: var(--dsh-learning-md-code-font);
  font-size: 0.92em;
  overflow-wrap: anywhere;
}

.dsh-learning-markdown .dsh-learning-markdown-pre {
  max-width: 100%;
  margin: 0.85em 0;
  padding: 12px 14px;
  overflow-x: auto;
  border: 1px solid var(--dsh-learning-md-border);
  border-radius: 8px;
  background: var(--dsh-learning-md-code-bg);
  line-height: 1.65;
  overscroll-behavior-x: contain;
}

.dsh-learning-markdown .dsh-learning-markdown-pre:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsh-learning-md-focus);
  outline-offset: 2px;
}

.dsh-learning-markdown .dsh-learning-markdown-pre .dsh-learning-markdown-code {
  display: block;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsh-learning-md-fg);
  font-family: var(--dsh-learning-md-code-font);
  font-size: var(--dsh-code-font-size, 12px);
  white-space: pre;
  overflow-wrap: normal;
  word-break: normal;
  tab-size: 2;
}

.dsh-learning-markdown .dsh-learning-markdown-table-wrap {
  max-width: 100%;
  margin: 0.85em 0;
  overflow-x: auto;
  border: 1px solid var(--dsh-learning-md-border);
  border-radius: 8px;
  overscroll-behavior-x: contain;
}

.dsh-learning-markdown .dsh-learning-markdown-table-wrap:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsh-learning-md-focus);
  outline-offset: 2px;
}

.dsh-learning-markdown .dsh-learning-markdown-table {
  width: max-content;
  min-width: 100%;
  border-collapse: collapse;
  font-size: 0.95em;
}

.dsh-learning-markdown .dsh-learning-markdown-table th,
.dsh-learning-markdown .dsh-learning-markdown-table td {
  padding: 7px 10px;
  border: 1px solid var(--dsh-learning-md-border);
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}

.dsh-learning-markdown .dsh-learning-markdown-table th {
  background: var(--dsh-learning-md-table-head);
  font-weight: 600;
}

.dsh-learning-markdown hr {
  margin: 1.2em 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-md-border);
}

.dsh-learning-markdown strong {
  font-weight: 600;
}

.dsh-learning-markdown del {
  color: var(--dsh-learning-md-fg-muted);
}

.dsh-learning-markdown sup {
  font-size: 0.75em;
  line-height: 0;
}

.dsh-learning-markdown .dsh-learning-markdown-footnotes {
  margin-top: 1.5em;
  padding-top: 0.85em;
  border-top: 1px solid var(--dsh-learning-md-border);
  color: var(--dsh-learning-md-fg-muted);
  font-size: 0.9em;
}

.dsh-learning-markdown .dsh-learning-markdown-footnote-label {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
`;
