/**
 * 图示组件的样式字符串。
 *
 * 全部选择器都位于 `.dsh-learning-*` 作用域内，不定义全局元素选择器，不修改或注入
 * `body`。颜色优先读取 DSH 配色变量，并带有在浅色表面上可读的回退色。图形边线、边框与
 * 文字使用高对比度 token，不把颜色作为唯一语义。
 */
export const diagramCss = `
.dsh-learning-diagram,
.dsh-learning-diagram * {
  box-sizing: border-box;
}

.dsh-learning-diagram {
  --dsh-learning-fg: var(--dsw-alias-label-primary, #1f2328);
  --dsh-learning-fg-muted: var(--dsw-alias-label-secondary, #57606a);
  --dsh-learning-line: var(--dsw-alias-label-secondary, #57606a);
  --dsh-learning-border: var(--dsw-alias-label-tertiary, #6b7280);
  --dsh-learning-border-soft: var(--dsw-alias-border-l4, #c7cdd4);
  --dsh-learning-surface: var(--dsw-alias-bg-layer-1, #ffffff);
  --dsh-learning-surface-raised: var(--dsw-alias-bg-layer-3, #ffffff);
  --dsh-learning-accent: var(--dsw-alias-state-business-primary, #2563eb);
  --dsh-learning-accent-soft: var(--dsw-alias-state-business-tertiary, #e8f0fe);
  --dsh-learning-focus: var(--dsw-focus-ring-color, #4176e6);
  --dsh-learning-radius: var(--dsw-radius-md, 10px);
  --dsh-learning-font: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif);
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  max-width: 100%;
  margin: 12px 0;
  color: var(--dsh-learning-fg);
  font-family: var(--dsh-learning-font);
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.dsh-learning-diagram-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px 16px;
}

.dsh-learning-diagram-heading {
  flex: 1 1 16rem;
  min-width: 0;
}

.dsh-learning-diagram-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.05em;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.dsh-learning-diagram-description {
  margin: 4px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.95em;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.dsh-learning-diagram-toggle {
  flex: 0 0 auto;
  padding: 5px 12px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 999px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.88em;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
}

.dsh-learning-diagram-toggle:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
}

.dsh-learning-diagram-toggle:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsh-learning-focus);
  outline-offset: 2px;
}

.dsh-learning-diagram-owner {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
  min-width: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.9em;
  line-height: 1.6;
}

.dsh-learning-diagram-owner-label {
  flex: 0 0 auto;
  font-weight: 600;
}

.dsh-learning-diagram-owner-question {
  min-width: 0;
  color: var(--dsh-learning-fg);
  overflow-wrap: anywhere;
}

.dsh-learning-diagram-owner-button {
  flex: 0 0 auto;
  padding: 0;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}

.dsh-learning-diagram-owner-button:hover {
  text-decoration-thickness: 2px;
}

.dsh-learning-diagram-owner-button:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsh-learning-focus);
  outline-offset: 2px;
}

.dsh-learning-diagram-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.dsh-learning-diagram-scroll {
  max-width: 100%;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface);
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
}

.dsh-learning-diagram-scroll:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsh-learning-focus);
  outline-offset: 2px;
}

.dsh-learning-diagram-svg {
  display: block;
  max-width: none;
  margin: 0 auto;
  background: var(--dsh-learning-surface);
}

.dsh-learning-diagram-table {
  width: max-content;
  min-width: 100%;
  margin: 0 auto;
  border-collapse: collapse;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-size: 0.95em;
  line-height: 1.55;
}

.dsh-learning-diagram-table-caption {
  caption-side: top;
  padding: 10px 12px;
  border-bottom: 1px solid var(--dsh-learning-border);
  background: var(--dsh-learning-surface-raised);
  color: var(--dsh-learning-fg-muted);
  font-size: 0.9em;
  font-weight: 600;
  text-align: left;
}

.dsh-learning-diagram-table th,
.dsh-learning-diagram-table td {
  padding: 8px 12px;
  border: 1px solid var(--dsh-learning-border);
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}

.dsh-learning-diagram-table .dsh-learning-diagram-table-corner,
.dsh-learning-diagram-table .dsh-learning-diagram-table-col,
.dsh-learning-diagram-table .dsh-learning-diagram-table-row {
  background: var(--dsh-learning-surface-raised);
  font-weight: 600;
}

.dsh-learning-diagram-table .dsh-learning-diagram-table-corner {
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-diagram-table-cell {
  display: block;
  min-width: 6rem;
  max-width: 18rem;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.dsh-learning-diagram-table-row .dsh-learning-diagram-table-cell {
  max-width: 13rem;
}

.dsh-learning-diagram-node-rect {
  fill: var(--dsh-learning-surface-raised);
  stroke: var(--dsh-learning-border);
  stroke-width: 1.5;
}

.dsh-learning-diagram-node-inner {
  fill: none;
  stroke: var(--dsh-learning-border);
  stroke-width: 1.2;
}

.dsh-learning-diagram-node-label {
  fill: var(--dsh-learning-fg);
  font-weight: 500;
}

.dsh-learning-diagram-node-badge {
  fill: var(--dsh-learning-accent-soft);
  stroke: var(--dsh-learning-accent);
  stroke-width: 1;
}

.dsh-learning-diagram-node-badge-text {
  fill: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-diagram-edge-line {
  fill: none;
  stroke: var(--dsh-learning-line);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.dsh-learning-diagram-arrow {
  fill: var(--dsh-learning-line);
  stroke: none;
}

.dsh-learning-diagram-edge-label-bg {
  fill: var(--dsh-learning-surface);
  stroke: none;
}

.dsh-learning-diagram-edge-label {
  fill: var(--dsh-learning-fg);
}

.dsh-learning-diagram-initial-dot {
  fill: var(--dsh-learning-line);
  stroke: none;
}

.dsh-learning-diagram-participant-rect {
  fill: var(--dsh-learning-surface-raised);
  stroke: var(--dsh-learning-border);
  stroke-width: 1.5;
}

.dsh-learning-diagram-participant-label {
  fill: var(--dsh-learning-fg);
  font-weight: 500;
}

.dsh-learning-diagram-lifeline {
  fill: none;
  stroke: var(--dsh-learning-line);
  stroke-width: 1.2;
  stroke-dasharray: 4 4;
}

.dsh-learning-diagram-message-line {
  fill: none;
  stroke: var(--dsh-learning-line);
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.dsh-learning-diagram-message-label-bg {
  fill: var(--dsh-learning-surface);
  stroke: none;
}

.dsh-learning-diagram-message-label {
  fill: var(--dsh-learning-fg);
}

.dsh-learning-diagram-focus {
  min-width: 0;
}

.dsh-learning-diagram-section-title {
  margin: 0 0 4px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.9em;
  font-weight: 600;
  line-height: 1.5;
}

.dsh-learning-diagram-context {
  margin: 2px 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.9em;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-learning-diagram-quote {
  margin: 4px 0 0;
  padding: 6px 10px;
  border-left: 3px solid var(--dsh-learning-border);
  border-radius: 0 6px 6px 0;
  background: var(--dsw-alias-bg-layer-2, #f7f8fa);
  color: var(--dsh-learning-fg);
  font-size: 0.92em;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-learning-diagram-sources {
  min-width: 0;
}

.dsh-learning-diagram-source-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-diagram-source {
  margin: 0;
}

.dsh-learning-diagram-alt {
  min-width: 0;
  padding-top: 8px;
  border-top: 1px dashed var(--dsh-learning-border-soft);
}

.dsh-learning-diagram-alt-summary {
  border-radius: 2px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.9em;
  font-weight: 600;
  cursor: pointer;
}

.dsh-learning-diagram-alt-summary:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsh-learning-focus);
  outline-offset: 2px;
}

.dsh-learning-diagram-alt-text {
  margin: 6px 0 0;
  color: var(--dsh-learning-fg);
  font-size: 0.92em;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-learning-diagram-body > .dsh-learning-diagram-fallback,
.dsh-learning-diagram-fallback > .dsh-learning-diagram-body {
  padding: 10px 12px;
  border: 1px dashed var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsw-alias-bg-layer-2, #f7f8fa);
}

.dsh-learning-diagram-fallback-note {
  margin: 0 0 6px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.9em;
  line-height: 1.6;
}

.dsh-learning-diagram-fallback .dsh-learning-diagram-alt-text {
  margin-top: 0;
}

@media (max-width: 480px) {
  .dsh-learning-diagram {
    margin: 10px 0;
  }

  .dsh-learning-diagram-header {
    gap: 6px 10px;
  }
}
`;
