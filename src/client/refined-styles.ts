/**
 * 学习视图的视觉层。
 *
 * 在基础样式之后加载，把页面外壳、首页 composer、目录抽屉、节点工作区与其余视图统一为
 * DSH 原生风格。浅色以白色与中性灰阶为主，深色由 `body[data-ds-dark-theme]` 切换；
 * 唯一强调色是与 DSH 发送按钮一致的蓝色。所有选择器都位于 `.dsh-learning-*` 作用域内，
 * 不修改 DSH 自身布局，也不向 `body` 注入节点。
 */
export const refinedCss = `
.dsh-learning-page {
  --dsh-learning-fg: #0f1115;
  --dsh-learning-fg-muted: #61666b;
  --dsh-learning-fg-subtle: #6b7076;
  --dsh-learning-border: rgba(15, 17, 21, 0.14);
  --dsh-learning-border-soft: rgba(15, 17, 21, 0.1);
  --dsh-learning-hairline: rgba(15, 17, 21, 0.07);
  --dsh-learning-surface: #ffffff;
  --dsh-learning-surface-raised: #ffffff;
  --dsh-learning-soft: #f5f5f6;
  --dsh-learning-soft-2: #ededef;
  --dsh-learning-accent: #3568d4;
  --dsh-learning-accent-hover: #2c5bc4;
  --dsh-learning-accent-soft: rgba(53, 104, 212, 0.09);
  --dsh-learning-accent-ring: rgba(53, 104, 212, 0.16);
  --dsh-learning-brand-1: var(--dsh-learning-accent);
  --dsh-learning-brand-2: var(--dsh-learning-accent);
  --dsh-learning-brand: var(--dsh-learning-accent);
  --dsh-learning-brand-strong: var(--dsh-learning-accent);
  --dsh-learning-brand-soft: var(--dsh-learning-accent-soft);
  --dsh-learning-brand-softer: var(--dsh-learning-accent-soft);
  --dsh-learning-brand-ring: var(--dsh-learning-accent-ring);
  --dsh-learning-cta-1: var(--dsh-learning-accent);
  --dsh-learning-cta-2: var(--dsh-learning-accent);
  --dsh-learning-cta-shadow: rgba(15, 17, 21, 0.14);
  --dsh-learning-danger: #c4320a;
  --dsh-learning-success: #15803d;
  --dsh-learning-warn: #8a5a00;
  --dsh-learning-success-soft: color-mix(in srgb, var(--dsh-learning-success) 10%, transparent);
  --dsh-learning-warn-soft: color-mix(in srgb, var(--dsh-learning-warn) 11%, transparent);
  --dsh-learning-danger-soft: color-mix(in srgb, var(--dsh-learning-danger) 9%, transparent);
  --dsh-learning-hover: rgba(15, 17, 21, 0.045);
  --dsh-learning-focus: var(--dsh-learning-accent);
  --dsh-learning-radius: 16px;
  --dsh-learning-radius-sm: 10px;
  --dsh-learning-font: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif);
  --dsh-learning-code-font: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace);
  --dsh-learning-page-bg: #ffffff;
  --dsh-learning-drawer-shadow: -20px 0 48px -28px rgba(15, 17, 21, 0.24);

  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0;
  width: 100%;
  height: 100%;
  min-height: 0;
  max-width: 100%;
  min-width: 0;
  padding: 0;
  overflow-x: hidden;
  overflow-y: auto;
  color: var(--dsh-learning-fg);
  font-family: var(--dsh-learning-font);
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 1.65;
  overflow-wrap: anywhere;
  background-color: var(--dsh-learning-page-bg);
  background-image: none;
  background-repeat: no-repeat;
  -webkit-font-smoothing: antialiased;
}

body[data-ds-dark-theme] .dsh-learning-page {
  --dsh-learning-fg: #f4f4f5;
  --dsh-learning-fg-muted: #a1a4aa;
  --dsh-learning-fg-subtle: #9a9ea5;
  --dsh-learning-border: rgba(255, 255, 255, 0.16);
  --dsh-learning-border-soft: rgba(255, 255, 255, 0.1);
  --dsh-learning-hairline: rgba(255, 255, 255, 0.075);
  --dsh-learning-surface: #1d1d20;
  --dsh-learning-surface-raised: #232326;
  --dsh-learning-soft: #242427;
  --dsh-learning-soft-2: #2b2b2f;
  --dsh-learning-accent: #8daaff;
  --dsh-learning-accent-hover: #a6bcff;
  --dsh-learning-accent-soft: rgba(141, 170, 255, 0.14);
  --dsh-learning-accent-ring: rgba(141, 170, 255, 0.22);
  --dsh-learning-danger: #ff8b76;
  --dsh-learning-success: #6ccf93;
  --dsh-learning-warn: #e3b65a;
  --dsh-learning-success-soft: color-mix(in srgb, var(--dsh-learning-success) 15%, transparent);
  --dsh-learning-warn-soft: color-mix(in srgb, var(--dsh-learning-warn) 16%, transparent);
  --dsh-learning-danger-soft: color-mix(in srgb, var(--dsh-learning-danger) 15%, transparent);
  --dsh-learning-hover: rgba(255, 255, 255, 0.06);
  --dsh-learning-page-bg: #151517;
  --dsh-learning-drawer-shadow: -20px 0 48px -24px rgba(0, 0, 0, 0.6);
  background-color: var(--dsh-learning-page-bg);
  background-image: none;
}

/* 深色强调色调亮后，实心强调按钮改用深色文字以保持足够对比度。 */
body[data-ds-dark-theme] .dsh-learning-page .dsh-learning-button-primary,
body[data-ds-dark-theme] .dsh-learning-page .dsh-learning-button-primary:hover:not(:disabled),
body[data-ds-dark-theme] .dsh-learning-page .dsh-learning-button-primary:disabled,
body[data-ds-dark-theme] .dsh-learning-page .dsh-learning-composer-send {
  color: #10131a;
}

body[data-ds-dark-theme] .dsh-learning-page .dsh-learning-composer-send .dsh-learning-spinner {
  border-color: rgba(16, 19, 26, 0.3);
  border-top-color: #10131a;
}

.dsh-learning-page[data-drawer-open='true'] {
  overflow-y: hidden;
}

.dsh-learning-page :focus-visible {
  outline: 2px solid var(--dsh-learning-accent);
  outline-offset: 2px;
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

/* ------------------------------------------------------------------------- */
/* 细顶栏                                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  min-height: 58px;
  padding: 11px clamp(18px, 4vw, 40px);
  border-bottom: 1px solid var(--dsh-learning-hairline);
  background: color-mix(in srgb, var(--dsh-learning-page-bg) 82%, transparent);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.dsh-learning-topbar-focus {
  border-bottom-color: transparent;
  background: color-mix(in srgb, var(--dsh-learning-page-bg) 72%, transparent);
}

.dsh-learning-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.dsh-learning-brand-mark {
  display: inline-grid;
  place-items: center;
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  color: #fff;
  background: var(--dsh-learning-accent);
  box-shadow:
    0 5px 14px -5px rgba(79, 107, 245, 0.65),
    inset 0 1px 0 rgba(255, 255, 255, 0.34);
}

.dsh-learning-brand-name {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.02rem;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: 0.01em;
}

.dsh-learning-focus-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.dsh-learning-focus-text {
  min-width: 0;
}

.dsh-learning-focus-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.04rem;
  font-weight: 650;
  line-height: 1.35;
  letter-spacing: -0.01em;
}

.dsh-learning-focus-sub {
  margin: 2px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.76rem;
  line-height: 1.55;
}

.dsh-learning-topbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 6px 8px;
  min-width: 0;
}

.dsh-learning-topbar-status {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
  line-height: 1.5;
}

.dsh-learning-topbar-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 11px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 550;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-topbar-button:hover:not(:disabled) {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-topbar-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dsh-learning-directory-button {
  border-color: var(--dsh-learning-border-soft);
  background: color-mix(in srgb, var(--dsh-learning-surface) 86%, transparent);
  color: var(--dsh-learning-fg);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.dsh-learning-directory-button:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 38%, var(--dsh-learning-border-soft));
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-directory-button[aria-expanded='true'] {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 38%, var(--dsh-learning-border-soft));
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-refresh-icon-spinning {
  animation: dsh-learning-spin 900ms linear infinite;
}

/* ------------------------------------------------------------------------- */
/* 页面状态与横幅                                                            */
/* ------------------------------------------------------------------------- */

.dsh-learning-banner-stack {
  flex: 0 0 auto;
  width: 100%;
  max-width: 1000px;
  margin: 16px auto 0;
  padding: 0 clamp(18px, 4vw, 40px);
  gap: 8px;
}

.dsh-learning-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px 12px;
  padding: 11px 14px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-left-width: 1px;
  border-radius: 12px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-size: 0.82rem;
  line-height: 1.62;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
}

.dsh-learning-banner-progress {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 24%, var(--dsh-learning-border-soft));
  background: color-mix(in srgb, var(--dsh-learning-brand-1) 5%, var(--dsh-learning-surface));
}

.dsh-learning-banner-info {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 22%, var(--dsh-learning-border-soft));
  background: color-mix(in srgb, var(--dsh-learning-brand-1) 4%, var(--dsh-learning-surface));
}

.dsh-learning-banner-success {
  border-color: color-mix(in srgb, var(--dsh-learning-success) 28%, var(--dsh-learning-border-soft));
  background: color-mix(in srgb, var(--dsh-learning-success) 6%, var(--dsh-learning-surface));
}

.dsh-learning-banner-error {
  border-color: color-mix(in srgb, var(--dsh-learning-danger) 28%, var(--dsh-learning-border-soft));
  background: color-mix(in srgb, var(--dsh-learning-danger) 5%, var(--dsh-learning-surface));
}

.dsh-learning-banner-badge {
  flex: 0 0 auto;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsh-learning-fg) 7%, transparent);
  color: var(--dsh-learning-fg);
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.7;
  white-space: nowrap;
}

.dsh-learning-banner-body {
  flex: 1 1 15rem;
  min-width: 0;
}

.dsh-learning-banner-title {
  margin: 0;
  font-weight: 550;
  overflow-wrap: anywhere;
}

.dsh-learning-banner-actions {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.dsh-learning-banner .dsh-learning-button {
  min-height: 28px;
  padding: 2px 10px;
  border-radius: 8px;
  font-size: 0.76rem;
}

.dsh-learning-banner .dsh-learning-hint {
  margin-top: 3px;
  font-size: 0.78rem;
}

/* ------------------------------------------------------------------------- */
/* 主区域、视图与共用文字                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-main {
  flex: 1 0 auto;
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
  padding: 30px clamp(18px, 4vw, 40px) 60px;
  min-width: 0;
}

.dsh-learning-main-focus {
  max-width: 940px;
  padding-top: 26px;
}

.dsh-learning-view {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  min-width: 0;
}

.dsh-learning-view-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.dsh-learning-view-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: clamp(1.5rem, 2.2vw, 1.8rem);
  font-weight: 650;
  line-height: 1.32;
  letter-spacing: -0.022em;
}

.dsh-learning-view-lead {
  margin: 0;
  max-width: 46rem;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.93rem;
  line-height: 1.75;
}

.dsh-learning-eyebrow {
  margin: 0 0 2px;
  color: var(--dsh-learning-brand);
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.1em;
}

.dsh-learning-section-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: -0.005em;
}

.dsh-learning-subsection-title {
  margin: 12px 0 4px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.05em;
}

.dsh-learning-field-label {
  display: block;
  margin: 0 0 6px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0.04em;
}

.dsh-learning-hint {
  margin: 6px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  line-height: 1.68;
}

.dsh-learning-meta {
  margin: 6px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
  line-height: 1.62;
}

.dsh-learning-error-text {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin: 8px 0 0;
  color: var(--dsh-learning-danger);
  font-size: 0.8rem;
  font-weight: 500;
  line-height: 1.55;
}

.dsh-learning-error-text::before {
  content: '';
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  margin-top: 0.48em;
  border-radius: 999px;
  background: currentColor;
}

.dsh-learning-pre-wrap {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-learning-empty {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.88rem;
  line-height: 1.72;
}

.dsh-learning-empty-small {
  font-size: 0.8rem;
}

.dsh-learning-empty-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 20px 22px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 16px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-empty-card p {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.7;
}

.dsh-learning-inline-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.dsh-learning-editor-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 0;
}

.dsh-learning-editor-head .dsh-learning-section-title {
  font-size: 0.98rem;
  font-weight: 600;
}

.dsh-learning-editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.dsh-learning-count-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  margin-left: 6px;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0;
  vertical-align: middle;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border: 0;
  border-radius: 999px;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
  font-weight: 550;
  line-height: 1.7;
  white-space: nowrap;
}

.dsh-learning-badge-accent {
  border-color: transparent;
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-badge-success {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsh-learning-success) 11%, transparent);
  color: var(--dsh-learning-success);
}

.dsh-learning-badge-warn {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsh-learning-warn) 13%, transparent);
  color: var(--dsh-learning-warn);
}

.dsh-learning-badge-danger {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsh-learning-danger) 10%, transparent);
  color: var(--dsh-learning-danger);
}

.dsh-learning-badge-muted {
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  padding-left: 0;
  padding-right: 0;
}

.dsh-learning-badge-current {
  border-color: transparent;
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-card {
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

/* ------------------------------------------------------------------------- */
/* 按钮与表单控件                                                            */
/* ------------------------------------------------------------------------- */

.dsh-learning-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  max-width: 100%;
  padding: 6px 13px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 10px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 500;
  line-height: 1.4;
  text-align: center;
  overflow-wrap: anywhere;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease,
    box-shadow 140ms ease,
    transform 140ms ease;
}

.dsh-learning-button:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsh-learning-fg) 16%, transparent);
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-button:active:not(:disabled) {
  transform: translateY(1px);
}

.dsh-learning-button:disabled {
  opacity: 0.46;
  cursor: not-allowed;
}

.dsh-learning-button-small {
  min-height: 28px;
  padding: 3px 9px;
  border-radius: 8px;
  font-size: 0.76rem;
}

.dsh-learning-button-quiet {
  border-color: transparent;
  background: transparent;
  box-shadow: none;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-button-quiet:hover:not(:disabled) {
  border-color: transparent;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-button-primary {
  border-color: transparent;
  background: var(--dsh-learning-accent);
  color: #fff;
  font-weight: 600;
  box-shadow: 0 10px 22px -12px var(--dsh-learning-cta-shadow);
}

.dsh-learning-button-primary:hover:not(:disabled) {
  border-color: transparent;
  background: var(--dsh-learning-accent-hover);
  color: #fff;
  filter: brightness(1.06);
  box-shadow: 0 12px 26px -12px var(--dsh-learning-cta-shadow);
}

.dsh-learning-button-primary:disabled {
  background: var(--dsh-learning-accent);
  color: #fff;
}

.dsh-learning-button-danger {
  border-color: color-mix(in srgb, var(--dsh-learning-danger) 32%, transparent);
  background: var(--dsh-learning-danger-soft);
  color: var(--dsh-learning-danger);
  font-weight: 600;
  box-shadow: none;
}

.dsh-learning-button-danger:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsh-learning-danger) 48%, transparent);
  background: color-mix(in srgb, var(--dsh-learning-danger) 14%, transparent);
  color: var(--dsh-learning-danger);
}

.dsh-learning-button[aria-pressed='true'],
.dsh-learning-button[aria-current='page'] {
  border-color: transparent;
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
  font-weight: 600;
  box-shadow: none;
}

.dsh-learning-input,
.dsh-learning-textarea,
.dsh-learning-select {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: 9px 12px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 10px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.86rem;
  line-height: 1.65;
  box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.02);
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease;
}

.dsh-learning-textarea {
  display: block;
  min-height: 76px;
  resize: vertical;
}

.dsh-learning-input::placeholder,
.dsh-learning-textarea::placeholder {
  color: var(--dsh-learning-fg-subtle);
  opacity: 1;
}

.dsh-learning-input:focus-visible,
.dsh-learning-textarea:focus-visible,
.dsh-learning-select:focus-visible {
  outline: none;
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 62%, transparent);
  box-shadow: 0 0 0 3px var(--dsh-learning-brand-ring);
}

.dsh-learning-input:disabled,
.dsh-learning-textarea:disabled,
.dsh-learning-select:disabled {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg-muted);
  cursor: not-allowed;
  opacity: 0.86;
}

.dsh-learning-select {
  cursor: pointer;
}

.dsh-learning-select-small {
  width: auto;
  max-width: 100%;
  padding: 4px 8px;
  font-size: 0.78rem;
}

.dsh-learning-checkbox-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-top: 10px;
  color: var(--dsh-learning-fg);
  font-size: 0.86rem;
  line-height: 1.6;
  cursor: pointer;
}

.dsh-learning-checkbox-row input[type='checkbox'] {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin: 0.24em 0 0;
  accent-color: var(--dsh-learning-brand);
}

.dsh-learning-file-input {
  max-width: 100%;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.74rem;
}

.dsh-learning-notice-warn {
  margin: 8px 0;
  padding: 9px 12px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-warn) 24%, transparent);
  border-left-width: 2px;
  border-radius: 0 10px 10px 0;
  background: var(--dsh-learning-warn-soft);
  color: var(--dsh-learning-fg);
  font-size: 0.82rem;
  line-height: 1.65;
}

/* ------------------------------------------------------------------------- */
/* 首页 hero                                                                 */
/* ------------------------------------------------------------------------- */

.dsh-learning-overview {
  max-width: 760px;
  gap: 0;
  padding-top: 6px;
}

.dsh-learning-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: clamp(26px, 5vh, 46px);
  text-align: center;
  animation: dsh-learning-rise 520ms cubic-bezier(0.22, 0.72, 0.28, 1) both;
}

.dsh-learning-hero-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 5px 13px 5px 11px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-brand-1) 20%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsh-learning-brand-1) 7%, transparent);
  color: var(--dsh-learning-brand-strong);
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.13em;
}

.dsh-learning-hero-dot {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--dsh-learning-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsh-learning-brand-1) 13%, transparent);
}

.dsh-learning-hero-title {
  margin: 22px 0 0;
  color: var(--dsh-learning-fg);
  font-size: clamp(2.15rem, 4vw, 2.85rem);
  font-weight: 650;
  line-height: 1.16;
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.dsh-learning-hero-lead {
  margin: 16px 0 0;
  max-width: 34rem;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.98rem;
  line-height: 1.75;
  text-wrap: balance;
}

.dsh-learning-hero-form-wrap {
  width: 100%;
  max-width: 720px;
  margin: 36px auto 0;
  text-align: left;
}

.dsh-learning-root-form {
  display: flex;
  flex-direction: column;
  gap: 0;
  min-width: 0;
}

.dsh-learning-hero-form {
  position: relative;
  padding: 22px 24px 18px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 22px;
  background: color-mix(in srgb, var(--dsh-learning-surface) 94%, var(--dsh-learning-brand-1) 6%);
  box-shadow:
    0 1px 2px rgba(20, 25, 55, 0.04),
    0 14px 34px -18px rgba(35, 44, 110, 0.28),
    0 40px 80px -48px rgba(79, 107, 245, 0.35);
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease;
}

.dsh-learning-hero-form:has(.dsh-learning-hero-input:focus) {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 55%, transparent);
  box-shadow:
    0 0 0 4px color-mix(in srgb, var(--dsh-learning-brand-1) 12%, transparent),
    0 18px 42px -18px rgba(35, 44, 110, 0.3),
    0 46px 90px -52px rgba(79, 107, 245, 0.42);
}

.dsh-learning-hero-form .dsh-learning-hero-input {
  display: block;
  width: 100%;
  min-height: 92px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font-size: 1.06rem;
  line-height: 1.7;
  box-shadow: none;
  resize: none;
}

.dsh-learning-hero-form .dsh-learning-hero-input:focus-visible {
  outline: none;
  box-shadow: none;
}

.dsh-learning-hero-form .dsh-learning-hero-input::placeholder {
  color: var(--dsh-learning-fg-subtle);
}

.dsh-learning-hero-form .dsh-learning-hero-input:disabled {
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  opacity: 0.72;
}

.dsh-learning-hero-form .dsh-learning-root-error {
  margin-top: 8px;
}

.dsh-learning-hero-form-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-hero-shortcut {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.72rem;
  line-height: 1.6;
  white-space: nowrap;
}

.dsh-learning-hero-shortcut kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 6px;
  background: color-mix(in srgb, var(--dsh-learning-fg) 3%, transparent);
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.68rem;
  font-weight: 500;
  line-height: 1;
  box-shadow: 0 1px 0 var(--dsh-learning-hairline);
}

.dsh-learning-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 18px 0 20px;
  border: 0;
  border-radius: 12px;
  background: var(--dsh-learning-accent);
  color: #fff;
  font: inherit;
  font-size: 0.88rem;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  box-shadow:
    0 10px 22px -10px var(--dsh-learning-cta-shadow),
    inset 0 1px 0 rgba(255, 255, 255, 0.26);
  transition:
    transform 140ms ease,
    box-shadow 140ms ease,
    filter 140ms ease;
}

.dsh-learning-cta:hover:not(:disabled) {
  filter: brightness(1.06);
  transform: translateY(-1px);
  box-shadow:
    0 14px 28px -10px var(--dsh-learning-cta-shadow),
    inset 0 1px 0 rgba(255, 255, 255, 0.26);
}

.dsh-learning-cta:active:not(:disabled) {
  filter: none;
  transform: translateY(0);
}

.dsh-learning-cta:disabled {
  opacity: 0.56;
  cursor: not-allowed;
  box-shadow: none;
}

.dsh-learning-cta[aria-busy='true'] {
  opacity: 0.84;
}

.dsh-learning-cta-icon {
  color: rgba(255, 255, 255, 0.86);
}

.dsh-learning-spinner {
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255, 255, 255, 0.38);
  border-top-color: #fff;
  border-radius: 50%;
  animation: dsh-learning-spin 800ms linear infinite;
}

.dsh-learning-root-form-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}

.dsh-learning-compact-root-input {
  min-height: 70px;
  font-size: 0.84rem;
  line-height: 1.65;
}

.dsh-learning-root-submit {
  min-height: 32px;
  padding: 5px 12px;
  border-radius: 9px;
  font-size: 0.78rem;
}

/* 首页次级内容 */
.dsh-learning-home-secondary {
  max-width: 700px;
  margin: 44px auto 0;
  width: 100%;
}

.dsh-learning-home-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.dsh-learning-home-kicker {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.1em;
}

.dsh-learning-home-all {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  margin-right: -6px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.74rem;
  line-height: 1.6;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-home-all:hover {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-home-tree-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-home-tree {
  display: flex;
  align-items: center;
  gap: 14px;
  width: calc(100% + 24px);
  margin: 0 -12px;
  padding: 12px;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-home-tree:hover {
  background: color-mix(in srgb, var(--dsh-learning-fg) 4%, transparent);
}

.dsh-learning-home-tree-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.dsh-learning-home-tree-question {
  color: var(--dsh-learning-fg);
  font-size: 0.9rem;
  font-weight: 550;
  line-height: 1.55;
  letter-spacing: -0.005em;
}

.dsh-learning-home-tree:hover .dsh-learning-home-tree-question {
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-home-tree-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.71rem;
  line-height: 1.6;
}

.dsh-learning-home-tree-meta span + span::before {
  content: '·';
  margin: 0 7px;
  color: var(--dsh-learning-fg-subtle);
  opacity: 0.7;
}

.dsh-learning-home-tree-arrow {
  flex: 0 0 auto;
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  color: var(--dsh-learning-fg-subtle);
  background: transparent;
  transition:
    color 140ms ease,
    background-color 140ms ease,
    transform 140ms ease;
}

.dsh-learning-home-tree:hover .dsh-learning-home-tree-arrow {
  color: var(--dsh-learning-brand-strong);
  background: var(--dsh-learning-brand-soft);
  transform: translateX(2px);
}

.dsh-learning-home-quick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 24px;
}

.dsh-learning-home-quick-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px 6px 14px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 999px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.78rem;
  line-height: 1.6;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-home-quick-item strong {
  color: var(--dsh-learning-brand-strong);
  font-size: 0.86rem;
  font-weight: 600;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-home-quick-item:hover {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 32%, var(--dsh-learning-border-soft));
  background: var(--dsh-learning-brand-softer);
  color: var(--dsh-learning-fg);
}

.dsh-learning-home-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  margin: 14px 0 0;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.71rem;
  line-height: 1.7;
}

.dsh-learning-home-meta strong {
  color: var(--dsh-learning-fg-muted);
  font-weight: 550;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-home-empty {
  max-width: 700px;
  margin: 42px auto 0;
  text-align: center;
}

.dsh-learning-home-empty p {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.86rem;
  line-height: 1.75;
}

.dsh-learning-home-empty .dsh-learning-home-meta {
  justify-content: center;
  margin-top: 14px;
}

/* ------------------------------------------------------------------------- */
/* 学习目录抽屉                                                              */
/* ------------------------------------------------------------------------- */

.dsh-learning-drawer-layer {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  justify-content: flex-end;
}

.dsh-learning-drawer-layer[hidden] {
  display: none;
}

.dsh-learning-drawer-scrim {
  flex: 1 1 auto;
  min-width: 0;
  background: rgba(13, 17, 36, 0.34);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  animation: dsh-learning-fade 220ms ease both;
}

body[data-ds-dark-theme] .dsh-learning-drawer-scrim {
  background: rgba(0, 0, 0, 0.56);
}

.dsh-learning-drawer {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 0 0 auto;
  width: min(400px, 100vw);
  height: 100%;
  max-height: 100%;
  min-width: 0;
  overflow: hidden;
  border-left: 1px solid var(--dsh-learning-border-soft);
  border-radius: 22px 0 0 22px;
  background: var(--dsh-learning-surface);
  box-shadow: var(--dsh-learning-drawer-shadow);
  animation: dsh-learning-drawer-in 260ms cubic-bezier(0.22, 0.8, 0.28, 1) both;
}

.dsh-learning-drawer:focus {
  outline: none;
}

body[data-ds-dark-theme] .dsh-learning-drawer {
  background: color-mix(in srgb, var(--dsh-learning-surface) 96%, #000);
}

.dsh-learning-drawer-head {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 22px 20px 16px 24px;
  border-bottom: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-drawer-kicker {
  margin: 0;
  color: var(--dsh-learning-brand);
  font-size: 0.68rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.16em;
}

.dsh-learning-drawer-title {
  margin: 3px 0 0;
  color: var(--dsh-learning-fg);
  font-size: 1.35rem;
  font-weight: 650;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

.dsh-learning-drawer-close {
  flex: 0 0 auto;
  display: inline-grid;
  place-items: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-drawer-close:hover {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-drawer-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 18px 28px 22px;
  overscroll-behavior: contain;
}

/* 目录内容 */
.dsh-learning-nav {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.dsh-learning-nav-top {
  display: block;
}

.dsh-learning-nav-home {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.88rem;
  font-weight: 550;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-nav-home-icon {
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-nav-home:hover {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-home[aria-current='page'] {
  border-color: transparent;
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
  font-weight: 600;
}

.dsh-learning-nav-home[aria-current='page'] .dsh-learning-nav-home-icon {
  color: var(--dsh-learning-brand);
}

.dsh-learning-nav-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding-top: 18px;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-nav-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.dsh-learning-nav-heading {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.1em;
}

.dsh-learning-tree-count-hint {
  margin: 0;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.7rem;
  line-height: 1.6;
  white-space: nowrap;
}

.dsh-learning-nav-ask {
  gap: 9px;
}

.dsh-learning-nav-counts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.dsh-learning-nav-count {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 13px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 13px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 500;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-nav-count strong {
  color: var(--dsh-learning-fg);
  font-size: 1.15rem;
  font-weight: 600;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-nav-count:hover {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 30%, var(--dsh-learning-border-soft));
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-count[aria-current='page'] {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 40%, transparent);
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-nav-count[aria-current='page'] strong {
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-filter {
  position: relative;
  display: block;
  margin: 0;
}

.dsh-learning-filter::after {
  content: '';
  position: absolute;
  top: 50%;
  right: 13px;
  width: 6px;
  height: 6px;
  margin-top: -5px;
  border-right: 1.5px solid var(--dsh-learning-fg-muted);
  border-bottom: 1.5px solid var(--dsh-learning-fg-muted);
  transform: rotate(45deg);
  pointer-events: none;
}

.dsh-learning-filter .dsh-learning-select {
  width: 100%;
  height: 38px;
  padding: 0 34px 0 12px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 10px;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
  font-size: 0.8rem;
  line-height: 1.6;
  box-shadow: none;
  appearance: none;
  -webkit-appearance: none;
}

.dsh-learning-filter .dsh-learning-select:hover {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 28%, var(--dsh-learning-border-soft));
  background: var(--dsh-learning-soft-2);
}

.dsh-learning-nav-tree-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-nav-tree-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 10px 10px 8px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  transition: background-color 140ms ease;
}

.dsh-learning-nav-tree-item:hover {
  background: var(--dsh-learning-soft);
}

.dsh-learning-nav-tree-item-current,
.dsh-learning-nav-tree-item-current:hover {
  background: var(--dsh-learning-brand-soft);
}

.dsh-learning-nav-tree-open {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.86rem;
  font-weight: 550;
  line-height: 1.55;
  text-align: left;
  cursor: pointer;
}

.dsh-learning-nav-tree-open:hover {
  color: var(--dsh-learning-brand-strong);
  text-decoration: none;
}

.dsh-learning-nav-tree-item-current .dsh-learning-nav-tree-open {
  color: var(--dsh-learning-brand-strong);
  font-weight: 600;
}

.dsh-learning-nav-tree-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2px 8px;
}

.dsh-learning-nav-tree-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
  margin: 0;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.7rem;
  line-height: 1.6;
}

.dsh-learning-nav-tree-counts strong {
  color: var(--dsh-learning-fg-muted);
  font-weight: 550;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-nav-tree-topic {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
}

.dsh-learning-nav-tree-topic::after {
  content: '';
  position: absolute;
  top: 50%;
  right: 2px;
  width: 5px;
  height: 5px;
  margin-top: -4px;
  border-right: 1.4px solid var(--dsh-learning-fg-muted);
  border-bottom: 1.4px solid var(--dsh-learning-fg-muted);
  transform: rotate(45deg);
  pointer-events: none;
}

.dsh-learning-nav-tree-topic .dsh-learning-select {
  width: auto;
  max-width: 100%;
  height: auto;
  padding: 0 14px 0 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.7rem;
  line-height: 1.6;
  box-shadow: none;
  appearance: none;
  -webkit-appearance: none;
}

.dsh-learning-nav-tree-topic .dsh-learning-select:hover {
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-tree-list .dsh-learning-empty {
  padding: 8px 2px;
}

.dsh-learning-nav-details {
  padding: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-nav-details > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 13px 2px;
  list-style: none;
  cursor: pointer;
  color: var(--dsh-learning-fg);
  font-size: 0.82rem;
  font-weight: 550;
  line-height: 1.6;
}

.dsh-learning-nav-details > summary::-webkit-details-marker {
  display: none;
}

.dsh-learning-nav-details > summary::after {
  content: '';
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  margin: 0 4px 2px 0;
  border-right: 1.5px solid var(--dsh-learning-fg-muted);
  border-bottom: 1.5px solid var(--dsh-learning-fg-muted);
  transform: rotate(45deg);
  transition: transform 140ms ease;
}

.dsh-learning-nav-details[open] > summary {
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-nav-details[open] > summary::after {
  border-color: var(--dsh-learning-brand);
  transform: translateY(2px) rotate(-135deg);
}

.dsh-learning-nav-details-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 2px 0 16px;
}

.dsh-learning-nav-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dsh-learning-data-actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  margin-top: 0;
  padding-top: 12px;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-data-actions .dsh-learning-field-label {
  margin: 2px 0 0;
}

.dsh-learning-data-actions .dsh-learning-file-input {
  font-size: 0.72rem;
}

/* 分类管理 */
.dsh-learning-topic-manager {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.dsh-learning-topic-create,
.dsh-learning-topic-rename {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dsh-learning-topic-create .dsh-learning-input,
.dsh-learning-topic-rename .dsh-learning-input {
  flex: 1 1 7rem;
  width: auto;
}

.dsh-learning-topic-create .dsh-learning-input,
.dsh-learning-topic-rename .dsh-learning-input {
  font-size: 0.82rem;
}

.dsh-learning-topic-list {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-topic-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 8px 2px;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-topic-item:first-child {
  border-top: 0;
}

.dsh-learning-topic-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.dsh-learning-topic-name {
  flex: 1 1 5rem;
  min-width: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.84rem;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.dsh-learning-topic-row .dsh-learning-button-small {
  border-color: transparent;
  background: transparent;
  box-shadow: none;
  color: var(--dsh-learning-fg-muted);
  padding: 3px 7px;
}

.dsh-learning-topic-row .dsh-learning-button-small:hover:not(:disabled) {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-delete-confirm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-danger) 26%, transparent);
  border-radius: 10px;
  background: var(--dsh-learning-danger-soft);
  font-size: 0.78rem;
  line-height: 1.65;
}

.dsh-learning-delete-confirm p {
  margin: 0;
}

/* ------------------------------------------------------------------------- */
/* 节点工作区                                                                */
/* ------------------------------------------------------------------------- */

.dsh-learning-node-view {
  display: block;
  max-width: 860px;
  margin: 0 auto;
}

.dsh-learning-node-main {
  display: flex;
  flex-direction: column;
  gap: 22px;
  min-width: 0;
}

.dsh-learning-node-head {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 6px 0 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.dsh-learning-node-path {
  min-width: 0;
}

.dsh-learning-path-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
  line-height: 1.65;
}

.dsh-learning-path-item {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 2px 7px;
  border-radius: 6px;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-path-sep {
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.86em;
}

.dsh-learning-path-question {
  overflow-wrap: anywhere;
}

.dsh-learning-path-item-current {
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
  font-weight: 600;
}

.dsh-learning-current-question {
  min-width: 0;
}

.dsh-learning-node-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: clamp(1.55rem, 2.5vw, 1.9rem);
  font-weight: 650;
  line-height: 1.34;
  letter-spacing: -0.022em;
  overflow-wrap: anywhere;
}

.dsh-learning-node-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
}

.dsh-learning-node-badges .dsh-learning-badge {
  padding: 3px 10px;
  font-size: 0.72rem;
  line-height: 1.7;
}

.dsh-learning-node-badges [data-testid='node-understanding-badge']::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.85;
}

.dsh-learning-node-badges [data-understanding='answered'] {
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-node-badges [data-understanding='understood'] {
  background: color-mix(in srgb, var(--dsh-learning-success) 11%, transparent);
  color: var(--dsh-learning-success);
}

.dsh-learning-node-badges [data-understanding='not_understood'] {
  background: color-mix(in srgb, var(--dsh-learning-danger) 10%, transparent);
  color: var(--dsh-learning-danger);
}

.dsh-learning-node-badges [data-understanding='deferred'] {
  background: color-mix(in srgb, var(--dsh-learning-warn) 13%, transparent);
  color: var(--dsh-learning-warn);
}

.dsh-learning-node-badges .dsh-learning-badge-muted {
  padding-left: 0;
  padding-right: 0;
  background: transparent;
}

.dsh-learning-node-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  min-width: 0;
  padding-top: 14px;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-understanding {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  min-width: 0;
}

.dsh-learning-understanding-label {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: 0.04em;
}

.dsh-learning-understanding-options {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 3px;
  border-radius: 11px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-understanding-option {
  min-height: 30px;
  padding: 4px 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  font-weight: 500;
  line-height: 1.4;
  box-shadow: none;
}

.dsh-learning-understanding-option:hover:not(:disabled) {
  border-color: transparent;
  background: color-mix(in srgb, var(--dsh-learning-fg) 5%, transparent);
  color: var(--dsh-learning-fg);
}

.dsh-learning-understanding-option[aria-pressed='true'] {
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-brand-strong);
  font-weight: 600;
  box-shadow:
    0 1px 2px rgba(15, 23, 42, 0.08),
    0 0 0 1px color-mix(in srgb, var(--dsh-learning-brand-1) 16%, transparent);
}

.dsh-learning-understanding .dsh-learning-hint {
  flex-basis: 100%;
  margin-top: 0;
}

.dsh-learning-node-actions-nav {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dsh-learning-node-source {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px 16px 14px 18px;
  border: 0;
  border-left: 2px solid color-mix(in srgb, var(--dsh-learning-brand-1) 55%, transparent);
  border-radius: 4px 14px 14px 4px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-anchor-block {
  min-width: 0;
}

.dsh-learning-anchor-quote {
  margin: 4px 0 6px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font-size: 0.92rem;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dsh-learning-anchor-block .dsh-learning-meta {
  margin-top: 0;
}

.dsh-learning-anchor-context {
  margin: 6px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  line-height: 1.65;
}

.dsh-learning-anchor-context mark {
  padding: 0 2px;
  border-radius: 3px;
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-source-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
}

.dsh-learning-source-parent {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
  line-height: 1.6;
}

.dsh-learning-source-parent span {
  color: var(--dsh-learning-fg);
  font-weight: 550;
}

.dsh-learning-node-source .dsh-learning-button-quiet {
  padding-right: 0;
  padding-left: 0;
}

/* 完整学习脉络 */
.dsh-learning-full-tree {
  min-width: 0;
  padding: 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-bottom: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-full-tree > summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 13px 2px;
  list-style: none;
  cursor: pointer;
  color: var(--dsh-learning-fg);
  font-size: 0.82rem;
  font-weight: 550;
  line-height: 1.6;
}

.dsh-learning-full-tree > summary::-webkit-details-marker {
  display: none;
}

.dsh-learning-full-tree > summary::after {
  content: '';
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  margin: 0 3px 2px 0;
  border-right: 1.5px solid var(--dsh-learning-fg-muted);
  border-bottom: 1.5px solid var(--dsh-learning-fg-muted);
  transform: rotate(45deg);
  transition: transform 140ms ease;
}

.dsh-learning-full-tree[open] > summary {
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-full-tree[open] > summary::after {
  border-color: var(--dsh-learning-brand);
  transform: translateY(2px) rotate(-135deg);
}

.dsh-learning-full-tree-title {
  color: inherit;
  font-size: 0.82rem;
  font-weight: 550;
  line-height: 1.6;
  letter-spacing: 0;
}

.dsh-learning-full-tree-count {
  margin-left: auto;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.72rem;
  font-weight: 400;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-tree-root,
.dsh-learning-tree-children {
  margin: 4px 0 0;
  padding: 0 0 0 12px;
  list-style: none;
}

.dsh-learning-tree-root {
  padding-left: 0;
}

.dsh-learning-full-tree[open] > .dsh-learning-tree-root {
  margin-top: 2px;
  margin-bottom: 12px;
  padding: 10px 12px 12px;
  border-radius: 14px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-tree-children {
  margin-top: 2px;
  margin-left: 7px;
  padding-left: 10px;
  border-left: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-tree-node {
  margin: 1px 0;
  min-width: 0;
}

.dsh-learning-tree-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 6px;
  min-width: 0;
  padding: 4px 6px;
  border: 0;
  border-radius: 8px;
}

.dsh-learning-tree-row-on-path {
  background: color-mix(in srgb, var(--dsh-learning-brand-1) 5%, transparent);
}

.dsh-learning-tree-row-current {
  background: var(--dsh-learning-brand-soft);
}

.dsh-learning-tree-toggle {
  flex: 0 0 auto;
  min-width: 54px;
  padding: 1px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsh-learning-fg-subtle);
  font: inherit;
  font-size: 0.7rem;
  line-height: 1.6;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}

.dsh-learning-tree-toggle:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsh-learning-fg) 6%, transparent);
  color: var(--dsh-learning-fg);
}

.dsh-learning-tree-toggle:disabled {
  opacity: 1;
  color: var(--dsh-learning-fg-subtle);
  cursor: default;
}

.dsh-learning-tree-toggle-spacer {
  display: inline-block;
  flex: 0 0 auto;
  min-width: 54px;
}

.dsh-learning-tree-open {
  flex: 1 1 8rem;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 500;
  line-height: 1.6;
  text-align: left;
  cursor: pointer;
  overflow-wrap: anywhere;
}

.dsh-learning-tree-row-on-path .dsh-learning-tree-open {
  color: var(--dsh-learning-fg);
}

.dsh-learning-tree-open:hover {
  color: var(--dsh-learning-brand-strong);
  text-decoration: none;
}

.dsh-learning-tree-row-current .dsh-learning-tree-open {
  color: var(--dsh-learning-brand-strong);
  font-weight: 600;
}

/* 回答区 */
.dsh-learning-answer-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  padding: 22px 0 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-answer-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}

.dsh-learning-answer-head .dsh-learning-section-title {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.8;
  letter-spacing: 0.1em;
}

.dsh-learning-answer-head .dsh-learning-meta {
  margin: 0;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.7rem;
}

.dsh-learning-answer-head .dsh-learning-button {
  margin-left: auto;
}

.dsh-learning-answer-markdown {
  min-width: 0;
  max-width: 100%;
}

.dsh-learning-answer-markdown .dsh-learning-markdown {
  color: var(--dsh-learning-fg);
  font-size: 0.98rem;
  line-height: 1.82;
}

.dsh-learning-answer-tools {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-toolbar-row {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 4px;
  margin: 0 -6px;
}

.dsh-learning-toolbar-row .dsh-learning-button {
  min-height: 30px;
  padding: 4px 10px;
  border-color: transparent;
  background: transparent;
  box-shadow: none;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
}

.dsh-learning-toolbar-row .dsh-learning-button:hover:not(:disabled) {
  border-color: transparent;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-toolbar-row .dsh-learning-button:first-child {
  color: var(--dsh-learning-brand-strong);
  font-weight: 600;
}

.dsh-learning-toolbar-row .dsh-learning-button:first-child:hover:not(:disabled) {
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-answer-tools .dsh-learning-hint {
  margin: 0;
  font-size: 0.74rem;
}

.dsh-learning-concepts {
  display: flex;
  flex-direction: column;
  gap: 7px;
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
  padding: 5px 12px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 999px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 500;
  line-height: 1.5;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-concept:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 45%, transparent);
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-concept:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dsh-learning-followup-pending {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-brand-1) 20%, transparent);
  border-radius: 12px;
  background: var(--dsh-learning-brand-softer);
  font-size: 0.84rem;
}

.dsh-learning-followup-pending p {
  margin: 0;
}

.dsh-learning-followup-editor,
.dsh-learning-draft,
.dsh-learning-retell {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 20px 22px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 18px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 12px 34px -24px rgba(20, 27, 70, 0.35);
}

.dsh-learning-followup-editor {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 28%, var(--dsh-learning-border-soft));
  background: var(--dsh-learning-surface);
}

.dsh-learning-followup-editor .dsh-learning-anchor-block {
  margin-bottom: 2px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-followup-editor .dsh-learning-anchor-quote {
  font-size: 0.86rem;
}

.dsh-learning-suggestions {
  min-width: 0;
  margin: 2px 0 0;
  padding: 10px 12px 12px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 12px;
}

.dsh-learning-suggestions legend {
  padding: 0 6px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.dsh-learning-suggestions ul {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-suggestion {
  display: block;
  width: 100%;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.82rem;
  line-height: 1.55;
  text-align: left;
  cursor: pointer;
}

.dsh-learning-suggestion:hover:not(:disabled) {
  border-color: transparent;
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

.dsh-learning-suggestion:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dsh-learning-answer-diagrams {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.dsh-learning-answer-diagram {
  min-width: 0;
  max-width: 100%;
}

.dsh-learning-answer-diagrams .dsh-learning-diagram-scroll,
.dsh-learning-review-diagrams .dsh-learning-diagram-scroll {
  border-color: var(--dsh-learning-hairline);
  border-radius: 14px;
}

.dsh-learning-answer-diagrams .dsh-learning-diagram-toggle,
.dsh-learning-review-diagrams .dsh-learning-diagram-toggle {
  padding: 4px 11px;
  border-color: var(--dsh-learning-border-soft);
  border-radius: 9px;
  font-size: 0.76rem;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.dsh-learning-answer-diagrams .dsh-learning-diagram-toggle:hover,
.dsh-learning-review-diagrams .dsh-learning-diagram-toggle:hover {
  background: var(--dsh-learning-soft);
}

.dsh-learning-answer-diagrams .dsh-learning-diagram-alt,
.dsh-learning-review-diagrams .dsh-learning-diagram-alt {
  border-top-color: var(--dsh-learning-hairline);
}

.dsh-learning-diagram-notice {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-warn) 24%, transparent);
  border-left-width: 2px;
  border-radius: 0 12px 12px 0;
  background: color-mix(in srgb, var(--dsh-learning-warn) 7%, var(--dsh-learning-surface));
  font-size: 0.82rem;
  line-height: 1.65;
}

.dsh-learning-diagram-notice p {
  margin: 0;
}

.dsh-learning-history {
  min-width: 0;
  padding-top: 12px;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-history-summary {
  cursor: pointer;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8rem;
  font-weight: 550;
  line-height: 1.7;
}

.dsh-learning-history-summary:hover {
  color: var(--dsh-learning-fg);
}

.dsh-learning-history-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-history-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 12px 14px;
  border: 0;
  border-left: 2px solid var(--dsh-learning-hairline);
  border-radius: 0 10px 10px 0;
  background: transparent;
}

.dsh-learning-history-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
}

.dsh-learning-history-markdown {
  min-width: 0;
  padding-top: 2px;
}

.dsh-learning-supplements {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 16px 0 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-supplement-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-supplement {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-supplement-text {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.7;
}

/* 复述 */
.dsh-learning-retell-hidden {
  max-width: 820px;
}

.dsh-learning-retell-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.25rem;
  font-weight: 650;
  line-height: 1.45;
}

.dsh-learning-retell-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  margin-top: 6px;
}

.dsh-learning-retell .dsh-learning-context-block {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-retell-evaluation {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 2px;
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 12px;
  background: var(--dsh-learning-soft);
  font-size: 0.86rem;
  line-height: 1.7;
}

.dsh-learning-retell-evaluation p {
  margin: 0;
}

.dsh-learning-retell-verdict-row,
.dsh-learning-retell-basis {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.dsh-learning-retell-verdict-row .dsh-learning-field-label,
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

.dsh-learning-retell-result {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 28%, var(--dsh-learning-border-soft));
}

.dsh-learning-retell-record {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 18px 0 0;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-retell-record .dsh-learning-context-block {
  min-width: 0;
}

.dsh-learning-retell-record .dsh-learning-context-block p {
  margin: 2px 0 0;
}

/* ------------------------------------------------------------------------- */
/* 未解问题                                                                  */
/* ------------------------------------------------------------------------- */

.dsh-learning-unresolved-list {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: hidden;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 16px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
}

.dsh-learning-unresolved-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 18px 20px;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-unresolved-item:first-child {
  border-top: 0;
}

.dsh-learning-unresolved-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
}

.dsh-learning-unresolved-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.02rem;
  font-weight: 600;
  line-height: 1.55;
  letter-spacing: -0.005em;
}

.dsh-learning-unresolved-item .dsh-learning-inline-row {
  margin-top: 6px;
}

.dsh-learning-unresolved-item .dsh-learning-button-primary {
  min-height: 30px;
  margin-left: -9px;
  padding: 4px 9px;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-brand-strong);
  box-shadow: none;
  font-weight: 600;
}

.dsh-learning-unresolved-item .dsh-learning-button-primary:hover:not(:disabled) {
  border: 0;
  background: var(--dsh-learning-brand-soft);
  color: var(--dsh-learning-brand-strong);
}

/* ------------------------------------------------------------------------- */
/* 复习页与复习会话                                                        */
/* ------------------------------------------------------------------------- */

.dsh-learning-review-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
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
  flex: 1 1 16rem;
  margin: 0;
  text-align: right;
  font-size: 0.74rem;
}

.dsh-learning-due-list,
.dsh-learning-review-queue {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 16px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
}

.dsh-learning-due-item,
.dsh-learning-queue-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  padding: 16px 18px;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
}

.dsh-learning-due-item:first-child,
.dsh-learning-queue-item:first-child {
  border-top: 0;
}

.dsh-learning-due-open {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.94rem;
  font-weight: 550;
  line-height: 1.6;
  text-align: left;
  cursor: pointer;
  overflow-wrap: anywhere;
}

.dsh-learning-due-open:hover {
  color: var(--dsh-learning-brand-strong);
  text-decoration: none;
}

.dsh-learning-queue-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.92rem;
  font-weight: 550;
  line-height: 1.6;
}

.dsh-learning-review-records {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--dsh-learning-hairline);
  font-size: 0.8rem;
}

.dsh-learning-review-records-summary {
  cursor: pointer;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  font-weight: 550;
  line-height: 1.7;
}

.dsh-learning-review-records-summary:hover {
  color: var(--dsh-learning-fg);
}

.dsh-learning-review-record-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-review-record {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px 9px;
  padding: 6px 9px;
  border: 0;
  border-radius: 8px;
  background: var(--dsh-learning-soft);
  font-size: 0.74rem;
  line-height: 1.6;
}

.dsh-learning-review-record .dsh-learning-meta {
  margin: 0;
  font-size: 0.72rem;
}

.dsh-learning-review-blind {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 20px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 16px;
  background: var(--dsh-learning-surface);
}

.dsh-learning-review-blind p {
  margin: 0;
}

.dsh-learning-review-session {
  gap: 16px;
}

.dsh-learning-review-session .dsh-learning-view-head {
  gap: 8px;
}

.dsh-learning-review-question {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: clamp(1.45rem, 2.4vw, 1.75rem);
  font-weight: 650;
  line-height: 1.36;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.dsh-learning-review-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 22px 24px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 20px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 18px 48px -36px rgba(24, 31, 70, 0.45);
}

.dsh-learning-review-form .dsh-learning-textarea {
  min-height: 150px;
}

.dsh-learning-review-feedback {
  display: flex;
  flex-direction: column;
  gap: 0;
  min-width: 0;
  margin-top: 8px;
}

.dsh-learning-review-feedback > .dsh-learning-card {
  padding: 18px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.dsh-learning-review-feedback > .dsh-learning-card + .dsh-learning-card {
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-review-feedback > .dsh-learning-review-own-answer {
  margin-bottom: 16px;
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-review-own-answer p {
  margin: 6px 0 0;
}

.dsh-learning-review-diagrams {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 18px 0;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-review-source {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.dsh-learning-review-source p {
  margin: 0;
}

.dsh-learning-review-source .dsh-learning-button {
  margin-top: 6px;
}

.dsh-learning-rating {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  margin-top: 8px;
  padding: 20px 22px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 18px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 16px 44px -34px rgba(24, 31, 70, 0.4);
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
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}

.dsh-learning-rating-option {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding: 11px 12px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 12px;
  background: var(--dsh-learning-surface);
  cursor: pointer;
  line-height: 1.5;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    box-shadow 140ms ease;
}

.dsh-learning-rating-option:hover {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 35%, var(--dsh-learning-border-soft));
}

.dsh-learning-rating-option:has(input:checked) {
  border-color: color-mix(in srgb, var(--dsh-learning-brand-1) 55%, transparent);
  background: var(--dsh-learning-brand-soft);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsh-learning-brand-1) 8%, transparent);
}

.dsh-learning-rating-option input[type='radio'] {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--dsh-learning-brand);
}

.dsh-learning-rating-label {
  color: var(--dsh-learning-fg);
  font-size: 0.82rem;
  font-weight: 600;
}

.dsh-learning-rating-hint {
  flex-basis: 100%;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
  line-height: 1.55;
}

.dsh-learning-rating-fieldset:disabled .dsh-learning-rating-option {
  cursor: not-allowed;
  opacity: 0.7;
}

/* ------------------------------------------------------------------------- */
/* 盲测                                                                      */
/* ------------------------------------------------------------------------- */

.dsh-learning-selection-count {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  margin: 0;
  padding: 6px 12px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 999px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-size: 0.78rem;
  font-weight: 550;
  line-height: 1.6;
}

.dsh-learning-blind-candidates {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 16px;
  background: var(--dsh-learning-surface);
}

.dsh-learning-blind-candidate {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
  transition: background-color 140ms ease;
}

.dsh-learning-blind-candidate:first-child {
  border-top: 0;
}

.dsh-learning-blind-candidate:hover {
  background: color-mix(in srgb, var(--dsh-learning-fg) 2%, transparent);
}

.dsh-learning-blind-candidate-selected,
.dsh-learning-blind-candidate-selected:hover {
  background: var(--dsh-learning-brand-soft);
}

.dsh-learning-blind-candidate .dsh-learning-checkbox-row {
  align-items: flex-start;
  margin-top: 0;
}

.dsh-learning-blind-question {
  color: var(--dsh-learning-fg);
  font-size: 0.92rem;
  font-weight: 550;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.dsh-learning-blind-select-actions {
  margin-top: 6px;
}

.dsh-learning-blind-select-bar {
  position: sticky;
  bottom: 0;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  min-width: 0;
  margin-top: 4px;
  padding: 10px 0 8px;
  border-top: 1px solid var(--dsh-learning-hairline);
  background: var(--dsh-learning-page-bg);
}

.dsh-learning-blind-select-status {
  display: flex;
  flex: 1 1 220px;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.dsh-learning-blind-select-status .dsh-learning-hint {
  margin: 0;
}

.dsh-learning-blind-select-bar .dsh-learning-blind-select-actions {
  flex: 0 1 auto;
  margin-top: 0;
}

.dsh-learning-blind-focus {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 740px;
  min-width: 0;
  margin: 12px auto 0;
  padding: clamp(24px, 4vw, 40px) clamp(20px, 4vw, 44px);
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 24px;
  background: color-mix(in srgb, var(--dsh-learning-surface) 94%, var(--dsh-learning-brand-1) 6%);
  box-shadow: 0 24px 70px -50px rgba(24, 31, 70, 0.55);
}

.dsh-learning-blind-focus .dsh-learning-eyebrow {
  color: var(--dsh-learning-brand);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
}

.dsh-learning-blind-progress {
  align-self: flex-start;
  margin: 0 0 2px;
  padding: 4px 11px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 999px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
  font-weight: 550;
  line-height: 1.6;
}

.dsh-learning-blind-focus .dsh-learning-blind-question {
  margin: 4px 0 0;
  font-size: clamp(1.45rem, 2.6vw, 1.85rem);
  font-weight: 650;
  line-height: 1.4;
  letter-spacing: -0.02em;
}

.dsh-learning-blind-answer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 14px;
}

.dsh-learning-blind-answer {
  flex: 1 1 10rem;
  min-height: 48px;
  border-radius: 12px;
  font-size: 0.94rem;
  font-weight: 600;
}

.dsh-learning-blind-result-content {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.dsh-learning-blind-score-card {
  padding: 22px 24px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-brand-1) 18%, var(--dsh-learning-border-soft));
  border-radius: 20px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 18px 50px -42px rgba(24, 31, 70, 0.5);
}

.dsh-learning-blind-score {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.9rem;
  line-height: 1.5;
}

.dsh-learning-blind-score strong {
  color: var(--dsh-learning-brand-strong);
  font-size: 2.1rem;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-blind-score-card .dsh-learning-hint {
  margin-top: 8px;
}

.dsh-learning-blind-wrong-list {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 8px 0 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 14px;
  background: var(--dsh-learning-surface);
}

.dsh-learning-blind-wrong-item {
  padding: 13px 16px;
  border: 0;
  border-top: 1px solid var(--dsh-learning-hairline);
  border-radius: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font-size: 0.88rem;
  line-height: 1.65;
}

.dsh-learning-blind-wrong-item:first-child {
  border-top: 0;
}

/* ------------------------------------------------------------------------- */
/* 导入确认弹窗                                                              */
/* ------------------------------------------------------------------------- */

.dsh-learning-dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  overflow-y: auto;
  background: rgba(13, 17, 36, 0.42);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

body[data-ds-dark-theme] .dsh-learning-dialog-overlay {
  background: rgba(0, 0, 0, 0.58);
}

.dsh-learning-dialog {
  width: 100%;
  max-width: 600px;
  max-height: calc(100vh - 48px);
  min-width: 0;
  overflow-y: auto;
  padding: 26px 28px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 22px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  box-shadow: 0 32px 90px -24px rgba(10, 15, 40, 0.5);
}

.dsh-learning-dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.dsh-learning-dialog-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 1.32rem;
  font-weight: 650;
  line-height: 1.35;
  letter-spacing: -0.015em;
}

.dsh-learning-dialog-close {
  flex: 0 0 auto;
  display: inline-grid;
  place-items: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 1.2rem;
  line-height: 1;
  cursor: pointer;
}

.dsh-learning-dialog-close:hover:not(:disabled) {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-dialog-warning {
  margin: 14px 0 0;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-warn) 24%, transparent);
  border-left-width: 2px;
  border-radius: 0 12px 12px 0;
  background: color-mix(in srgb, var(--dsh-learning-warn) 7%, var(--dsh-learning-surface));
  color: var(--dsh-learning-fg);
  font-size: 0.82rem;
  line-height: 1.7;
}

.dsh-learning-dialog-notice {
  margin: 10px 0 0;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-danger) 26%, transparent);
  border-radius: 10px;
  background: var(--dsh-learning-danger-soft);
  font-size: 0.82rem;
  line-height: 1.65;
}

.dsh-learning-dialog-note {
  margin: 8px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
  line-height: 1.65;
}

.dsh-learning-dialog-summary {
  min-width: 0;
  margin-top: 14px;
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 14px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-dialog-summary h3 {
  margin: 0 0 8px;
  font-size: 0.86rem;
  font-weight: 600;
}

.dsh-learning-dialog-file {
  margin: 10px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.82rem;
  line-height: 1.6;
}

.dsh-learning-dialog-file strong {
  color: var(--dsh-learning-fg);
  font-weight: 550;
}

.dsh-learning-dialog-digest {
  margin: 4px 0 10px;
  color: var(--dsh-learning-fg);
  font-size: 0.84rem;
  line-height: 1.65;
}

.dsh-learning-summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
  gap: 8px 14px;
  margin: 0;
}

.dsh-learning-summary-grid > div {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}

.dsh-learning-summary-grid dt {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.68rem;
  line-height: 1.5;
  letter-spacing: 0.03em;
}

.dsh-learning-summary-grid dd {
  margin: 1px 0 0;
  color: var(--dsh-learning-fg);
  font-size: 0.94rem;
  font-weight: 600;
  line-height: 1.4;
}

.dsh-learning-dialog-error {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsh-learning-danger) 28%, transparent);
  border-radius: 10px;
  background: var(--dsh-learning-danger-soft);
  font-size: 0.82rem;
  line-height: 1.65;
}

.dsh-learning-dialog-error p {
  margin: 0;
}

.dsh-learning-dialog-progress {
  margin: 12px 0 0;
  color: var(--dsh-learning-fg);
  font-size: 0.82rem;
  font-weight: 550;
}

.dsh-learning-dialog-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}

/* ------------------------------------------------------------------------- */
/* 加载与空快照                                                              */
/* ------------------------------------------------------------------------- */

.dsh-learning-load-panel {
  max-width: 560px;
  gap: 10px;
  align-items: flex-start;
  margin: 52px auto 0;
  padding: 28px 30px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 20px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 20px 60px -48px rgba(24, 31, 70, 0.5);
}

/* ------------------------------------------------------------------------- */
/* 响应式                                                                    */
/* ------------------------------------------------------------------------- */

@media (max-width: 900px) {
  .dsh-learning-hero {
    padding-top: 28px;
  }
  .dsh-learning-home-secondary {
    margin-top: 38px;
  }
  .dsh-learning-node-question {
    font-size: 1.62rem;
  }
}

@media (max-width: 760px) {
  .dsh-learning-main {
    padding: 22px 20px 52px;
  }
  .dsh-learning-main-focus {
    padding-top: 22px;
  }
  .dsh-learning-topbar {
    padding-right: 20px;
    padding-left: 20px;
  }
  .dsh-learning-banner-stack {
    padding: 0 20px;
  }
  .dsh-learning-view-title {
    font-size: 1.55rem;
  }
  .dsh-learning-review-question {
    font-size: 1.45rem;
  }
  .dsh-learning-rating-options {
    grid-template-columns: 1fr;
  }
  .dsh-learning-rating-hint {
    flex-basis: auto;
  }
}

@media (max-width: 640px) {
  .dsh-learning-topbar {
    min-height: 54px;
    padding: 9px 16px;
  }
  .dsh-learning-brand-mark {
    width: 28px;
    height: 28px;
    border-radius: 8px;
  }
  .dsh-learning-brand-name {
    font-size: 0.98rem;
  }
  .dsh-learning-topbar-button {
    height: 32px;
    padding: 0 9px;
    font-size: 0.74rem;
  }
  .dsh-learning-topbar-status {
    font-size: 0.68rem;
  }
  .dsh-learning-main {
    padding: 18px 16px 48px;
  }
  .dsh-learning-banner-stack {
    margin-top: 12px;
    padding: 0 16px;
  }
  .dsh-learning-banner {
    padding: 10px 12px;
  }
  .dsh-learning-banner-actions {
    width: 100%;
  }
  .dsh-learning-hero {
    padding-top: 16px;
  }
  .dsh-learning-hero-title {
    margin-top: 18px;
    font-size: clamp(1.9rem, 8vw, 2.2rem);
    letter-spacing: -0.03em;
  }
  .dsh-learning-hero-lead {
    margin-top: 12px;
    font-size: 0.9rem;
    line-height: 1.72;
  }
  .dsh-learning-hero-form-wrap {
    margin-top: 26px;
  }
  .dsh-learning-hero-form {
    padding: 16px 16px 14px;
    border-radius: 18px;
  }
  .dsh-learning-hero-form .dsh-learning-hero-input {
    min-height: 88px;
    font-size: 1rem;
  }
  .dsh-learning-hero-form-foot {
    margin-top: 8px;
    padding-top: 12px;
  }
  .dsh-learning-hero-shortcut {
    font-size: 0.68rem;
  }
  .dsh-learning-cta {
    min-height: 42px;
    padding: 0 14px 0 16px;
    font-size: 0.84rem;
  }
  .dsh-learning-home-secondary {
    margin-top: 30px;
  }
  .dsh-learning-home-tree {
    gap: 10px;
    padding: 11px 10px;
  }
  .dsh-learning-home-tree-question {
    font-size: 0.86rem;
  }
  .dsh-learning-home-tree-arrow {
    width: 24px;
    height: 24px;
  }
  .dsh-learning-home-quick {
    margin-top: 18px;
  }
  .dsh-learning-home-meta {
    gap: 3px 10px;
    margin-top: 12px;
    font-size: 0.68rem;
  }
  .dsh-learning-home-empty {
    margin-top: 32px;
  }
  .dsh-learning-view {
    gap: 16px;
  }
  .dsh-learning-view-title {
    font-size: 1.48rem;
  }
  .dsh-learning-view-lead {
    font-size: 0.86rem;
  }
  .dsh-learning-node-main {
    gap: 18px;
  }
  .dsh-learning-node-question {
    font-size: 1.42rem;
  }
  .dsh-learning-node-actions {
    align-items: flex-start;
  }
  .dsh-learning-understanding-options {
    padding: 2px;
  }
  .dsh-learning-understanding-option {
    padding: 4px 10px;
    font-size: 0.76rem;
  }
  .dsh-learning-source-meta {
    flex-direction: column;
    align-items: flex-start;
  }
  .dsh-learning-node-source {
    padding: 12px 12px 12px 14px;
  }
  .dsh-learning-answer-section {
    padding-top: 18px;
  }
  .dsh-learning-answer-markdown .dsh-learning-markdown {
    font-size: 0.94rem;
    line-height: 1.8;
  }
  .dsh-learning-toolbar-row {
    margin: 0 -4px;
  }
  .dsh-learning-toolbar-row .dsh-learning-button {
    padding: 4px 8px;
    font-size: 0.74rem;
  }
  .dsh-learning-followup-editor,
  .dsh-learning-draft,
  .dsh-learning-retell {
    padding: 16px 14px;
    border-radius: 16px;
  }
  .dsh-learning-review-form,
  .dsh-learning-rating {
    padding: 16px 14px;
    border-radius: 16px;
  }
  .dsh-learning-blind-focus {
    margin-top: 4px;
    padding: 22px 16px 24px;
    border-radius: 20px;
  }
  .dsh-learning-blind-answer {
    min-height: 46px;
  }
  .dsh-learning-blind-score-card {
    padding: 18px 16px;
    border-radius: 16px;
  }
  .dsh-learning-blind-score strong {
    font-size: 1.8rem;
  }
  .dsh-learning-unresolved-item,
  .dsh-learning-due-item,
  .dsh-learning-queue-item {
    padding: 14px 14px;
  }
  .dsh-learning-section-head .dsh-learning-hint {
    text-align: left;
  }
  .dsh-learning-review-feedback > .dsh-learning-review-own-answer {
    padding: 12px 12px;
  }
  .dsh-learning-dialog-overlay {
    align-items: flex-start;
    padding: 14px 12px;
  }
  .dsh-learning-dialog {
    max-height: calc(100vh - 28px);
    padding: 20px 16px;
    border-radius: 18px;
  }
  .dsh-learning-summary-grid {
    grid-template-columns: repeat(auto-fit, minmax(84px, 1fr));
  }
  .dsh-learning-load-panel {
    margin-top: 32px;
    padding: 22px 18px;
  }
  .dsh-learning-drawer {
    width: 100vw;
    border-left: 0;
    border-radius: 0;
  }
  .dsh-learning-drawer-head {
    padding: 18px 16px 12px 18px;
  }
  .dsh-learning-drawer-body {
    padding: 14px 14px 24px 18px;
  }
}

@media (max-width: 420px) {
  .dsh-learning-hero-title {
    font-size: 1.86rem;
  }
  .dsh-learning-hero-shortcut {
    display: none;
  }
  .dsh-learning-hero-form-foot {
    justify-content: flex-end;
  }
  .dsh-learning-hero-submit {
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-learning-hero,
  .dsh-learning-drawer,
  .dsh-learning-drawer-scrim,
  .dsh-learning-spinner,
  .dsh-learning-refresh-icon-spinning {
    animation: none;
  }
  .dsh-learning-page *,
  .dsh-learning-page *::before,
  .dsh-learning-page *::after {
    transition-duration: 0.01ms;
  }
}

@keyframes dsh-learning-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes dsh-learning-rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes dsh-learning-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes dsh-learning-drawer-in {
  from {
    opacity: 0.4;
    transform: translateX(26px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* ------------------------------------------------------------------------- */
/* DSH 原生外观：顶栏、首页 composer、说明 popover 与共用控件                 */
/* ------------------------------------------------------------------------- */

.dsh-learning-topbar {
  flex-wrap: nowrap;
  min-height: 50px;
  padding: 8px clamp(14px, 2.6vw, 28px);
  border-bottom: 1px solid var(--dsh-learning-hairline);
  background: var(--dsh-learning-page-bg);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.dsh-learning-topbar-focus {
  border-bottom-color: var(--dsh-learning-hairline);
  background: var(--dsh-learning-page-bg);
}

.dsh-learning-brand-name,
.dsh-learning-focus-title {
  margin: 0;
  color: var(--dsh-learning-fg);
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: 0;
}

.dsh-learning-focus-head {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
}

.dsh-learning-topbar-actions {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  min-width: 0;
}

.dsh-learning-topbar-button,
.dsh-learning-directory-button {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  box-shadow: none;
}

.dsh-learning-topbar-button:hover:not(:disabled),
.dsh-learning-directory-button:hover:not(:disabled) {
  border: 0;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-directory-button[aria-expanded='true'] {
  border: 0;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-topbar-button svg {
  width: 16px;
  height: 16px;
}

.dsh-learning-main {
  max-width: 960px;
  padding: 24px clamp(16px, 4vw, 32px) 56px;
}

.dsh-learning-main-focus {
  max-width: 880px;
  padding-top: 24px;
}

.dsh-learning-view {
  max-width: 820px;
  gap: 18px;
}

.dsh-learning-banner-stack {
  max-width: 880px;
  margin-top: 12px;
  padding: 0 clamp(16px, 4vw, 32px);
}

.dsh-learning-view-title {
  font-size: clamp(1.28rem, 1.8vw, 1.5rem);
  font-weight: 600;
  line-height: 1.38;
  letter-spacing: -0.012em;
}

.dsh-learning-section-title {
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: 0;
}

.dsh-learning-subsection-title {
  font-size: 0.78rem;
  letter-spacing: 0.02em;
}

.dsh-learning-field-label {
  font-size: 0.74rem;
  font-weight: 550;
  letter-spacing: 0;
}

.dsh-learning-hint {
  font-size: 0.78rem;
  line-height: 1.62;
}

.dsh-learning-meta {
  font-size: 0.73rem;
  line-height: 1.6;
}

.dsh-learning-empty {
  font-size: 0.84rem;
  line-height: 1.65;
}

.dsh-learning-empty-card {
  gap: 4px;
  padding: 16px 18px;
  border-radius: 12px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-empty-card p {
  font-size: 0.84rem;
  line-height: 1.65;
}

.dsh-learning-heading-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 4px;
  min-width: 0;
}

.dsh-learning-heading-row > .dsh-learning-view-title,
.dsh-learning-heading-row > .dsh-learning-section-title {
  margin: 0;
}

.dsh-learning-banner {
  padding: 10px 12px;
  border-radius: 10px;
  box-shadow: none;
}

.dsh-learning-button {
  min-height: 32px;
  padding: 5px 11px;
  border-radius: 9px;
  font-size: 0.8rem;
  box-shadow: none;
}

.dsh-learning-button:hover:not(:disabled) {
  border-color: var(--dsh-learning-border);
  background: var(--dsh-learning-soft);
}

.dsh-learning-button:active:not(:disabled) {
  transform: none;
}

.dsh-learning-button-primary {
  border-color: transparent;
  background: var(--dsh-learning-accent);
  color: #fff;
  font-weight: 550;
  box-shadow: none;
}

.dsh-learning-button-primary:hover:not(:disabled) {
  border-color: transparent;
  background: var(--dsh-learning-accent-hover);
  color: #fff;
  filter: none;
  box-shadow: none;
}

.dsh-learning-button-primary:disabled {
  background: var(--dsh-learning-accent);
  color: #fff;
}

.dsh-learning-button[aria-pressed='true'],
.dsh-learning-button[aria-current='page'] {
  border-color: transparent;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
  box-shadow: none;
}

.dsh-learning-input,
.dsh-learning-textarea,
.dsh-learning-select {
  border-radius: 10px;
  box-shadow: none;
}

.dsh-learning-textarea {
  min-height: 74px;
}

.dsh-learning-input:focus-visible,
.dsh-learning-textarea:focus-visible,
.dsh-learning-select:focus-visible {
  border-color: color-mix(in srgb, var(--dsh-learning-accent) 62%, transparent);
  box-shadow: 0 0 0 3px var(--dsh-learning-accent-ring);
}

.dsh-learning-overview {
  max-width: 760px;
  gap: 0;
  padding-top: clamp(48px, 12vh, 112px);
}

.dsh-learning-home-composer {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
}

.dsh-learning-hero-form {
  padding: 18px 16px 12px 20px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 16px;
  background: var(--dsh-learning-surface);
  box-shadow:
    0 1px 2px rgba(15, 17, 21, 0.03),
    0 10px 30px -24px rgba(15, 17, 21, 0.2);
  transition:
    border-color 150ms ease,
    box-shadow 150ms ease;
}

.dsh-learning-hero-form:has(.dsh-learning-hero-input:focus) {
  border-color: color-mix(in srgb, var(--dsh-learning-accent) 55%, transparent);
  box-shadow:
    0 0 0 3px var(--dsh-learning-accent-ring),
    0 10px 30px -24px rgba(15, 17, 21, 0.2);
}

.dsh-learning-hero-form .dsh-learning-hero-input {
  min-height: 68px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--dsh-learning-fg);
  font-size: 1rem;
  line-height: 1.65;
  box-shadow: none;
  resize: none;
}

.dsh-learning-hero-form .dsh-learning-hero-input:focus-visible {
  outline: none;
  border: 0;
  box-shadow: none;
}

.dsh-learning-hero-form .dsh-learning-hero-input::placeholder {
  color: var(--dsh-learning-fg-subtle);
  opacity: 1;
}

.dsh-learning-hero-form .dsh-learning-hero-input:disabled {
  background: transparent;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-hero-form .dsh-learning-root-error {
  margin: 4px 0 0;
}

.dsh-learning-hero-form-foot {
  justify-content: space-between;
  margin-top: 4px;
  padding: 0;
  border-top: 0;
}

.dsh-learning-composer-lead {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
}

.dsh-learning-composer-info {
  width: 30px;
  height: 30px;
  margin-left: -4px;
}

.dsh-learning-composer-send {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--dsh-learning-accent);
  color: #fff;
  font: inherit;
  font-size: 0.78rem;
  font-weight: 550;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    opacity 140ms ease;
}

.dsh-learning-composer-send:hover:not(:disabled) {
  background: var(--dsh-learning-accent-hover);
}

.dsh-learning-composer-send:focus-visible {
  outline: 2px solid var(--dsh-learning-accent);
  outline-offset: 2px;
}

.dsh-learning-composer-send:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.dsh-learning-composer-send[aria-busy='true'] {
  width: auto;
  padding: 0 13px;
  border-radius: 999px;
}

.dsh-learning-composer-send .dsh-learning-spinner {
  width: 13px;
  height: 13px;
  border-width: 1.8px;
}

.dsh-learning-send-label {
  white-space: nowrap;
}

.dsh-learning-root-form-compact {
  gap: 8px;
}

.dsh-learning-compact-root-input {
  min-height: 64px;
  font-size: 0.86rem;
  line-height: 1.6;
}

.dsh-learning-root-form-actions {
  justify-content: flex-end;
  margin-top: 0;
}

.dsh-learning-root-submit {
  min-height: 30px;
  padding: 4px 12px;
  border-radius: 9px;
  font-size: 0.78rem;
}

.dsh-learning-home-secondary {
  max-width: 760px;
  margin: 26px auto 0;
}

.dsh-learning-home-section-head {
  align-items: center;
  padding: 0;
}

.dsh-learning-home-kicker {
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.72rem;
  font-weight: 500;
  letter-spacing: 0.02em;
}

.dsh-learning-home-all {
  display: inline-grid;
  place-items: center;
  width: 26px;
  height: 26px;
  margin-right: -6px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsh-learning-fg-subtle);
}

.dsh-learning-home-all:hover {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-home-tree-list {
  gap: 0;
  margin-top: 2px;
}

.dsh-learning-home-tree {
  gap: 10px;
  width: calc(100% + 16px);
  margin: 0 -8px;
  padding: 10px 8px;
  border-radius: 10px;
}

.dsh-learning-home-tree-body {
  gap: 2px;
}

.dsh-learning-home-tree-question {
  font-size: 0.9rem;
  font-weight: 500;
  line-height: 1.55;
  letter-spacing: 0;
}

.dsh-learning-home-tree:hover .dsh-learning-home-tree-question {
  color: var(--dsh-learning-fg);
}

.dsh-learning-home-tree-meta {
  font-size: 0.7rem;
  color: var(--dsh-learning-fg-subtle);
}

.dsh-learning-infotip {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.dsh-learning-infotip-trigger {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dsh-learning-fg-subtle);
  font: inherit;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-infotip-trigger:hover,
.dsh-learning-infotip-trigger[aria-expanded='true'] {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-infotip-panel {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 90;
  display: block;
  width: min(340px, calc(100vw - 32px));
  max-height: min(70vh, 520px);
  overflow-y: auto;
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 12px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-size: 0.8rem;
  font-weight: 400;
  line-height: 1.65;
  letter-spacing: 0;
  text-align: left;
  white-space: normal;
  box-shadow:
    0 14px 36px -14px rgba(15, 17, 21, 0.24),
    0 1px 2px rgba(15, 17, 21, 0.04);
}

.dsh-learning-infotip-panel[hidden] {
  display: none;
}

.dsh-learning-infotip-panel-end {
  right: 0;
  left: auto;
}

.dsh-learning-infotip-panel-above {
  top: auto;
  bottom: calc(100% + 8px);
}

.dsh-learning-infotip-panel-topbar {
  width: min(310px, calc(100vw - 96px));
}

.dsh-learning-home-info {
  width: min(340px, calc(100vw - 64px));
}

.dsh-learning-info-block + .dsh-learning-info-block {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-info-heading {
  margin: 0 0 4px;
  color: var(--dsh-learning-fg);
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0;
}

.dsh-learning-info-text {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8rem;
  line-height: 1.65;
}

.dsh-learning-info-text + .dsh-learning-info-text {
  margin-top: 6px;
}

.dsh-learning-info-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 4px 0 0;
  padding-left: 1.1em;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8rem;
  line-height: 1.6;
}

.dsh-learning-info-counts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 9px 10px;
  margin: 8px 0 0;
}

.dsh-learning-info-counts > div {
  min-width: 0;
}

.dsh-learning-info-counts dt {
  margin: 0;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.68rem;
  line-height: 1.5;
}

.dsh-learning-info-counts dd {
  margin: 1px 0 0;
  color: var(--dsh-learning-fg);
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-info-counts dd strong {
  font-weight: 600;
}

.dsh-learning-info-empty {
  margin: 10px 0 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.78rem;
}

/* 目录、节点、回答与其余视图的中性化覆盖 */

.dsh-learning-drawer-scrim {
  background: rgba(15, 17, 21, 0.26);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

body[data-ds-dark-theme] .dsh-learning-drawer-scrim {
  background: rgba(0, 0, 0, 0.48);
}

.dsh-learning-drawer {
  width: min(392px, 100vw);
  border-left: 1px solid var(--dsh-learning-border-soft);
  border-radius: 0;
  background: var(--dsh-learning-surface);
  box-shadow: var(--dsh-learning-drawer-shadow);
}

.dsh-learning-drawer-head {
  align-items: center;
  padding: 14px 14px 12px 20px;
}

.dsh-learning-drawer-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  letter-spacing: 0;
}

.dsh-learning-drawer-close {
  width: 30px;
  height: 30px;
  border-radius: 8px;
}

.dsh-learning-drawer-body {
  padding: 10px 12px 24px 18px;
}

.dsh-learning-nav {
  gap: 14px;
}

.dsh-learning-nav-heading {
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-nav-home {
  padding: 8px 10px;
  border-radius: 9px;
  font-size: 0.86rem;
  font-weight: 500;
}

.dsh-learning-nav-home[aria-current='page'] {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-nav-home[aria-current='page'] .dsh-learning-nav-home-icon {
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-section {
  padding-top: 14px;
}

.dsh-learning-nav-count {
  padding: 9px 11px;
  border-radius: 10px;
  box-shadow: none;
}

.dsh-learning-nav-count strong {
  font-size: 1.05rem;
}

.dsh-learning-nav-count:hover {
  border-color: var(--dsh-learning-border);
}

.dsh-learning-nav-count[aria-current='page'] {
  border-color: var(--dsh-learning-border);
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-count[aria-current='page'] strong {
  color: var(--dsh-learning-fg);
}

.dsh-learning-filter .dsh-learning-select {
  border-radius: 9px;
}

.dsh-learning-nav-tree-item {
  padding: 8px 9px;
  border-radius: 9px;
}

.dsh-learning-nav-tree-item-current,
.dsh-learning-nav-tree-item-current:hover {
  background: var(--dsh-learning-soft);
}

.dsh-learning-nav-tree-open:hover {
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-tree-item-current .dsh-learning-nav-tree-open {
  color: var(--dsh-learning-fg);
}

.dsh-learning-nav-details > summary {
  padding: 11px 2px;
}

.dsh-learning-nav-details[open] > summary {
  color: var(--dsh-learning-fg);
}

.dsh-learning-topic-row .dsh-learning-button-small {
  border-radius: 7px;
}

.dsh-learning-node-view {
  max-width: 820px;
}

.dsh-learning-node-main {
  gap: 20px;
}

.dsh-learning-node-head {
  gap: 10px;
  padding-top: 2px;
}

.dsh-learning-path-item {
  padding: 2px 6px;
  border-radius: 5px;
}

.dsh-learning-path-item-current {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-node-question {
  font-size: clamp(1.45rem, 2.2vw, 1.75rem);
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: -0.012em;
}

.dsh-learning-node-badges {
  gap: 6px;
  margin-top: 10px;
}

.dsh-learning-node-badges .dsh-learning-badge,
.dsh-learning-node-badges .dsh-learning-badge-accent,
.dsh-learning-node-badges [data-understanding='answered'],
.dsh-learning-node-badges [data-understanding='understood'],
.dsh-learning-node-badges [data-understanding='not_understood'],
.dsh-learning-node-badges [data-understanding='deferred'] {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-node-badges .dsh-learning-badge {
  padding: 2px 9px;
  font-size: 0.72rem;
}

.dsh-learning-node-badges .dsh-learning-badge-muted {
  background: transparent;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-node-actions {
  padding-top: 12px;
}

.dsh-learning-understanding-label {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.74rem;
  letter-spacing: 0;
}

.dsh-learning-understanding-options {
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-understanding-option {
  min-height: 28px;
  padding: 3px 10px;
  border-radius: 7px;
  font-size: 0.78rem;
}

.dsh-learning-understanding-option[aria-pressed='true'] {
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-weight: 600;
  box-shadow:
    0 1px 2px rgba(15, 17, 21, 0.06),
    0 0 0 1px var(--dsh-learning-border-soft);
}

.dsh-learning-node-source {
  padding: 12px 14px;
  border: 1px solid var(--dsh-learning-hairline);
  border-left: 2px solid var(--dsh-learning-border);
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-anchor-quote {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.86rem;
  line-height: 1.65;
}

.dsh-learning-source-parent {
  font-size: 0.73rem;
}

.dsh-learning-source-parent span {
  color: var(--dsh-learning-fg);
  font-weight: 500;
}

.dsh-learning-node-source .dsh-learning-button-quiet {
  color: var(--dsh-learning-accent);
}

.dsh-learning-full-tree > summary {
  padding: 11px 2px;
  font-size: 0.8rem;
}

.dsh-learning-full-tree[open] > summary {
  color: var(--dsh-learning-fg);
}

.dsh-learning-full-tree[open] > summary::after {
  border-color: var(--dsh-learning-fg-muted);
}

.dsh-learning-full-tree-count {
  font-size: 0.7rem;
}

.dsh-learning-full-tree[open] > .dsh-learning-tree-root {
  padding: 8px 10px 10px;
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-tree-row {
  padding: 3px 5px;
  border-radius: 6px;
}

.dsh-learning-tree-row-on-path {
  background: color-mix(in srgb, var(--dsh-learning-fg) 4%, transparent);
}

.dsh-learning-tree-row-current {
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-tree-open {
  font-size: 0.8rem;
}

.dsh-learning-tree-open:hover {
  color: var(--dsh-learning-fg);
}

.dsh-learning-tree-row-current .dsh-learning-tree-open {
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-answer-section {
  gap: 12px;
  padding-top: 18px;
}

.dsh-learning-answer-head .dsh-learning-section-title {
  color: var(--dsh-learning-fg);
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0;
}

.dsh-learning-answer-head .dsh-learning-meta {
  font-size: 0.72rem;
}

.dsh-learning-answer-markdown .dsh-learning-markdown {
  font-size: 0.96rem;
  line-height: 1.78;
}

.dsh-learning-answer-tools {
  gap: 6px;
  padding-top: 10px;
}

.dsh-learning-toolbar-row {
  align-items: center;
}

.dsh-learning-toolbar-row .dsh-learning-button {
  min-height: 28px;
  padding: 3px 9px;
  border-radius: 7px;
  font-size: 0.78rem;
}

.dsh-learning-toolbar-row .dsh-learning-button:first-child {
  color: var(--dsh-learning-accent);
  font-weight: 550;
}

.dsh-learning-toolbar-row .dsh-learning-button:first-child:hover:not(:disabled) {
  background: var(--dsh-learning-accent-soft);
  color: var(--dsh-learning-accent);
}

.dsh-learning-toolbar-infotip {
  margin-left: auto;
}

.dsh-learning-concept {
  padding: 4px 11px;
  border-color: var(--dsh-learning-border-soft);
  font-size: 0.78rem;
}

.dsh-learning-concept:hover:not(:disabled) {
  border-color: var(--dsh-learning-border);
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-followup-editor,
.dsh-learning-draft,
.dsh-learning-retell {
  padding: 16px 18px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 14px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 1px 2px rgba(15, 17, 21, 0.03);
}

.dsh-learning-followup-editor {
  border-color: var(--dsh-learning-border-soft);
  background: var(--dsh-learning-surface);
}

.dsh-learning-followup-pending {
  padding: 10px 12px;
  border-color: var(--dsh-learning-border-soft);
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-suggestions {
  padding: 8px 10px 10px;
  border-color: var(--dsh-learning-hairline);
  border-radius: 10px;
}

.dsh-learning-suggestion {
  border-radius: 7px;
}

.dsh-learning-suggestion:hover:not(:disabled) {
  background: var(--dsh-learning-soft-2);
  color: var(--dsh-learning-fg);
}

.dsh-learning-diagram-notice {
  border-radius: 10px;
  border-left-width: 2px;
  background: var(--dsh-learning-warn-soft);
}

.dsh-learning-history-item {
  border-left-color: var(--dsh-learning-hairline);
  border-radius: 0 8px 8px 0;
}

.dsh-learning-supplement {
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-retell-evaluation {
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-retell-result {
  border-color: var(--dsh-learning-border-soft);
}

.dsh-learning-retell-hidden {
  width: 100%;
  margin: 0 auto;
}

.dsh-learning-review-section {
  gap: 8px;
}

.dsh-learning-section-head {
  align-items: center;
}

.dsh-learning-section-head .dsh-learning-hint {
  margin: 0;
  font-size: 0.73rem;
}

.dsh-learning-due-list,
.dsh-learning-review-queue {
  border-radius: 12px;
  box-shadow: none;
}

.dsh-learning-due-item,
.dsh-learning-queue-item {
  padding: 14px 16px;
}

.dsh-learning-due-open {
  font-size: 0.92rem;
  font-weight: 500;
}

.dsh-learning-due-open:hover {
  color: var(--dsh-learning-accent);
}

.dsh-learning-queue-question {
  font-size: 0.9rem;
  font-weight: 500;
}

.dsh-learning-review-records {
  margin-top: 4px;
  padding-top: 6px;
}

.dsh-learning-review-record {
  border-radius: 7px;
}

.dsh-learning-review-blind {
  padding: 14px 16px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 12px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-review-blind p {
  margin: 0;
  font-size: 0.82rem;
}

.dsh-learning-review-question {
  font-size: clamp(1.4rem, 2.2vw, 1.65rem);
  font-weight: 600;
  line-height: 1.38;
  letter-spacing: -0.012em;
}

.dsh-learning-review-form {
  padding: 18px 20px;
  border-radius: 14px;
  box-shadow: 0 1px 2px rgba(15, 17, 21, 0.03);
}

.dsh-learning-review-feedback > .dsh-learning-review-own-answer {
  border-radius: 12px;
}

.dsh-learning-rating {
  padding: 16px 18px;
  border-radius: 14px;
  box-shadow: 0 1px 2px rgba(15, 17, 21, 0.03);
}

.dsh-learning-rating-fieldset legend {
  display: flex;
  align-items: center;
  gap: 2px;
}

.dsh-learning-rating-option {
  border-radius: 10px;
}

.dsh-learning-rating-option:hover {
  border-color: var(--dsh-learning-border);
}

.dsh-learning-rating-option:has(input:checked) {
  border-color: color-mix(in srgb, var(--dsh-learning-accent) 50%, transparent);
  background: var(--dsh-learning-accent-soft);
  box-shadow: none;
}

.dsh-learning-selection-count {
  padding: 5px 10px;
  border-radius: 8px;
  background: var(--dsh-learning-soft);
  font-size: 0.76rem;
  font-weight: 500;
}

.dsh-learning-blind-candidates {
  border-radius: 12px;
}

.dsh-learning-blind-candidate {
  padding: 12px 14px;
}

.dsh-learning-blind-candidate-selected,
.dsh-learning-blind-candidate-selected:hover {
  background: var(--dsh-learning-accent-soft);
}

.dsh-learning-blind-focus {
  gap: 10px;
  margin: 4px auto 0;
  padding: clamp(22px, 3.5vw, 34px) clamp(18px, 3.5vw, 36px);
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 16px;
  background: var(--dsh-learning-surface);
  box-shadow:
    0 1px 2px rgba(15, 17, 21, 0.03),
    0 12px 36px -28px rgba(15, 17, 21, 0.22);
}

.dsh-learning-blind-progress {
  align-self: flex-start;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.76rem;
  font-weight: 500;
}

.dsh-learning-blind-focus .dsh-learning-blind-question {
  margin: 2px 0 0;
  font-size: clamp(1.4rem, 2.3vw, 1.65rem);
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: -0.012em;
}

.dsh-learning-blind-answer {
  min-height: 42px;
  border-radius: 10px;
  font-size: 0.9rem;
  font-weight: 550;
}

.dsh-learning-blind-score-card {
  padding: 16px 18px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 12px;
  background: var(--dsh-learning-soft);
  box-shadow: none;
}

.dsh-learning-blind-score strong {
  color: var(--dsh-learning-fg);
  font-size: 1.9rem;
  font-weight: 600;
}

.dsh-learning-blind-wrong-list {
  border-radius: 12px;
}

.dsh-learning-blind-wrong-item {
  padding: 12px 14px;
}

.dsh-learning-dialog-overlay {
  background: rgba(15, 17, 21, 0.3);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

body[data-ds-dark-theme] .dsh-learning-dialog-overlay {
  background: rgba(0, 0, 0, 0.52);
}

.dsh-learning-dialog {
  max-width: 560px;
  padding: 22px 24px;
  border-radius: 16px;
  box-shadow: 0 24px 64px -28px rgba(15, 17, 21, 0.42);
}

.dsh-learning-dialog-title {
  font-size: 1.15rem;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.dsh-learning-dialog-close {
  border-radius: 8px;
}

.dsh-learning-dialog-close svg {
  width: 16px;
  height: 16px;
}

.dsh-learning-dialog-summary {
  border-radius: 10px;
}

.dsh-learning-load-panel {
  margin: 40px auto 0;
  padding: 22px 24px;
  border-radius: 14px;
  box-shadow: 0 1px 2px rgba(15, 17, 21, 0.03);
}

@media (max-width: 900px) {
  .dsh-learning-node-question {
    font-size: 1.55rem;
  }
  .dsh-learning-home-secondary {
    margin-top: 22px;
  }
}

@media (max-width: 760px) {
  .dsh-learning-main {
    padding: 20px 18px 48px;
  }
  .dsh-learning-main-focus {
    padding-top: 20px;
  }
  .dsh-learning-topbar {
    padding: 8px 16px;
  }
  .dsh-learning-banner-stack {
    padding: 0 18px;
  }
  .dsh-learning-overview {
    padding-top: clamp(40px, 10vh, 84px);
  }
  .dsh-learning-view-title {
    font-size: 1.3rem;
  }
  .dsh-learning-review-question {
    font-size: 1.4rem;
  }
  .dsh-learning-rating-options {
    grid-template-columns: 1fr;
  }
  .dsh-learning-rating-hint {
    flex-basis: auto;
  }
}

@media (max-width: 640px) {
  .dsh-learning-topbar {
    min-height: 48px;
    padding: 7px 14px;
  }
  .dsh-learning-brand-name,
  .dsh-learning-focus-title {
    font-size: 0.92rem;
  }
  .dsh-learning-main {
    padding: 16px 14px 44px;
  }
  .dsh-learning-banner-stack {
    margin-top: 10px;
    padding: 0 14px;
  }
  .dsh-learning-overview {
    padding-top: clamp(32px, 9vh, 64px);
  }
  .dsh-learning-hero-form {
    padding: 14px 12px 10px 14px;
    border-radius: 14px;
  }
  .dsh-learning-hero-form .dsh-learning-hero-input {
    min-height: 62px;
    font-size: 0.96rem;
  }
  .dsh-learning-home-secondary {
    margin-top: 20px;
  }
  .dsh-learning-view {
    gap: 16px;
  }
  .dsh-learning-view-title {
    font-size: 1.26rem;
  }
  .dsh-learning-node-main {
    gap: 16px;
  }
  .dsh-learning-node-question {
    font-size: 1.45rem;
  }
  .dsh-learning-review-question {
    font-size: 1.35rem;
  }
  .dsh-learning-understanding-option {
    padding: 3px 9px;
    font-size: 0.75rem;
  }
  .dsh-learning-node-source {
    padding: 10px 12px;
  }
  .dsh-learning-followup-editor,
  .dsh-learning-draft,
  .dsh-learning-retell {
    padding: 14px 12px;
    border-radius: 12px;
  }
  .dsh-learning-review-form,
  .dsh-learning-rating {
    padding: 14px 12px;
    border-radius: 12px;
  }
  .dsh-learning-blind-focus {
    padding: 20px 14px 22px;
    border-radius: 14px;
  }
  .dsh-learning-blind-score-card {
    padding: 14px;
    border-radius: 10px;
  }
  .dsh-learning-dialog-overlay {
    align-items: flex-start;
    padding: 14px 12px;
  }
  .dsh-learning-dialog {
    max-height: calc(100vh - 28px);
    padding: 18px 14px;
    border-radius: 14px;
  }
  .dsh-learning-load-panel {
    margin-top: 24px;
    padding: 18px 16px;
  }
  .dsh-learning-drawer {
    width: 100vw;
    border-left: 0;
  }
  .dsh-learning-drawer-head {
    padding: 12px 12px 10px 16px;
  }
  .dsh-learning-drawer-body {
    padding: 10px 12px 22px 16px;
  }
  .dsh-learning-infotip-panel,
  .dsh-learning-home-info {
    width: min(320px, calc(100vw - 52px));
  }
  .dsh-learning-infotip-panel-topbar {
    width: min(300px, calc(100vw - 84px));
  }
  .dsh-learning-info-counts {
    gap: 8px;
  }
}

@media (max-width: 420px) {
  .dsh-learning-info-counts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* ------------------------------------------------------------------------- */
/* 分类筛选与学习脉络归类（旧目录样式保留）                                  */
/* ------------------------------------------------------------------------- */

.dsh-learning-topic-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.dsh-learning-topic-filter-label {
  margin-right: 2px;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.72rem;
  line-height: 1.6;
}

.dsh-learning-filter-chip,
.dsh-learning-topic-option {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.76rem;
  line-height: 1.5;
  cursor: pointer;
  transition:
    background-color 120ms ease,
    border-color 120ms ease,
    color 120ms ease;
}

.dsh-learning-filter-chip:hover,
.dsh-learning-topic-option:hover {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-filter-chip[aria-pressed='true'],
.dsh-learning-topic-option[aria-pressed='true'] {
  border-color: var(--dsh-learning-border-soft);
  background: var(--dsh-learning-soft-2);
  color: var(--dsh-learning-fg);
  font-weight: 550;
}

.dsh-learning-filter-chip:focus-visible,
.dsh-learning-topic-option:focus-visible,
.dsh-learning-topic-trigger:focus-visible {
  outline: 2px solid var(--dsh-learning-accent);
  outline-offset: 1px;
}

.dsh-learning-filter-chip:disabled,
.dsh-learning-topic-option:disabled,
.dsh-learning-topic-trigger:disabled {
  cursor: default;
  opacity: 0.55;
}

.dsh-learning-nav-tree-topic {
  position: static;
  display: inline-flex;
  align-items: center;
}

.dsh-learning-nav-tree-topic::after {
  display: none;
  content: none;
}

.dsh-learning-topic-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 2px 4px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.7rem;
  line-height: 1.5;
  cursor: pointer;
}

.dsh-learning-topic-trigger svg {
  flex: 0 0 auto;
  color: var(--dsh-learning-fg-subtle);
}

.dsh-learning-topic-trigger:hover,
.dsh-learning-topic-trigger[aria-expanded='true'] {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-topic-options {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
  padding: 6px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 9px;
  background: var(--dsh-learning-soft);
}

/* ------------------------------------------------------------------------- */
/* 页面公共头部                                                              */
/* ------------------------------------------------------------------------- */

.dsh-learning-page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  min-width: 0;
}

.dsh-learning-page-count {
  margin-left: 4px;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.78rem;
  font-weight: 500;
  line-height: 1.5;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-text-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 30px;
  margin-right: -8px;
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 500;
  line-height: 1.5;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-text-link:hover {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

/* ------------------------------------------------------------------------- */
/* 纯入口目录                                                                */
/* ------------------------------------------------------------------------- */

.dsh-learning-directory {
  gap: 0;
  padding-top: 2px;
}

.dsh-learning-directory-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.dsh-learning-directory-group + .dsh-learning-directory-group {
  margin-top: 20px;
}

.dsh-learning-directory-heading {
  margin: 0 0 5px;
  padding: 0 10px;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.6;
  letter-spacing: 0.09em;
}

.dsh-learning-directory-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-directory-entry {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 0 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.88rem;
  font-weight: 500;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-directory-entry:hover {
  background: var(--dsh-learning-soft);
}

.dsh-learning-directory-entry[aria-current='page'] {
  background: var(--dsh-learning-accent-soft);
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-directory-icon {
  display: inline-grid;
  flex: 0 0 auto;
  place-items: center;
  width: 20px;
  height: 20px;
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-directory-icon svg {
  width: 17px;
  height: 17px;
}

.dsh-learning-directory-entry[aria-current='page'] .dsh-learning-directory-icon {
  color: var(--dsh-learning-accent);
}

.dsh-learning-directory-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.dsh-learning-directory-arrow {
  flex: 0 0 auto;
  color: var(--dsh-learning-fg-subtle);
  opacity: 0.6;
  transition:
    opacity 140ms ease,
    transform 140ms ease,
    color 140ms ease;
}

.dsh-learning-directory-entry:hover .dsh-learning-directory-arrow {
  opacity: 1;
  transform: translateX(2px);
}

.dsh-learning-directory-entry[aria-current='page'] .dsh-learning-directory-arrow {
  color: var(--dsh-learning-accent);
  opacity: 1;
}

/* ------------------------------------------------------------------------- */
/* 首页最近学习脉络                                                          */
/* ------------------------------------------------------------------------- */

.dsh-learning-home-kicker {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: 0.01em;
}

.dsh-learning-home-all-text {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 4px;
  width: auto;
  height: auto;
  min-height: 28px;
  padding: 4px 6px;
  border-radius: 8px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.76rem;
  line-height: 1.5;
}

.dsh-learning-home-all-text svg {
  width: 13px;
  height: 13px;
}

.dsh-learning-home-all-text:hover {
  color: var(--dsh-learning-fg);
}

.dsh-learning-home-tree-empty {
  margin: 10px 0 0;
  padding: 8px 2px;
  color: var(--dsh-learning-fg-muted);
}

/* ------------------------------------------------------------------------- */
/* 学习脉络页                                                                */
/* ------------------------------------------------------------------------- */

.dsh-learning-threads-view {
  max-width: 820px;
}

.dsh-learning-threads-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  min-width: 0;
}

.dsh-learning-threads-toolbar .dsh-learning-topic-filter {
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-threads-toolbar .dsh-learning-topic-filter-label {
  padding: 0 7px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.72rem;
}

.dsh-learning-threads-toolbar .dsh-learning-filter-chip {
  min-height: 28px;
  padding: 3px 11px;
  border-radius: 7px;
  font-size: 0.76rem;
}

.dsh-learning-threads-toolbar .dsh-learning-filter-chip[aria-pressed='true'] {
  border-color: var(--dsh-learning-border-soft);
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 17, 21, 0.06);
}

.dsh-learning-threads-count {
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.72rem;
  line-height: 1.6;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-thread-list {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 14px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 1px 2px rgba(15, 17, 21, 0.03);
}

.dsh-learning-thread-item {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  padding: 15px 18px;
  transition: background-color 140ms ease;
}

.dsh-learning-thread-item + .dsh-learning-thread-item {
  border-top: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-thread-item:hover {
  background: color-mix(in srgb, var(--dsh-learning-fg) 1.8%, transparent);
}

.dsh-learning-thread-main {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dsh-learning-thread-open {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsh-learning-fg);
  font: inherit;
  font-size: 0.94rem;
  font-weight: 550;
  line-height: 1.55;
  text-align: left;
  cursor: pointer;
}

.dsh-learning-thread-question {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.dsh-learning-thread-open-arrow {
  flex: 0 0 auto;
  color: var(--dsh-learning-fg-subtle);
  opacity: 0.7;
  transition:
    color 140ms ease,
    opacity 140ms ease,
    transform 140ms ease;
}

.dsh-learning-thread-open:hover .dsh-learning-thread-open-arrow {
  color: var(--dsh-learning-accent);
  opacity: 1;
  transform: translateX(2px);
}

.dsh-learning-thread-open:hover {
  color: var(--dsh-learning-accent);
}

.dsh-learning-thread-counts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 0;
  margin: 0;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.72rem;
  line-height: 1.6;
}

.dsh-learning-thread-counts span + span::before {
  content: '·';
  margin: 0 8px;
  color: var(--dsh-learning-fg-subtle);
  opacity: 0.7;
}

.dsh-learning-thread-counts strong {
  color: var(--dsh-learning-fg-muted);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-thread-topic {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  align-self: center;
}

.dsh-learning-thread-topic-trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  max-width: 12rem;
  padding: 4px 8px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 8px;
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.73rem;
  font-weight: 500;
  line-height: 1.5;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-thread-topic-trigger > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-learning-thread-topic-trigger:hover,
.dsh-learning-thread-topic-trigger[aria-expanded='true'] {
  border-color: var(--dsh-learning-border);
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-thread-topic-options {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 40;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  width: max-content;
  min-width: 148px;
  max-width: min(280px, calc(100vw - 32px));
  margin-top: 0;
  padding: 6px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 10px;
  background: var(--dsh-learning-surface);
  box-shadow:
    0 14px 36px -18px rgba(15, 17, 21, 0.3),
    0 1px 2px rgba(15, 17, 21, 0.05);
}

.dsh-learning-thread-topic-options .dsh-learning-topic-option {
  min-height: 28px;
  padding: 3px 9px;
  border-radius: 7px;
}

.dsh-learning-thread-topic-options .dsh-learning-topic-option[aria-pressed='true'] {
  border-color: color-mix(in srgb, var(--dsh-learning-accent) 26%, transparent);
  background: var(--dsh-learning-accent-soft);
  color: var(--dsh-learning-fg);
  font-weight: 600;
}

.dsh-learning-thread-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-width: 0;
  padding: 30px 20px;
  border: 1px dashed var(--dsh-learning-border-soft);
  border-radius: 14px;
  text-align: center;
}

.dsh-learning-thread-empty-plain {
  background: var(--dsh-learning-soft);
  border-style: solid;
  border-color: var(--dsh-learning-hairline);
}

.dsh-learning-thread-empty .dsh-learning-button {
  margin-top: 2px;
}

/* ------------------------------------------------------------------------- */
/* 分类页                                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-topics-view {
  max-width: 760px;
}

.dsh-learning-topics-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 18px 18px 4px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 14px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 1px 2px rgba(15, 17, 21, 0.03);
}

.dsh-learning-topics-panel .dsh-learning-topic-manager {
  gap: 14px;
}

.dsh-learning-topics-panel .dsh-learning-topic-create {
  padding-bottom: 14px;
  border-bottom: 1px solid var(--dsh-learning-hairline);
}

.dsh-learning-topics-panel .dsh-learning-topic-create .dsh-learning-inline-row {
  flex-wrap: nowrap;
  gap: 8px;
}

.dsh-learning-topics-panel .dsh-learning-topic-create .dsh-learning-input {
  font-size: 0.84rem;
}

.dsh-learning-topics-panel .dsh-learning-topic-create .dsh-learning-button {
  flex: 0 0 auto;
}

.dsh-learning-topic-list {
  margin-top: 0;
}

.dsh-learning-topic-item {
  gap: 10px;
  padding: 12px 2px;
}

.dsh-learning-topic-item:first-child {
  border-top: 0;
}

.dsh-learning-topic-row {
  gap: 4px 8px;
  min-height: 34px;
}

.dsh-learning-topic-name {
  font-size: 0.9rem;
  font-weight: 500;
}

.dsh-learning-topic-tree-count {
  margin-right: 2px;
  color: var(--dsh-learning-fg-subtle);
  font-size: 0.73rem;
  line-height: 1.6;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-topic-row .dsh-learning-button-small {
  min-height: 30px;
  padding: 4px 8px;
  border-radius: 7px;
}

.dsh-learning-topic-rename {
  padding: 1px 0 2px;
}

.dsh-learning-topic-rename .dsh-learning-field-label {
  margin-bottom: 5px;
}

.dsh-learning-topic-rename .dsh-learning-input {
  font-size: 0.84rem;
}

.dsh-learning-topic-manager > .dsh-learning-empty {
  padding: 6px 2px 14px;
}

.dsh-learning-topics-panel .dsh-learning-delete-confirm {
  padding: 12px 14px;
  border-radius: 10px;
}

.dsh-learning-topics-panel .dsh-learning-delete-confirm .dsh-learning-inline-row {
  justify-content: flex-end;
}

.dsh-learning-topics-fixed {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 12px 2px;
  border-top: 1px solid var(--dsh-learning-hairline);
  color: var(--dsh-learning-fg);
}

.dsh-learning-topics-fixed-name {
  font-size: 0.9rem;
  font-weight: 500;
}

.dsh-learning-topics-fixed-count {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-topics-fixed .dsh-learning-badge {
  margin-left: auto;
  padding: 1px 8px;
  font-size: 0.68rem;
}

/* ------------------------------------------------------------------------- */
/* 数据页                                                                    */
/* ------------------------------------------------------------------------- */

.dsh-learning-data-view {
  max-width: 760px;
}

.dsh-learning-data-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 18px 20px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 14px;
  background: var(--dsh-learning-surface);
  box-shadow: 0 1px 2px rgba(15, 17, 21, 0.03);
}

.dsh-learning-data-card-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dsh-learning-data-card-tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg-muted);
  font-size: 0.68rem;
  font-weight: 500;
  line-height: 1.6;
}

.dsh-learning-data-card-text {
  margin: 0;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.82rem;
  line-height: 1.72;
}

.dsh-learning-data-card-text.dsh-learning-data-card-warning {
  color: var(--dsh-learning-fg);
  font-weight: 550;
}

.dsh-learning-data-card-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-top: 2px;
}

.dsh-learning-data-card-actions .dsh-learning-hint {
  margin: 0;
}

.dsh-learning-import-input {
  display: none;
}

.dsh-learning-import-pick {
  cursor: pointer;
  user-select: none;
}

.dsh-learning-import-pick svg {
  color: var(--dsh-learning-fg-muted);
}

.dsh-learning-import-pick[aria-disabled='true'] {
  opacity: 0.46;
  pointer-events: none;
  cursor: not-allowed;
}

/* ------------------------------------------------------------------------- */
/* 复习 tabs 与到期行                                                        */
/* ------------------------------------------------------------------------- */

.dsh-learning-review-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  align-self: flex-start;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  padding: 3px;
  border: 1px solid var(--dsh-learning-hairline);
  border-radius: 10px;
  background: var(--dsh-learning-soft);
}

.dsh-learning-review-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 32px;
  padding: 4px 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 550;
  line-height: 1.5;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease,
    box-shadow 140ms ease;
}

.dsh-learning-review-tab:hover {
  color: var(--dsh-learning-fg);
}

.dsh-learning-review-tab[aria-selected='true'] {
  background: var(--dsh-learning-surface);
  color: var(--dsh-learning-fg);
  font-weight: 600;
  box-shadow:
    0 1px 2px rgba(15, 17, 21, 0.07),
    0 0 0 1px var(--dsh-learning-border-soft);
}

.dsh-learning-review-tab-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsh-learning-fg) 6%, transparent);
  color: var(--dsh-learning-fg-muted);
  font-size: 0.68rem;
  font-weight: 600;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.dsh-learning-review-tab[aria-selected='true'] .dsh-learning-review-tab-count {
  background: var(--dsh-learning-accent-soft);
  color: var(--dsh-learning-accent);
}

.dsh-learning-review-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.dsh-learning-review-panel[hidden] {
  display: none;
}

.dsh-learning-review-panel-meta {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-height: 20px;
}

.dsh-learning-review-panel-meta .dsh-learning-hint {
  margin: 0;
  font-size: 0.73rem;
}

.dsh-learning-review-empty {
  align-items: flex-start;
}

.dsh-learning-review-empty .dsh-learning-button {
  margin-top: 2px;
}

.dsh-learning-due-item {
  transition: background-color 140ms ease;
}

.dsh-learning-due-item:hover {
  background: color-mix(in srgb, var(--dsh-learning-fg) 2.2%, transparent);
}

.dsh-learning-due-open {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 32px;
  padding: 2px 0;
}

.dsh-learning-due-question {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.dsh-learning-due-arrow {
  flex: 0 0 auto;
  color: var(--dsh-learning-fg-subtle);
  transition:
    color 140ms ease,
    transform 140ms ease;
}

.dsh-learning-due-open:hover .dsh-learning-due-arrow {
  color: var(--dsh-learning-accent);
  transform: translateX(2px);
}

/* ------------------------------------------------------------------------- */
/* 盲测与未解问题的细节                                                      */
/* ------------------------------------------------------------------------- */

.dsh-learning-blind-answer {
  background: var(--dsh-learning-surface);
  border-color: var(--dsh-learning-border-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-blind-answer:hover:not(:disabled) {
  border-color: var(--dsh-learning-border);
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-blind-exit-note {
  margin: 0;
  font-size: 0.74rem;
}

.dsh-learning-blind-latest-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  margin: 0;
}

.dsh-learning-blind-latest-meta .dsh-learning-badge {
  padding: 1px 8px;
  font-size: 0.68rem;
}

.dsh-learning-blind-history {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  margin-top: 4px;
}

.dsh-learning-blind-history-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dsh-learning-blind-history-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--dsh-learning-border-soft);
  border-radius: 12px;
  background: var(--dsh-learning-surface);
}

.dsh-learning-blind-history-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  color: var(--dsh-learning-fg-muted);
  font-size: 0.76rem;
  line-height: 1.6;
}

.dsh-learning-blind-history-meta .dsh-learning-badge {
  padding: 1px 8px;
  font-size: 0.68rem;
}

.dsh-learning-blind-history-item p {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}

.dsh-learning-blind-history-score {
  color: var(--dsh-learning-fg);
  font-size: 0.84rem;
  font-weight: 550;
  line-height: 1.6;
}

.dsh-learning-blind-history-wrong {
  color: var(--dsh-learning-fg-muted);
  font-size: 0.8rem;
  line-height: 1.65;
}

.dsh-learning-unresolved-open {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.dsh-learning-unresolved-open svg {
  width: 13px;
  height: 13px;
}

/* ------------------------------------------------------------------------- */
/* 节点页返回入口                                                            */
/* ------------------------------------------------------------------------- */

.dsh-learning-node-back {
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  gap: 4px;
  min-height: 30px;
  margin-left: -3px;
  padding: 4px 8px 4px 3px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsh-learning-fg-muted);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 500;
  line-height: 1.5;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    color 140ms ease;
}

.dsh-learning-node-back svg {
  width: 14px;
  height: 14px;
  transition: transform 140ms ease;
}

.dsh-learning-node-back:hover {
  background: var(--dsh-learning-soft);
  color: var(--dsh-learning-fg);
}

.dsh-learning-node-back:hover svg {
  transform: translateX(-2px);
}

/* ------------------------------------------------------------------------- */
/* 响应式：新页面与小屏说明弹层                                              */
/* ------------------------------------------------------------------------- */

@media (max-width: 640px) {
  .dsh-learning-thread-item {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding: 14px;
  }
  .dsh-learning-thread-topic {
    align-self: flex-start;
  }
  .dsh-learning-thread-topic-options {
    right: auto;
    left: 0;
  }
  .dsh-learning-thread-topic-trigger {
    max-width: 100%;
  }
  .dsh-learning-topics-panel {
    padding: 14px 12px 2px;
  }
  .dsh-learning-topics-panel .dsh-learning-topic-create .dsh-learning-inline-row {
    flex-wrap: wrap;
  }
  .dsh-learning-topics-panel .dsh-learning-topic-create .dsh-learning-button {
    flex: 1 1 auto;
  }
  .dsh-learning-data-card {
    padding: 14px;
  }
  .dsh-learning-review-tabs {
    width: 100%;
  }
  .dsh-learning-review-tab {
    flex: 1 1 auto;
    justify-content: center;
    padding: 4px 9px;
  }
}

@media (max-width: 560px) {
  .dsh-learning-infotip-panel,
  .dsh-learning-home-info,
  .dsh-learning-infotip-panel-topbar {
    position: fixed;
    top: 60px;
    right: 14px;
    bottom: auto;
    left: 14px;
    z-index: 140;
    width: auto;
    max-width: none;
    max-height: min(66vh, 460px);
  }
}
`;
