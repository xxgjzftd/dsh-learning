/**
 * 学习视图页面样式。
 *
 * 全部选择器位于 `.dsh-learning-*` 作用域内，不定义全局元素选择器，不修改 `body`，
 * 也不向 `document.body` 注入节点。颜色读取 DSH 配色变量并带浅色回退值，状态色使用
 * DSH 的 error、success、warn 与 business token。文字、边框、背景与焦点环都随外观变化。
 * 窄屏只改为单列布局与换行，不整体缩小文字。
 */
export const learningCss = `
.dsh-learning-page,
.dsh-learning-page * {
  box-sizing: border-box;
}

.dsh-learning-page {
  background: transparent;
}

/* ------------------------------------------------------------------------- */
/* Header                                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-banner-stack {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.dsh-learning-banner-stack:empty {
  display: none;
}

/* ------------------------------------------------------------------------- */
/* Banners                                                                   */
/* ------------------------------------------------------------------------- */

.dsh-learning-banner {
  min-width: 0;
}

.dsh-learning-banner-progress {
  border-left-color: var(--dsh-learning-accent);
}

.dsh-learning-banner-info {
  border-left-color: var(--dsh-learning-accent);
}

.dsh-learning-banner-success {
  border-left-color: var(--dsh-learning-success);
}

.dsh-learning-banner-error {
  border-left-color: var(--dsh-learning-danger);
}

/* ------------------------------------------------------------------------- */
/* Buttons, fields and shared text                                           */
/* ------------------------------------------------------------------------- */

.dsh-learning-count-badge {
  text-align: center;
}

.dsh-learning-checkbox-row input[type='checkbox']:disabled {
  cursor: not-allowed;
}

.dsh-learning-notice-warn {
  border-left: 3px solid var(--dsh-learning-warn);
}

/* ------------------------------------------------------------------------- */
/* Layout                                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-main-focus {
  width: 100%;
  margin: 0 auto;
}

/* ------------------------------------------------------------------------- */
/* Navigation                                                                */
/* ------------------------------------------------------------------------- */

/* ------------------------------------------------------------------------- */
/* Topic manager                                                             */
/* ------------------------------------------------------------------------- */

/* ------------------------------------------------------------------------- */
/* Overview                                                                  */
/* ------------------------------------------------------------------------- */

/* ------------------------------------------------------------------------- */
/* Unresolved list                                                           */
/* ------------------------------------------------------------------------- */

/* ------------------------------------------------------------------------- */
/* Node workspace                                                            */
/* ------------------------------------------------------------------------- */

.dsh-learning-node-view {
  grid-template-columns: minmax(0, 1fr) minmax(210px, 270px);
  gap: 16px;
  align-items: start;
}

.dsh-learning-context-block {
  min-width: 0;
}

.dsh-learning-context-block p {
  margin: 0;
}

.dsh-learning-node-source .dsh-learning-subsection-title {
  margin: 0 0 4px;
}

.dsh-learning-anchor-quote {
  border-left: 3px solid var(--dsh-learning-accent);
}

.dsh-learning-node-actions-nav {
  flex-wrap: wrap;
}

/* ------------------------------------------------------------------------- */
/* Full tree                                                                 */
/* ------------------------------------------------------------------------- */

.dsh-learning-full-tree .dsh-learning-section-title {
  font-size: 0.96rem;
  margin-bottom: 2px;
}

.dsh-learning-tree-row-on-path {
  border-color: color-mix(in srgb, var(--dsh-learning-accent) 35%, transparent);
}

.dsh-learning-tree-row-current {
  border-color: var(--dsh-learning-accent);
}

.dsh-learning-tree-toggle:hover {
  background: var(--dsh-learning-hover);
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

.dsh-learning-concept:hover:not(:disabled) {
  border-style: solid;
}

.dsh-learning-diagram-notice {
  border-left: 3px solid var(--dsh-learning-warn);
}

/* ------------------------------------------------------------------------- */
/* Retell                                                                    */
/* ------------------------------------------------------------------------- */

/* ------------------------------------------------------------------------- */
/* Review center                                                             */
/* ------------------------------------------------------------------------- */

.dsh-learning-due-open:hover {
  text-decoration-thickness: 2px;
}

/* ------------------------------------------------------------------------- */
/* Review session                                                            */
/* ------------------------------------------------------------------------- */

.dsh-learning-rating-options {
  flex-direction: column;
}

/* ------------------------------------------------------------------------- */
/* Blind test                                                                */
/* ------------------------------------------------------------------------- */

.dsh-learning-blind-candidate-selected {
  border-color: var(--dsh-learning-accent);
}

.dsh-learning-blind-question {
  margin: 0;
}

/* ------------------------------------------------------------------------- */
/* Import dialog                                                             */
/* ------------------------------------------------------------------------- */

.dsh-learning-dialog-warning {
  border-left: 3px solid var(--dsh-learning-warn);
}

/* ------------------------------------------------------------------------- */
/* Responsive                                                                */
/* ------------------------------------------------------------------------- */

@media (max-width: 1120px) {
  .dsh-learning-node-view {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .dsh-learning-page {
    padding: 12px 12px 24px;
    gap: 12px;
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
}

@media (prefers-reduced-motion: reduce) {
  .dsh-learning-button:active:not(:disabled) {
    transform: none;
  }
}
`;
