/**
 * 学习视图的视觉精简层。
 *
 * 在基础样式之后加载，只调整间距、字号、边框强度及导航、总览、节点区的布局。
 * 颜色继续读取 DSH 主题变量，条件渲染、可访问名称与 testid 保持基础视图的约定。
 */
export const refinedCss = `
.dsh-learning-page {
  --dsh-learning-tint: color-mix(in srgb, var(--dsh-learning-accent) 9%, transparent);
  --dsh-learning-tint-strong: color-mix(in srgb, var(--dsh-learning-accent) 15%, transparent);
  --dsh-learning-surface-subtle: var(--dsw-alias-card-fill, #f7f8fa);
  --dsh-learning-border: var(--dsh-learning-border-soft);
  --dsh-learning-radius: 8px;
  --dsh-learning-radius-sm: 6px;
  gap: 22px;
  padding: 28px 36px 48px;
  line-height: 1.65;
}

.dsh-learning-visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* 页头 */
.dsh-learning-header {
  align-items: flex-start;
  gap: 8px 20px;
}

.dsh-learning-page-title {
  font-size: 1.35rem;
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: 0.005em;
}

.dsh-learning-header-sub {
  margin-top: 4px;
  font-size: 0.8125rem;
  line-height: 1.55;
}

.dsh-learning-header-status {
  font-size: 0.78rem;
}

.dsh-learning-header-actions .dsh-learning-button {
  min-height: 28px;
  padding: 3px 8px;
  border-color: transparent;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
}

.dsh-learning-header-actions .dsh-learning-button:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
  color: var(--dsh-learning-fg);
}

/* 共用文字层级 */
.dsh-learning-view {
  gap: 18px;
}

.dsh-learning-view-head {
  gap: 6px;
}

.dsh-learning-view-title {
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: 0.005em;
}

.dsh-learning-view-lead {
  margin: 0;
  max-width: 42rem;
  font-size: 0.875rem;
  line-height: 1.65;
}

.dsh-learning-section-title {
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0.01em;
}

.dsh-learning-subsection-title {
  margin: 12px 0 4px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0.03em;
}

.dsh-learning-field-label {
  margin-bottom: 5px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: 0.03em;
}

.dsh-learning-hint {
  margin-top: 5px;
  font-size: 0.78rem;
  line-height: 1.65;
}

.dsh-learning-meta {
  margin-top: 5px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.6;
}

.dsh-learning-error-text {
  font-size: 0.8125rem;
}

/* 按钮与输入 */
.dsh-learning-button {
  min-height: 30px;
  padding: 4px 11px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 6px;
  background: transparent;
  color: var(--dsh-learning-fg);
  font-size: 0.8125rem;
  line-height: 1.5;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}

.dsh-learning-button:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
}

.dsh-learning-button:active:not(:disabled) {
  transform: none;
}

.dsh-learning-button:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.dsh-learning-button-small {
  min-height: 26px;
  padding: 2px 8px;
  font-size: 0.75rem;
}

.dsh-learning-button-quiet {
  border-color: transparent;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-button-quiet:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
  color: var(--dsh-learning-fg);
}

.dsh-learning-button-primary {
  border-color: var(--dsw-alias-button-primary-fill, var(--dsh-learning-fg));
  background: var(--dsw-alias-button-primary-fill, var(--dsh-learning-fg));
  color: var(--dsw-alias-label-primary-foreground, #fff);
  font-weight: 600;
}

.dsh-learning-button-primary:hover:not(:disabled) {
  border-color: var(--dsw-alias-button-primary-hover, var(--dsh-learning-fg));
  background: var(--dsw-alias-button-primary-hover, var(--dsh-learning-fg));
}

.dsh-learning-button-danger {
  border-color: color-mix(in srgb, var(--dsh-learning-danger) 45%, transparent);
  background: transparent;
  color: var(--dsh-learning-danger);
  font-weight: 600;
}

.dsh-learning-button-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsh-learning-danger) 8%, transparent);
}

.dsh-learning-button[aria-pressed='true'] {
  border-color: transparent;
  background: var(--dsh-learning-tint-strong);
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-button[aria-current='page'] {
  border-color: transparent;
  background: var(--dsh-learning-tint);
  font-weight: 600;
}

.dsh-learning-blind-answer {
  min-height: 46px;
  font-size: 0.95rem;
  font-weight: 600;
}

.dsh-learning-input,
.dsh-learning-textarea,
.dsh-learning-select {
  padding: 6px 9px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 6px;
  background: var(--dsh-learning-surface);
  font-size: 0.875rem;
  line-height: 1.55;
}

.dsh-learning-textarea {
  min-height: 56px;
}

.dsh-learning-select {
  padding-right: 22px;
}

.dsh-learning-select-small {
  width: auto;
  max-width: 100%;
  padding: 3px 20px 3px 6px;
  font-size: 0.78rem;
}

.dsh-learning-input:focus-visible,
.dsh-learning-textarea:focus-visible,
.dsh-learning-select:focus-visible {
  border-color: var(--dsh-learning-accent);
}

.dsh-learning-empty-card {
  gap: 4px;
  padding: 12px 0 12px 14px;
  border: 0;
  border-left: 2px solid var(--dsh-learning-border);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-empty-card p {
  font-size: 0.875rem;
}

.dsh-learning-count-badge {
  padding: 0;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8em;
  font-weight: 500;
}

.dsh-learning-badge {
  padding: 1px 7px;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.6;
}

.dsh-learning-banner {
  padding: 10px 14px;
  border-left-width: 2px;
  border-radius: 6px;
  font-size: 0.85rem;
  line-height: 1.65;
}

/* 两列布局与导航 */
.dsh-learning-layout {
  grid-template-columns: 264px minmax(0, 1fr);
  gap: 36px;
}

.dsh-learning-main {
  max-width: 920px;
}

.dsh-learning-main-focus {
  max-width: 900px;
}

.dsh-learning-nav {
  gap: 18px;
  padding: 0 24px 0 0;
  border: 0;
  border-right: 1px solid var(--dsh-learning-border-soft);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-nav-top {
  margin-bottom: 2px;
}

.dsh-learning-nav-home {
  width: calc(100% + 8px);
  margin-left: -8px;
  padding: 5px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.5;
}

.dsh-learning-nav-home:hover {
  background: var(--dsh-learning-hover);
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-home[aria-current='page'] {
  background: var(--dsh-learning-tint);
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-nav-section {
  gap: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-nav-section-first {
  padding-top: 0;
  border-top: 0;
}

.dsh-learning-nav-heading {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0.07em;
}

.dsh-learning-root-form {
  gap: 4px;
}

.dsh-learning-root-form .dsh-learning-textarea {
  min-height: 54px;
}

.dsh-learning-root-form-actions {
  margin-top: 8px;
  gap: 8px;
}

.dsh-learning-nav-counts {
  display: flex;
  align-items: center;
  gap: 16px;
}

.dsh-learning-nav-count {
  flex-direction: row;
  align-items: baseline;
  gap: 5px;
  padding: 2px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8125rem;
  line-height: 1.5;
}

.dsh-learning-nav-count + .dsh-learning-nav-count {
  padding-left: 16px;
  border-left: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-nav-count strong {
  color: var(--dsh-learning-fg);
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-nav-count:hover {
  background: transparent;
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-count[aria-current='page'] {
  border-color: transparent;
  background: transparent;
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-count[aria-current='page'] strong {
  color: var(--dsh-learning-accent);
}

.dsh-learning-filter {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
  margin-bottom: 2px;
}

.dsh-learning-filter .dsh-learning-select {
  width: auto;
  max-width: 60%;
  padding: 2px 18px 2px 5px;
  border-color: transparent;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.6;
}

.dsh-learning-filter .dsh-learning-select:hover {
  background: var(--dsh-learning-hover);
  color: var(--dsh-learning-fg);
}

.dsh-learning-tree-count-hint {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.6;
  white-space: nowrap;
}

.dsh-learning-nav-tree-list {
  gap: 2px;
}

.dsh-learning-nav-tree-item {
  gap: 2px;
  padding: 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
}

.dsh-learning-nav-tree-item-current {
  background: var(--dsh-learning-tint);
  box-shadow: inset 2px 0 0 var(--dsh-learning-accent);
}

.dsh-learning-nav-tree-open {
  padding: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.85rem;
  font-weight: 500;
  line-height: 1.55;
}

.dsh-learning-nav-tree-open:hover {
  color: var(--dsh-learning-accent);
  text-decoration: none;
}

.dsh-learning-nav-tree-item-current .dsh-learning-nav-tree-open {
  font-weight: 600;
}

.dsh-learning-nav-tree-counts {
  gap: 0 10px;
  margin-top: 1px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.55;
}

.dsh-learning-nav-tree-counts strong {
  color: var(--dsh-learning-fg);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-nav-tree-topic {
  gap: 0;
  margin-top: 2px;
}

.dsh-learning-nav-tree-topic .dsh-learning-select {
  width: auto;
  max-width: 100%;
  padding: 0 14px 0 0;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.6;
}

.dsh-learning-nav-tree-topic .dsh-learning-select:hover {
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-details {
  padding-top: 14px;
  border-top: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-nav-details > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  list-style: none;
  cursor: pointer;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.07em;
}

.dsh-learning-nav-details > summary::-webkit-details-marker {
  display: none;
}

.dsh-learning-nav-details > summary::after {
  content: '';
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  margin: 0 2px 2px 0;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
  transition: transform 120ms ease;
}

.dsh-learning-nav-details[open] > summary {
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-details[open] > summary::after {
  transform: translateY(2px) rotate(-135deg);
}

.dsh-learning-nav-details-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding-top: 12px;
}

.dsh-learning-nav-actions {
  gap: 6px;
}

.dsh-learning-data-actions {
  align-items: flex-start;
  gap: 8px;
  margin-top: 0;
  padding-top: 0;
  border-top: 0;
}

.dsh-learning-data-actions .dsh-learning-field-label {
  margin-top: 3px;
}

.dsh-learning-data-actions .dsh-learning-file-input {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
}

.dsh-learning-topic-manager {
  gap: 10px;
}

.dsh-learning-topic-list {
  gap: 0;
}

.dsh-learning-topic-item {
  padding: 7px 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-border-soft);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-topic-item:first-child {
  border-top: 0;
}

.dsh-learning-topic-name {
  font-size: 0.85rem;
  font-weight: 500;
}

/* 总览 */
.dsh-learning-overview {
  gap: 20px;
}

.dsh-learning-overview-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 18px 0;
  border-top: 1px solid var(--dsh-learning-border-soft);
  border-bottom: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 0 20px;
  border-left: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-metric:first-child {
  padding-left: 0;
  border-left: 0;
}

.dsh-learning-metric-label {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.5;
}

.dsh-learning-metric-value {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.65rem;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-overview-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.7;
}

.dsh-learning-overview-meta strong {
  color: var(--dsh-learning-fg);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

/* 节点工作区 */
.dsh-learning-node-view {
  display: block;
}

.dsh-learning-node-main {
  gap: 0;
}

.dsh-learning-node-head {
  gap: 10px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.dsh-learning-node-path {
  margin: 0;
}

.dsh-learning-path-list {
  gap: 2px 5px;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.75rem;
  line-height: 1.65;
}

.dsh-learning-path-item {
  gap: 3px;
  padding: 0;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-path-item-current {
  background: transparent;
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-path-sep {
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.85em;
}

.dsh-learning-node-question {
  font-size: 1.35rem;
  font-weight: 600;
  line-height: 1.45;
  letter-spacing: 0;
}

.dsh-learning-node-badges {
  gap: 4px 6px;
  margin-top: 8px;
}

.dsh-learning-node-badges .dsh-learning-badge {
  padding: 1px 7px;
  border: 0;
  border-radius: 4px;
  background: var(--dsh-learning-surface-subtle);
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.7;
}

.dsh-learning-node-badges .dsh-learning-badge-muted {
  padding-left: 0;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-node-badges .dsh-learning-badge-accent {
  background: var(--dsh-learning-tint);
  color: var(--dsh-learning-fg);
}

.dsh-learning-node-actions {
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding-top: 2px;
  border-top: 0;
}

.dsh-learning-understanding {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.dsh-learning-understanding-label {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: 0.03em;
}

.dsh-learning-understanding-options {
  gap: 2px;
}

.dsh-learning-understanding-option {
  min-height: 28px;
  padding: 3px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  font-weight: 500;
  line-height: 1.5;
}

.dsh-learning-understanding-option:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
  color: var(--dsh-learning-fg);
}

.dsh-learning-understanding-option[aria-pressed='true'] {
  border-color: transparent;
  background: var(--dsh-learning-tint-strong);
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-node-source {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.dsh-learning-anchor-quote {
  margin: 0;
  padding: 2px 0 2px 12px;
  border: 0;
  border-left: 2px solid var(--dsh-learning-border);
  border-radius: 0;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8125rem;
  line-height: 1.65;
}

.dsh-learning-anchor-block .dsh-learning-meta {
  margin-top: 4px;
}

.dsh-learning-source-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 12px;
}

.dsh-learning-source-parent {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.6;
}

.dsh-learning-source-parent span {
  color: var(--dsh-learning-fg);
  font-weight: 500;
}

.dsh-learning-node-source .dsh-learning-button-quiet {
  padding-right: 0;
  padding-left: 0;
}

/* 完整追问树折叠面板 */
.dsh-learning-full-tree {
  padding: 10px 0 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-border-soft);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-full-tree > summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
  list-style: none;
  cursor: pointer;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-full-tree > summary::-webkit-details-marker {
  display: none;
}

.dsh-learning-full-tree > summary::after {
  content: '';
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  margin: 0 2px 2px 0;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
  transition: transform 120ms ease;
}

.dsh-learning-full-tree[open] > summary {
  margin-bottom: 6px;
}

.dsh-learning-full-tree[open] > summary::after {
  transform: translateY(2px) rotate(-135deg);
}

.dsh-learning-full-tree-title {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8125rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.02em;
}

.dsh-learning-full-tree-count {
  margin-left: auto;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-tree-root,
.dsh-learning-tree-children {
  margin-top: 4px;
  padding-left: 12px;
}

.dsh-learning-tree-root {
  padding-left: 0;
}

.dsh-learning-tree-children {
  margin-left: 5px;
  padding-left: 10px;
  border-left: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-tree-node {
  margin: 2px 0;
}

.dsh-learning-tree-row {
  align-items: center;
  gap: 3px 5px;
  padding: 3px 5px;
  border: 0;
  border-radius: 5px;
}

.dsh-learning-tree-row-on-path {
  background: transparent;
}

.dsh-learning-tree-row-current {
  background: var(--dsh-learning-tint);
}

.dsh-learning-tree-toggle {
  flex: 0 0 auto;
  min-width: 56px;
  padding: 1px 4px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.75rem;
  line-height: 1.5;
  text-align: left;
  white-space: nowrap;
}

.dsh-learning-tree-toggle:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
  color: var(--dsh-learning-fg);
}

.dsh-learning-tree-toggle:disabled {
  opacity: 1;
  color: var(--dsh-learning-fg-muted);
  cursor: default;
}

.dsh-learning-tree-toggle-spacer {
  display: inline-block;
  flex: 0 0 auto;
  min-width: 56px;
}

.dsh-learning-tree-open {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.85rem;
  font-weight: 500;
  line-height: 1.6;
}

.dsh-learning-tree-row-on-path .dsh-learning-tree-open {
  color: var(--dsh-learning-fg);
}

.dsh-learning-tree-open:hover {
  color: var(--dsh-learning-accent);
  text-decoration: none;
}

.dsh-learning-tree-row-current .dsh-learning-tree-open {
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

/* 回答区 */
.dsh-learning-answer-section {
  gap: 12px;
  padding: 18px 0 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-border-soft);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-answer-head {
  align-items: baseline;
  gap: 4px 10px;
}

.dsh-learning-answer-head .dsh-learning-section-title {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.06em;
}

.dsh-learning-answer-head .dsh-learning-meta {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
}

.dsh-learning-answer-head .dsh-learning-button {
  margin-left: auto;
}

.dsh-learning-answer-tools {
  gap: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-toolbar-row {
  gap: 2px;
}

.dsh-learning-toolbar-row .dsh-learning-button {
  min-height: 28px;
  padding: 3px 9px;
  border-color: transparent;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
}

.dsh-learning-toolbar-row .dsh-learning-button:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
  color: var(--dsh-learning-fg);
}

.dsh-learning-toolbar-row .dsh-learning-button:first-child {
  color: var(--dsh-learning-accent);
  font-weight: 600;
}

.dsh-learning-concepts {
  gap: 6px;
}

.dsh-learning-concept-list {
  gap: 5px;
}

.dsh-learning-concept {
  padding: 2px 8px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 5px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  line-height: 1.6;
}

.dsh-learning-concept:hover:not(:disabled) {
  border-color: var(--dsh-learning-accent);
  color: var(--dsh-learning-fg);
}

.dsh-learning-history {
  padding-top: 10px;
  border-top: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-history-summary {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  font-weight: 500;
  line-height: 1.7;
}

.dsh-learning-history-item {
  gap: 4px;
  padding: 6px 0 6px 12px;
  border: 0;
  border-left: 2px solid var(--dsh-learning-border-soft);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-history-meta {
  font-size: 0.75rem;
}

/* 轻分隔区块 */
.dsh-learning-card {
  padding: 14px 0 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-border-soft);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-blind-candidate {
  padding: 8px 10px;
  border-radius: 6px;
}

.dsh-learning-blind-candidate-selected {
  background: var(--dsh-learning-tint);
}

.dsh-learning-review-blind {
  padding: 16px 0 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-border-soft);
  border-radius: 0;
  background: transparent;
}

/* 窄屏 */
@media (max-width: 1180px) {
  .dsh-learning-page {
    padding: 24px 26px 40px;
  }
  .dsh-learning-layout {
    grid-template-columns: 232px minmax(0, 1fr);
    gap: 28px;
  }
}

@media (max-width: 760px) {
  .dsh-learning-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 22px;
  }
  .dsh-learning-nav {
    padding: 0 0 20px;
    border-right: 0;
    border-bottom: 1px solid var(--dsh-learning-border-soft);
  }
  .dsh-learning-main {
    max-width: none;
  }
}

@media (max-width: 640px) {
  .dsh-learning-page {
    padding: 16px 14px 32px;
    gap: 16px;
  }
  .dsh-learning-header {
    gap: 6px 12px;
  }
  .dsh-learning-page-title {
    font-size: 1.25rem;
  }
  .dsh-learning-view-title {
    font-size: 1.15rem;
  }
  .dsh-learning-node-question {
    font-size: 1.2rem;
  }
  .dsh-learning-overview-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 14px;
  }
  .dsh-learning-metric {
    padding: 0 14px;
  }
  .dsh-learning-metric:nth-child(odd) {
    padding-left: 0;
    border-left: 0;
  }
  .dsh-learning-metric-value {
    font-size: 1.45rem;
  }
  .dsh-learning-answer-section {
    padding-top: 14px;
  }
  .dsh-learning-source-meta {
    flex-direction: column;
    align-items: flex-start;
  }
  .dsh-learning-blind-answer {
    min-height: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-learning-button,
  .dsh-learning-nav-details > summary::after,
  .dsh-learning-full-tree > summary::after {
    transition: none;
  }
}
`;
