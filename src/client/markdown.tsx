import type { ReactElement } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * 安全 Markdown 组件。
 *
 * 使用与共享文本投影一致的 `react-markdown`、`remark-gfm` 解析链，不启用原始 HTML。
 * 图片只显示替代文本且不产生图片元素。链接只允许 HTTP(S)，使用新窗口并设置
 * `noopener noreferrer`。其他协议与相对地址渲染为纯文本。代码块保留并由 React 安全转义。
 */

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
 * @returns 不含原始 HTML、远程图片与非法协议链接的 React 元素。
 */
export function Markdown({ markdown }: { markdown: string }): ReactElement {
  return (
    <div className="dsh-learning-markdown">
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
