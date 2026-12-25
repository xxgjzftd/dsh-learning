/**
 * `learning` 命名空间的中文词条。
 *
 * DSH 的 `zh` 与 `en` 基线都注册同一份中文词条。视图可以使用 locale 注入的 `t`，也可以
 * 直接使用项目固定的中文文案。两个基线的可见文字保持中文。
 */

const dictionary = {
  panel: '学习',
  pageTitle: '学习',
  overview: '学习总览',
  threads: '学习脉络',
  unresolved: '未解问题',
  dueReview: '到期复习',
  reviewCenter: '复习',
  reviewQueue: '全部复习问题',
  blindTest: '盲测',
  blindResult: '盲测记录',
  topics: '分类',
  topicFilter: '分类筛选',
  allTopics: '全部分类',
  uncategorized: '未分类',
  data: '数据',
  exportData: '导出学习数据',
  importData: '导入学习数据',
  importConfirmTitle: '确认导入学习数据',
  importConfirm: '确认导入',
  importNotice: '导入将替换当前全部学习数据，当前未保存草稿与进行中的生成会在导入成功后清除。',
  loading: '正在加载学习数据',
  generating: '正在生成',
  saving: '正在保存',
  cancel: '取消',
  retry: '重试',
  confirm: '确认',
  close: '关闭',
  submit: '提交',
  empty: '暂无内容',
  addedToReview: '已加入复习',
  notApplicable: '当前内容不适合生成图示',
  readOnly: '当前草稿只读，请先确认保存结果',
  queryToConfirm: '查询确认',
  viewResult: '查看结果',
  dismiss: '关闭',
} as const;

/** `learning` 命名空间的词条键。 */
export type LearningLocaleKey = keyof typeof dictionary;

/** 供 `ctx.locale.register('learning', ...)` 使用的基线词典。 */
export const learningLocale: { zh: Record<LearningLocaleKey, string>; en: Record<LearningLocaleKey, string> } = {
  zh: dictionary,
  en: dictionary,
};
