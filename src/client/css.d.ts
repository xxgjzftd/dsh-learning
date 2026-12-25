/** 构建与测试工具将真实 CSS 文件以文本形式导入。 */
declare module '*.css?raw' {
  const css: string;
  export default css;
}
