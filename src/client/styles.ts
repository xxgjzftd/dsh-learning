/**
 * 学习视图页面样式。
 *
 * 全部选择器位于 `.dsh-learning-*` 作用域内，不定义全局元素选择器，不修改 `body`，
 * 也不向 `document.body` 注入节点。颜色读取 DSH 主题变量并带浅色回退值，状态色使用
 * DSH 的 error、success、warn 与 business token。文字、边框、背景与焦点环都随主题变化。
 * 窄屏只改为单列布局与换行，不整体缩小文字。
 */
export const learningCss = `
.dsh-learning-page,
.dsh-learning-page * {
  box-sizing: border-box;
}

.dsh-learning-page {
  --dsh-learning-fg: var(--dsw-alias-label-primary, #1f2328);
  --dsh-learning-fg-muted: var(--dsw-alias-label-secondary, #57606a);
  --dsh-learning-fg-subtle: var(--dsw-alias-label-tertiary, #6b7280);
  --dsh-learning-border: var(--dsw-alias-border-l4, #c7cdd4);
  --dsh-learning-border-soft: var(--dsw-alias-border-l2, #e3e6ea);
  --dsh-learning-surface: var(--dsw-alias-bg-layer-1, #ffffff);
  --dsh-learning-surface-raised: var(--dsw-alias-bg-layer-3, #ffffff);
  --dsh-learning-surface-soft: var(--dsw-alias-bg-layer-2, #f7f8fa);
  --dsh-learning-accent: var(--dsw-alias-state-business-primary, #2563eb);
  --dsh-learning-accent-soft: var(--dsw-alias-state-business-tertiary, #e8f0fe);
  --dsh-learning-danger: var(--dsw-alias-state-error-primary, #b42318);
  --dsh-learning-success: var(--dsw-alias-state-success-primary, #1a7f37);
  --dsh-learning-success-soft: var(--dsw-alias-state-success-tertiary, #e6f4ea);
  --dsh-learning-warn: var(--dsw-alias-state-warn-primary, #8a5a00);
  --dsh-learning-warn-soft: var(--dsw-alias-state-warn-tertiary, #fff4d6);
  --dsh-learning-hover: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
  --dsh-learning-focus: var(--dsw-focus-ring-color, #4176e6);
  --dsh-learning-radius: var(--dsw-radius-md, 10px);
  --dsh-learning-radius-sm: var(--dsw-radius-sm, 6px);
  --dsh-learning-font: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif);
  --dsh-learning-code-font: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace);
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  max-width: 100%;
  min-height: 100%;
  padding: 18px 20px 30px;
  color: var(--dsh-learning-fg);
  font-family: var(--dsh-learning-font);
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 1.6;
  overflow-wrap: anywhere;
  background: transparent;
}

.dsh-learning-page :focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsh-learning-focus);
  outline-offset: 2px;
}

/* ------------------------------------------------------------------------- */
/* Header                                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px 16px;
  min-width: 0;
}

.dsh-learning-header-main {
  min-width: 0;
}

.dsh-learning-page-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.35rem;
  font-weight: 650;
  line-height: 1.35;
  letter-spacing: 0.01em;
}

.dsh-learning-header-sub {
  margin: 3px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.9em;
  line-height: 1.5;
}

.dsh-learning-header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.dsh-learning-header-status {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.86em;
}

.dsh-learning-banner-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.dsh-learning-banner-stack:empty {
  display: none;
}

/* ------------------------------------------------------------------------- */
/* Banners                                                                   */
/* ------------------------------------------------------------------------- */

.dsh-learning-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px 12px;
  padding: 10px 12px;
  border: 1px solid var(--dsh-learning-border);
  border-left-width: 4px;
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  color: var(--dsh-learning-fg);
  font-size: 0.92em;
  line-height: 1.55;
  min-width: 0;
}

.dsh-learning-banner-progress {
  border-left-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-banner-info {
  border-left-color: var(--dsh-learning-accent);
}

.dsh-learning-banner-success {
  border-left-color: var(--dsh-learning-success);
  background: var(--dsh-learning-success-soft);
}

.dsh-learning-banner-error {
  border-left-color: var(--dsh-learning-danger);
  background: color-mix(in srgb, var(--dsh-learning-danger) 9%, var(--dsh-learning-surface-raised));
}

.dsh-learning-banner-badge {
  flex: 0 0 auto;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-size: 0.82em;
  font-weight: 600;
  line-height: 1.6;
  white-space: nowrap;
}

.dsh-learning-banner-body {
  flex: 1 1 15rem;
  min-width: 0;
}

.dsh-learning-banner-title {
  margin: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.dsh-learning-banner-actions {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

/* ------------------------------------------------------------------------- */
/* Buttons, fields and shared text                                           */
/* ------------------------------------------------------------------------- */

.dsh-learning-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding: 5px 12px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 8px;
  background: var(--dsh-learning-surface-raised);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.92em;
  line-height: 1.4;
  text-align: center;
  cursor: pointer;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.dsh-learning-button:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
}

.dsh-learning-button:active:not(:disabled) {
  transform: translateY(0.5px);
}

.dsh-learning-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.dsh-learning-button-primary {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-button-primary:hover:not(:disabled) {
  border-color: var(--dsh-learning-accent);
  background: color-mix(in srgb, var(--dsh-learning-accent) 18%, var(--dsh-learning-surface-raised));
}

.dsh-learning-button-danger {
  border-color: var(--dsh-learning-danger);
  background: color-mix(in srgb, var(--dsh-learning-danger) 10%, var(--dsh-learning-surface-raised));
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-button-quiet {
  border-color: transparent;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-button-small {
  min-height: 28px;
  padding: 3px 9px;
  font-size: 0.86em;
}

.dsh-learning-button[aria-pressed='true'] {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
  font-weight: 600;
}

.dsh-learning-button[aria-current='page'] {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
  font-weight: 600;
}

.dsh-learning-field-label {
  display: block;
  margin: 0 0 4px;
  color: var(--dsh-learning-fg);
  font-size: 0.86em;
  font-weight: 600;
  line-height: 1.5;
}

.dsh-learning-hint {
  margin: 4px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.86em;
  line-height: 1.55;
}

.dsh-learning-meta {
  margin: 4px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.86em;
  line-height: 1.55;
}

.dsh-learning-error-text {
  margin: 6px 0 0;
  color: var(--dsh-learning-danger);
  font-size: 0.9em;
  font-weight: 550;
  line-height: 1.5;
}

.dsh-learning-pre-wrap {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-learning-empty {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.92em;
  line-height: 1.6;
}

.dsh-learning-empty-small {
  font-size: 0.88em;
}

.dsh-learning-empty-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 1px dashed var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-soft);
}

.dsh-learning-empty-card p {
  margin: 0;
}

.dsh-learning-eyebrow {
  margin: 0 0 2px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.82em;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.dsh-learning-view-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.22rem;
  font-weight: 650;
  line-height: 1.4;
}

.dsh-learning-view-lead {
  margin: 5px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.92em;
  line-height: 1.6;
}

.dsh-learning-section-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.02rem;
  font-weight: 650;
  line-height: 1.45;
}

.dsh-learning-subsection-title {
  margin: 10px 0 4px;
  color: var(--dsh-learning-fg);
  font-size: 0.94rem;
  font-weight: 650;
  line-height: 1.45;
}

.dsh-learning-count-badge {
  display: inline-block;
  min-width: 1.7em;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--dsh-learning-surface-soft);
  color: var(--dsh-learning-fg);
  font-size: 0.82em;
  font-weight: 600;
  text-align: center;
}

.dsh-learning-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 999px;
  background: var(--dsh-learning-surface-raised);
  color: var(--dsh-learning-fg);
  font-size: 0.8em;
  font-weight: 550;
  line-height: 1.6;
  white-space: nowrap;
}

.dsh-learning-badge-accent {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-badge-success {
  border-color: var(--dsh-learning-success);
  background: var(--dsh-learning-success-soft);
}

.dsh-learning-badge-warn {
  border-color: var(--dsh-learning-warn);
  background: var(--dsh-learning-warn-soft);
}

.dsh-learning-badge-danger {
  border-color: var(--dsh-learning-danger);
  background: color-mix(in srgb, var(--dsh-learning-danger) 10%, var(--dsh-learning-surface-raised));
}

.dsh-learning-badge-muted {
  color: var(--dsh-learning-fg-muted);
  background: var(--dsh-learning-surface-soft);
}

.dsh-learning-badge-current {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-card {
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-inline-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dsh-learning-editor-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.dsh-learning-editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.dsh-learning-input,
.dsh-learning-textarea,
.dsh-learning-select {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: 7px 10px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 8px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.95em;
  line-height: 1.55;
}

.dsh-learning-textarea {
  display: block;
  resize: vertical;
  min-height: 72px;
}

.dsh-learning-select {
  cursor: pointer;
}

.dsh-learning-select-small {
  width: auto;
  max-width: 100%;
  padding: 4px 8px;
  font-size: 0.86em;
}

.dsh-learning-input:disabled,
.dsh-learning-textarea:disabled,
.dsh-learning-select:disabled {
  background: var(--dsh-learning-surface-soft);
  color: var(--dsh-learning-fg-muted);
  cursor: not-allowed;
  opacity: 0.9;
}

.dsh-learning-input::placeholder,
.dsh-learning-textarea::placeholder {
  color: var(--dsh-learning-fg-subtle);
  opacity: 1;
}

.dsh-learning-checkbox-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 8px;
  color: var(--dsh-learning-fg);
  font-size: 0.95em;
  line-height: 1.55;
  cursor: pointer;
}

.dsh-learning-checkbox-row input[type='checkbox'] {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin: 0.22em 0 0;
  accent-color: var(--dsh-learning-accent);
}

.dsh-learning-checkbox-row input[type='checkbox']:disabled {
  cursor: not-allowed;
}

.dsh-learning-file-input {
  max-width: 100%;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.86em;
}

.dsh-learning-notice-warn {
  margin: 8px 0;
  padding: 7px 10px;
  border-left: 3px solid var(--dsh-learning-warn);
  border-radius: 0 6px 6px 0;
  background: var(--dsh-learning-warn-soft);
  color: var(--dsh-learning-fg);
  font-size: 0.9em;
  line-height: 1.55;
}

/* ------------------------------------------------------------------------- */
/* Layout                                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-layout {
  display: grid;
  grid-template-columns: minmax(250px, 310px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
  min-width: 0;
}

.dsh-learning-nav-column {
  min-width: 0;
}

.dsh-learning-main {
  min-width: 0;
}

.dsh-learning-main-focus {
  width: 100%;
  max-width: 940px;
  margin: 0 auto;
}

.dsh-learning-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.dsh-learning-view-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.dsh-learning-load-panel {
  max-width: 720px;
  padding: 20px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  align-items: flex-start;
}

/* ------------------------------------------------------------------------- */
/* Navigation                                                                */
/* ------------------------------------------------------------------------- */

.dsh-learning-nav {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 12px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-nav-top {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.dsh-learning-nav-home {
  width: 100%;
  padding: 7px 10px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 8px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.94em;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.dsh-learning-nav-home:hover {
  background: var(--dsh-learning-hover);
}

.dsh-learning-nav-home[aria-current='page'] {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-nav-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--dsh-learning-border-soft);
  min-width: 0;
}

.dsh-learning-nav-heading {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.9rem;
  font-weight: 650;
  line-height: 1.4;
}

.dsh-learning-root-form {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.dsh-learning-root-form-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.dsh-learning-root-form-actions .dsh-learning-hint {
  margin: 0;
}

.dsh-learning-nav-counts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.dsh-learning-nav-count {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  padding: 7px 9px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 8px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.84em;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
}

.dsh-learning-nav-count strong {
  font-size: 1.25em;
  line-height: 1.25;
}

.dsh-learning-nav-count:hover {
  background: var(--dsh-learning-hover);
}

.dsh-learning-nav-count[aria-current='page'] {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-filter {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 4px;
}

.dsh-learning-filter .dsh-learning-select {
  width: 100%;
}

.dsh-learning-nav-tree-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-nav-tree-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 8px;
  background: var(--dsh-learning-surface);
  min-width: 0;
}

.dsh-learning-nav-tree-item-current {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-nav-tree-open {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.92em;
  font-weight: 600;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
}

.dsh-learning-nav-tree-open:hover {
  text-decoration: underline;
}

.dsh-learning-nav-tree-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 12px;
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.82em;
  line-height: 1.45;
}

.dsh-learning-nav-tree-counts strong {
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-nav-tree-topic {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.dsh-learning-nav-tree-topic .dsh-learning-field-label {
  margin: 0;
}

.dsh-learning-nav-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dsh-learning-data-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--dsh-learning-border-soft);
}

.dsh-learning-data-actions .dsh-learning-field-label {
  margin: 2px 0 0;
}

/* ------------------------------------------------------------------------- */
/* Topic manager                                                             */
/* ------------------------------------------------------------------------- */

.dsh-learning-topic-manager {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.dsh-learning-topic-create,
.dsh-learning-topic-rename {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.dsh-learning-topic-create .dsh-learning-input,
.dsh-learning-topic-rename .dsh-learning-input {
  flex: 1 1 7rem;
  width: auto;
}

.dsh-learning-topic-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-topic-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 6px 8px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 8px;
  background: var(--dsh-learning-surface);
  min-width: 0;
}

.dsh-learning-topic-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.dsh-learning-topic-name {
  flex: 1 1 5rem;
  min-width: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.92em;
  font-weight: 550;
  overflow-wrap: anywhere;
}

.dsh-learning-delete-confirm {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--dsh-learning-danger);
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsh-learning-danger) 8%, var(--dsh-learning-surface-raised));
  font-size: 0.88em;
  line-height: 1.55;
}

.dsh-learning-delete-confirm p {
  margin: 0;
}

/* ------------------------------------------------------------------------- */
/* Overview                                                                  */
/* ------------------------------------------------------------------------- */

.dsh-learning-stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
}

.dsh-learning-stat-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-stat-title {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.86em;
  font-weight: 600;
  line-height: 1.45;
}

.dsh-learning-stat-value {
  margin: 1px 0 2px;
  color: var(--dsh-learning-fg);
  font-size: 1.7rem;
  font-weight: 650;
  line-height: 1.25;
}

.dsh-learning-stat-note {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.84em;
  line-height: 1.55;
}

.dsh-learning-overview-guide {
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
}

.dsh-learning-guide-list {
  margin: 8px 0 0;
  padding-left: 1.35em;
  color: var(--dsh-learning-fg);
  font-size: 0.92em;
  line-height: 1.65;
}

.dsh-learning-guide-list li {
  margin: 5px 0;
}

/* ------------------------------------------------------------------------- */
/* Unresolved list                                                           */
/* ------------------------------------------------------------------------- */

.dsh-learning-unresolved-list,
.dsh-learning-supplement-list,
.dsh-learning-blind-wrong-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-unresolved-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}

.dsh-learning-unresolved-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.5;
}

.dsh-learning-unresolved-item .dsh-learning-inline-row {
  margin-top: 8px;
}

/* ------------------------------------------------------------------------- */
/* Node workspace                                                            */
/* ------------------------------------------------------------------------- */

.dsh-learning-node-view {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(210px, 270px);
  gap: 16px;
  align-items: start;
}

.dsh-learning-node-main {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.dsh-learning-node-side {
  min-width: 0;
}

.dsh-learning-node-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-context-block {
  min-width: 0;
}

.dsh-learning-context-block p {
  margin: 0;
}

.dsh-learning-root-question {
  color: var(--dsh-learning-fg);
  font-size: 0.98rem;
  font-weight: 600;
  line-height: 1.5;
}

.dsh-learning-node-path {
  min-width: 0;
}

.dsh-learning-path-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.88em;
  line-height: 1.5;
}

.dsh-learning-path-item {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  color: var(--dsh-learning-fg-muted);
  min-width: 0;
  padding: 1px 5px;
  border-radius: 5px;
}

.dsh-learning-path-item-current {
  color: var(--dsh-learning-fg);
  font-weight: 600;
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-path-sep {
  color: var(--dsh-learning-fg-subtle);
}

.dsh-learning-path-question {
  overflow-wrap: anywhere;
}

.dsh-learning-current-question {
  min-width: 0;
}

.dsh-learning-node-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.22rem;
  font-weight: 650;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.dsh-learning-node-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}

.dsh-learning-node-source {
  padding: 10px 12px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-left: 3px solid var(--dsh-learning-fg-subtle);
  border-radius: 0 8px 8px 0;
  background: var(--dsh-learning-surface-soft);
  min-width: 0;
}

.dsh-learning-node-source .dsh-learning-subsection-title {
  margin: 0 0 4px;
}

.dsh-learning-anchor-block {
  min-width: 0;
}

.dsh-learning-anchor-quote {
  margin: 4px 0;
  padding: 5px 10px;
  border-left: 3px solid var(--dsh-learning-accent);
  border-radius: 0 6px 6px 0;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-size: 0.95em;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-learning-anchor-context {
  margin: 5px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.86em;
  line-height: 1.55;
}

.dsh-learning-anchor-context mark {
  padding: 0 2px;
  border-radius: 3px;
  background: var(--dsh-learning-accent-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-source-parent {
  margin: 7px 0 0;
  color: var(--dsh-learning-fg);
  font-size: 0.9em;
  line-height: 1.55;
}

.dsh-learning-source-parent span {
  font-weight: 600;
}

.dsh-learning-node-source-actions {
  margin-top: 7px;
}

.dsh-learning-node-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px 14px;
  padding-top: 10px;
  border-top: 1px solid var(--dsh-learning-border-soft);
  min-width: 0;
}

.dsh-learning-understanding {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.dsh-learning-understanding-current {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.86em;
}

.dsh-learning-understanding-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dsh-learning-understanding-option {
  min-height: 30px;
  padding: 4px 10px;
  font-size: 0.88em;
}

.dsh-learning-understanding .dsh-learning-hint {
  margin-top: 2px;
}

.dsh-learning-node-actions-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

/* ------------------------------------------------------------------------- */
/* Full tree                                                                 */
/* ------------------------------------------------------------------------- */

.dsh-learning-full-tree {
  padding: 12px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-full-tree .dsh-learning-section-title {
  font-size: 0.96rem;
  margin-bottom: 2px;
}

.dsh-learning-tree-root,
.dsh-learning-tree-children {
  margin: 8px 0 0;
  padding: 0 0 0 12px;
  list-style: none;
}

.dsh-learning-tree-root {
  padding-left: 0;
}

.dsh-learning-tree-children {
  border-left: 1px dashed var(--dsh-learning-border);
  margin-left: 6px;
  padding-left: 10px;
}

.dsh-learning-tree-node {
  margin: 5px 0;
  min-width: 0;
}

.dsh-learning-tree-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 4px;
  padding: 4px;
  border: 1px solid transparent;
  border-radius: 7px;
  min-width: 0;
}

.dsh-learning-tree-row-on-path {
  background: var(--dsh-learning-accent-soft);
  border-color: color-mix(in srgb, var(--dsh-learning-accent) 35%, transparent);
}

.dsh-learning-tree-row-current {
  border-color: var(--dsh-learning-accent);
}

.dsh-learning-tree-toggle {
  flex: 0 0 auto;
  min-width: 38px;
  padding: 1px 6px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 6px;
  background: var(--dsh-learning-surface-raised);
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.78em;
  line-height: 1.5;
  cursor: pointer;
}

.dsh-learning-tree-toggle:hover {
  background: var(--dsh-learning-hover);
}

.dsh-learning-tree-toggle-spacer {
  flex: 0 0 auto;
  display: inline-block;
  min-width: 38px;
}

.dsh-learning-tree-open {
  flex: 1 1 8rem;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.88em;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  overflow-wrap: anywhere;
}

.dsh-learning-tree-open:hover {
  text-decoration: underline;
}

.dsh-learning-tree-open-current {
  font-weight: 650;
}

.dsh-learning-tree-row .dsh-learning-badge {
  flex: 0 0 auto;
  font-size: 0.72em;
}

/* ------------------------------------------------------------------------- */
/* Answer section                                                            */
/* ------------------------------------------------------------------------- */

.dsh-learning-answer-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-answer-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}

.dsh-learning-answer-head .dsh-learning-meta {
  margin: 0;
}

.dsh-learning-answer-markdown {
  min-width: 0;
  max-width: 100%;
}

.dsh-learning-answer-tools {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--dsh-learning-border-soft);
}

.dsh-learning-toolbar-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dsh-learning-toolbar-row .dsh-learning-button {
  min-height: 30px;
  padding: 4px 10px;
  font-size: 0.88em;
}

.dsh-learning-concepts {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.dsh-learning-concept-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-concept {
  padding: 3px 10px;
  border: 1px dashed var(--dsh-learning-accent);
  border-radius: 999px;
  background: var(--dsh-learning-accent-soft);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.88em;
  line-height: 1.5;
  cursor: pointer;
}

.dsh-learning-concept:hover:not(:disabled) {
  border-style: solid;
}

.dsh-learning-concept:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.dsh-learning-followup-pending {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  border: 1px dashed var(--dsh-learning-border);
  border-radius: 8px;
  background: var(--dsh-learning-surface-soft);
  font-size: 0.9em;
}

.dsh-learning-followup-pending p {
  margin: 0;
}

.dsh-learning-followup-editor,
.dsh-learning-draft,
.dsh-learning-retell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-followup-editor {
  border-color: var(--dsh-learning-accent);
  background: color-mix(in srgb, var(--dsh-learning-accent) 5%, var(--dsh-learning-surface-raised));
}

.dsh-learning-followup-editor .dsh-learning-anchor-block {
  margin-bottom: 4px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dsh-learning-surface-soft);
}

.dsh-learning-suggestions {
  margin: 8px 0 0;
  padding: 8px 10px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 8px;
  min-width: 0;
}

.dsh-learning-suggestions legend {
  padding: 0 4px;
  color: var(--dsh-learning-fg);
  font-size: 0.86em;
  font-weight: 600;
}

.dsh-learning-suggestions ul {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-suggestion {
  display: block;
  width: 100%;
  padding: 5px 9px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 7px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.9em;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
}

.dsh-learning-suggestion:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
}

.dsh-learning-suggestion:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.dsh-learning-answer-diagrams {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dsh-learning-answer-diagram {
  min-width: 0;
  max-width: 100%;
}

.dsh-learning-diagram-notice {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 9px 11px;
  border-left: 3px solid var(--dsh-learning-warn);
  border-radius: 0 8px 8px 0;
  background: var(--dsh-learning-warn-soft);
  font-size: 0.9em;
  line-height: 1.55;
}

.dsh-learning-diagram-notice p {
  margin: 0;
}

.dsh-learning-history {
  border-top: 1px solid var(--dsh-learning-border-soft);
  padding-top: 8px;
  min-width: 0;
}

.dsh-learning-history-summary {
  cursor: pointer;
  color: var(--dsh-learning-fg);
  font-size: 0.92em;
  font-weight: 600;
  line-height: 1.6;
}

.dsh-learning-history-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-history-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 10px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 8px;
  background: var(--dsh-learning-surface-soft);
  min-width: 0;
}

.dsh-learning-history-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.84em;
}

.dsh-learning-history-markdown {
  min-width: 0;
  padding-top: 2px;
}

/* ------------------------------------------------------------------------- */
/* Retell                                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-retell-hidden {
  max-width: 820px;
}

.dsh-learning-retell-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.16rem;
  font-weight: 650;
  line-height: 1.45;
}

.dsh-learning-retell-form {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 4px;
  min-width: 0;
}

.dsh-learning-retell .dsh-learning-context-block {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dsh-learning-surface-soft);
}

.dsh-learning-retell-evaluation {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
  padding: 10px 12px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 8px;
  background: var(--dsh-learning-surface-soft);
  font-size: 0.94em;
  line-height: 1.6;
}

.dsh-learning-retell-evaluation p {
  margin: 0;
}

.dsh-learning-retell-verdict-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.dsh-learning-retell-verdict-row .dsh-learning-field-label {
  margin: 0;
}

.dsh-learning-retell-basis {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.dsh-learning-retell-basis .dsh-learning-field-label {
  margin: 0;
  flex: 0 0 auto;
}

.dsh-learning-retell-issues ul {
  margin: 4px 0 0;
  padding-left: 1.3em;
}

.dsh-learning-retell-issues li {
  margin: 3px 0;
}

.dsh-learning-retell-record {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dsh-learning-retell-record .dsh-learning-context-block {
  min-width: 0;
}

.dsh-learning-retell-record .dsh-learning-context-block p {
  margin: 2px 0 0;
}

.dsh-learning-retell-result {
  border-color: var(--dsh-learning-accent);
}

/* ------------------------------------------------------------------------- */
/* Review center                                                             */
/* ------------------------------------------------------------------------- */

.dsh-learning-review-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.dsh-learning-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}

.dsh-learning-section-head .dsh-learning-hint {
  margin: 0;
  flex: 1 1 14rem;
  text-align: right;
}

.dsh-learning-due-list,
.dsh-learning-review-queue {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-due-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dsh-learning-due-open {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.98em;
  font-weight: 600;
  line-height: 1.55;
  text-align: left;
  cursor: pointer;
  overflow-wrap: anywhere;
}

.dsh-learning-due-open:hover {
  text-decoration: underline;
  text-decoration-thickness: 2px;
}

.dsh-learning-queue-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dsh-learning-queue-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.96em;
  font-weight: 600;
  line-height: 1.55;
}

.dsh-learning-review-records {
  margin-top: 3px;
  padding-top: 5px;
  border-top: 1px dashed var(--dsh-learning-border-soft);
  font-size: 0.88em;
}

.dsh-learning-review-records-summary {
  cursor: pointer;
  color: var(--dsh-learning-fg);
  font-weight: 550;
  line-height: 1.6;
}

.dsh-learning-review-record-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-review-record {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 9px;
  padding: 5px 8px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 7px;
  background: var(--dsh-learning-surface-soft);
  line-height: 1.5;
}

.dsh-learning-review-record .dsh-learning-meta {
  margin: 0;
}

.dsh-learning-review-blind {
  padding: 12px 14px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
}

.dsh-learning-review-blind p {
  margin: 0;
}

/* ------------------------------------------------------------------------- */
/* Review session                                                            */
/* ------------------------------------------------------------------------- */

.dsh-learning-review-session {
  gap: 12px;
}

.dsh-learning-review-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.3rem;
  font-weight: 650;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.dsh-learning-review-form {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-review-feedback {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.dsh-learning-review-own-answer p {
  margin: 4px 0 0;
}

.dsh-learning-review-diagrams {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dsh-learning-review-source {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.dsh-learning-review-source p {
  margin: 0;
}

.dsh-learning-review-source .dsh-learning-button {
  margin-top: 5px;
}

.dsh-learning-rating {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dsh-learning-rating-fieldset {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

.dsh-learning-rating-fieldset legend {
  padding: 0;
}

.dsh-learning-rating-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.dsh-learning-rating-option {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 9px;
  padding: 7px 10px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 8px;
  background: var(--dsh-learning-surface);
  cursor: pointer;
  line-height: 1.5;
}

.dsh-learning-rating-option:has(input:checked) {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-rating-option input[type='radio'] {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--dsh-learning-accent);
}

.dsh-learning-rating-label {
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-rating-hint {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.84em;
}

.dsh-learning-rating-fieldset:disabled .dsh-learning-rating-option {
  cursor: not-allowed;
  opacity: 0.7;
}

/* ------------------------------------------------------------------------- */
/* Blind test                                                                */
/* ------------------------------------------------------------------------- */

.dsh-learning-selection-count {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.92em;
  font-weight: 550;
}

.dsh-learning-blind-candidates {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-blind-candidate {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dsh-learning-blind-candidate .dsh-learning-checkbox-row {
  margin-top: 0;
}

.dsh-learning-blind-candidate-selected {
  border-color: var(--dsh-learning-accent);
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-blind-question {
  color: var(--dsh-learning-fg);
  font-size: 0.96em;
  font-weight: 600;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.dsh-learning-blind-select-actions {
  margin-top: 4px;
}

.dsh-learning-blind-focus {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 760px;
  margin: 0 auto;
  padding: 22px 20px 24px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  min-width: 0;
}

.dsh-learning-blind-progress {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.9em;
  font-weight: 600;
}

.dsh-learning-blind-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.32rem;
  font-weight: 650;
  line-height: 1.5;
}

.dsh-learning-blind-answer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
}

.dsh-learning-blind-answer {
  flex: 1 1 10rem;
  min-height: 46px;
  font-size: 1em;
  font-weight: 600;
}

.dsh-learning-blind-score-card {
  padding: 12px 14px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
}

.dsh-learning-blind-score {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.05rem;
  line-height: 1.5;
}

.dsh-learning-blind-score strong {
  font-size: 1.6rem;
  font-weight: 700;
}

.dsh-learning-blind-wrong-item {
  color: var(--dsh-learning-fg);
  font-size: 0.95em;
  line-height: 1.55;
}

/* ------------------------------------------------------------------------- */
/* Import dialog                                                             */
/* ------------------------------------------------------------------------- */

.dsh-learning-dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 8vh 16px 24px;
  overflow-y: auto;
  background: rgba(15, 23, 42, 0.45);
}

.dsh-learning-dialog {
  width: 100%;
  max-width: 620px;
  padding: 18px 20px 20px;
  border: 1px solid var(--dsh-learning-border);
  border-radius: var(--dsh-learning-radius);
  background: var(--dsh-learning-surface-raised);
  color: var(--dsh-learning-fg);
  box-shadow: 0 18px 50px rgba(15, 23, 42, 0.28);
  min-width: 0;
}

.dsh-learning-dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.dsh-learning-dialog-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.14rem;
  font-weight: 650;
  line-height: 1.4;
}

.dsh-learning-dialog-close {
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid var(--dsh-learning-border);
  border-radius: 8px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-size: 1.1rem;
  line-height: 1;
  cursor: pointer;
}

.dsh-learning-dialog-close:hover:not(:disabled) {
  background: var(--dsh-learning-hover);
}

.dsh-learning-dialog-warning {
  margin: 10px 0 0;
  padding: 9px 11px;
  border-left: 3px solid var(--dsh-learning-warn);
  border-radius: 0 8px 8px 0;
  background: var(--dsh-learning-warn-soft);
  color: var(--dsh-learning-fg);
  font-size: 0.9em;
  line-height: 1.6;
}

.dsh-learning-dialog-notice {
  margin: 8px 0 0;
  padding: 8px 10px;
  border: 1px solid var(--dsh-learning-danger);
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsh-learning-danger) 8%, var(--dsh-learning-surface-raised));
  font-size: 0.9em;
  line-height: 1.55;
}

.dsh-learning-dialog-summary {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 8px;
  background: var(--dsh-learning-surface-soft);
  min-width: 0;
}

.dsh-learning-dialog-summary h3 {
  margin: 0 0 5px;
  font-size: 0.94rem;
  font-weight: 650;
}

.dsh-learning-dialog-file {
  margin: 0 0 4px;
  font-size: 0.9em;
  line-height: 1.55;
}

.dsh-learning-dialog-digest {
  margin: 4px 0 8px;
  color: var(--dsh-learning-fg);
  font-size: 0.92em;
  line-height: 1.6;
}

.dsh-learning-summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 6px;
  margin: 0;
}

.dsh-learning-summary-grid > div {
  padding: 5px 8px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 7px;
  background: var(--dsh-learning-surface-raised);
}

.dsh-learning-summary-grid dt {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78em;
  line-height: 1.45;
}

.dsh-learning-summary-grid dd {
  margin: 1px 0 0;
  color: var(--dsh-learning-fg);
  font-size: 0.96em;
  font-weight: 600;
  line-height: 1.4;
}

.dsh-learning-dialog-error {
  margin-top: 10px;
  padding: 8px 10px;
  border: 1px solid var(--dsh-learning-danger);
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsh-learning-danger) 8%, var(--dsh-learning-surface-raised));
  font-size: 0.9em;
  line-height: 1.55;
}

.dsh-learning-dialog-error p {
  margin: 0;
}

.dsh-learning-dialog-progress {
  margin: 10px 0 0;
  color: var(--dsh-learning-fg);
  font-size: 0.9em;
  font-weight: 550;
}

.dsh-learning-dialog-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
}

/* ------------------------------------------------------------------------- */
/* Responsive                                                                */
/* ------------------------------------------------------------------------- */

@media (max-width: 1120px) {
  .dsh-learning-node-view {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 960px) {
  .dsh-learning-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .dsh-learning-section-head .dsh-learning-hint {
    text-align: left;
  }
}

@media (max-width: 640px) {
  .dsh-learning-page {
    padding: 12px 12px 24px;
    gap: 12px;
  }
  .dsh-learning-header {
    align-items: flex-start;
  }
  .dsh-learning-node-head,
  .dsh-learning-answer-section,
  .dsh-learning-card,
  .dsh-learning-followup-editor,
  .dsh-learning-draft,
  .dsh-learning-retell,
  .dsh-learning-review-form,
  .dsh-learning-dialog {
    padding: 11px 12px;
  }
  .dsh-learning-blind-focus {
    padding: 16px 14px 18px;
  }
  .dsh-learning-dialog-overlay {
    padding: 3vh 10px 16px;
  }
  .dsh-learning-nav-counts {
    grid-template-columns: 1fr 1fr;
  }
  .dsh-learning-banner-actions {
    width: 100%;
  }
  .dsh-learning-summary-grid {
    grid-template-columns: repeat(auto-fit, minmax(84px, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-learning-button:active:not(:disabled) {
    transform: none;
  }
}
`;
