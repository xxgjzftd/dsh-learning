/**
 * `@local/dsh-learning` 共享领域模型完整入口。
 *
 * Host 与测试可从本入口引用实体、协议、Zod schema、校验与纯归约。Client 的运行时依赖应从
 * `./pure` 引用，避免加载 Zod、Markdown 解析器与变更归约。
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
export * from "./schema";
export * from "./validation";
export * from "./mutations";
