/**
 * `learning` 命名空间的中文词条。
 *
 * 目前仅侧栏入口读取 `panel`；视图使用项目固定的中文文案。`zh` 与 `en` 基线保持同一份中文。
 */

const dictionary = { panel: '学习' } as const;

/** 供 `ctx.locale.register('learning', ...)` 使用的基线词典。 */
export const learningLocale = { zh: dictionary, en: dictionary };
