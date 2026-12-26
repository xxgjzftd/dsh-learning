/**
 * Client 可引用的无 Zod 模块入口。
 *
 * 只导出类型、常量、错误码表、日期调度、Markdown 投影与链接校验、引文匹配、图示文字替代与只读派生。
 * Host 专用 schema、校验与变更归约不从本入口导出。Client 不得从 `index.ts` 引用运行时值。
 */

export * from "./constants";
export * from "./types";
export * from "./errors";
export * from "./protocol";
export * from "./dates";
export * from "./markdown";
export * from "./grammar";
export * from "./diagram";
export * from "./derive";
export * from "./state";
