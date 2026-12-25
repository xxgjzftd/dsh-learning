// DSH 的插件加载器直接读取包根 index.js。此处保留源码入口，实际实现由
// pnpm build 生成的 dist/index.js 提供，构建产物不入库。
export * from './dist/index.js'
