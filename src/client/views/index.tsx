/**
 * Client 学习视图的公开入口。
 *
 * 只导出 `LearningPage`。控制器通过 keyed `main` 注入 `useLearning` 选择器与
 * `actions`，页面不接收 Cordis 上下文或整个控制器。页面根组件负责合并注入页面样式、
 * 图示样式与安全 Markdown 样式。
 */
export { LearningPage } from './learning-page';
export { LearningPage as default } from './learning-page';
