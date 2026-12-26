# 工程约定

## 技术栈

| 类别                | 技术                                                                                           | 版本                                 |
| ------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------ |
| 宿主                | DSH                                                                                            | 0.3.0-rc.5                           |
| 语言                | TypeScript                                                                                     | 6.0.x                                |
| 运行时              | Node.js                                                                                        | 24.x（DSH 内置 24.22.3）             |
| 界面                | React                                                                                          | 19.3.x                               |
| Markdown 渲染与投影 | `react-markdown`、`unified`、`remark-parse`、`remark-gfm`、`mdast-util-to-string`              | 10.1.x、11.0.x、11.0.x、4.0.x、4.0.x |
| 构建                | esbuild                                                                                        | 0.28.x                               |
| 数据校验            | Zod                                                                                            | 4.6.6                                |
| 持久化              | DSH `storageDomain`（JSON 后端）                                                               | 0.3.0-rc.5                           |
| 模型调用            | DSH `ctx.llm` 与 `agentDefaultModel`                                                           | 0.3.0-rc.5                           |
| 回答 Agent          | DSH Agent Loop、`agentPresets`、`sessionData`、`tools`、`web`、`permissionPresets`、`approval` | 0.3.0-rc.5                           |
| 图示布局            | `@dagrejs/dagre`                                                                               | 3.1.5                                |
| 压缩归档            | `fflate`                                                                                       | 0.8.x                                |
| 包管理              | pnpm                                                                                           | 12.x                                 |
| 测试                | Vitest                                                                                         | 4.1.x                                |
| 组件测试            | jsdom、Testing Library                                                                         | jsdom 31.x、Testing Library 16.3.x   |
| 静态检查            | TypeScript、Oxlint                                                                             | TypeScript 6.0.x、Oxlint 1.x         |
| 格式化              | Prettier                                                                                       | 3.x                                  |

## 命名

- **目录**：kebab-case。源码按 `src/host`、`src/client`、`src/shared` 划分。单元测试目录镜像生产源码目录，系统测试位于 `tests/system/`，契约测试位于 `tests/contract/`。
- **文件**：kebab-case。React 组件文件使用 kebab-case，导出组件名使用 `PascalCase`。单元测试文件与源文件同名并以 `.test.ts` 或 `.test.tsx` 结尾。系统测试按 `NN-名称.test.tsx` 命名。契约测试以 `.contract.test.ts` 结尾。
- **代码标识符**：类型与组件用 `PascalCase`，函数与变量用 `camelCase`，常量用 `UPPER_SNAKE_CASE`。CSS 类名统一以 `dsh-learning-` 为前缀。
- **界面术语**：用户可见文案采用 `docs/concepts.md` 的当前名称，如「学习脉络」「分类」「未分类」「复习」「全部复习问题」「盲测记录」。既有代码标识符（如 `InquiryTree`、`Topic`、`topicId`）保持稳定，不随界面改名而重命名。

### 样式

- **文件与模块**：真实 CSS 文件放在 `src/client/styles/`，按页面或职责命名，例如 `home.css`、`node.css`、`review-center.css`。样式只以真实 CSS 文件维护，不写入 TS 模板字符串，不设置覆盖层。单个 CSS 文件控制在约 450 行以内。
- **入口与顺序**：`src/client/styles/index.ts` 是唯一样式入口，以 `?raw` 导入 CSS，按数组顺序拼接为 `learningStyles`。加载顺序只在此处维护。新增模块必须在此登记，不得依赖文件系统顺序或后置覆盖。
- **令牌**：全局 `--dsh-learning-*` 设计令牌与浅色与深色主题在 `tokens.css` 定义。Markdown 与图示可在自身作用域声明组件私有变量，不跨模块消费。颜色优先引用令牌。令牌定义、透明遮罩、阴影与强调色上的文字或图标可在所属模块内使用明确字面色值。
- **作用域**：CSS 类名统一使用 `dsh-learning-` 前缀，样式只作用于学习视图。禁止全局元素选择器、`!important` 与跨模块的通用选择器修改。
- **JS 接线**：构建由 `scripts/build.mjs` 的 esbuild 插件把 `.css?raw` 读取为文本。Vitest 启用 `css: true`，`src/client/css.d.ts` 提供 `*.css?raw` 类型声明。

## 开发命令

| 命令                 | 用途                                                                   |
| -------------------- | ---------------------------------------------------------------------- |
| `pnpm build`         | 构建 Host 入口 `dist/index.js` 与 Client 入口 `dist/client.js`         |
| `pnpm check`         | 校验 Host 导出、Client 入口与 source map、locale、依赖、图标与预设配置 |
| `pnpm verify`        | 执行 `pnpm build` 与 `pnpm check`                                      |
| `pnpm lint`          | 静态检查（Oxlint 与 TypeScript 类型检查）                              |
| `pnpm test:unit`     | 单元测试                                                               |
| `pnpm test:system`   | 系统测试                                                               |
| `pnpm test:contract` | 回答 Agent 的 DSH 运行时契约测试                                       |
| `pnpm format`        | 格式化源码、CSS、脚本、配置与 docs 文档                                |

构建产物位于 `dist/`，包括 `dist/index.js`、`dist/index.js.map`、`dist/client.js` 与 `dist/client.js.map`，不入库，由 `pnpm build` 生成。根目录 `index.js` 是 DSH 加载器要求的源码入口，只转导出 `dist/index.js`。克隆仓库后先执行 `pnpm install` 与 `pnpm verify`。

## 提交规范

- **格式**：`type(scope): 标题`。
- **类型词表**：`feat`、`fix`、`docs`、`refactor`、`test`、`chore`。
- **标题语言与长度**：中文，不超过 50 个字符。
- **正文要求**：说明变更原因与影响，不重复标题。
- **关联编号**：正文末尾写 `关联 F-001`、`关联 Q-001` 等对应编号。

## 规则例外

| 规则                           | 例外                                                                                            | 理由                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 单文件超过约四百行时按模块拆分 | `docs/testing.md` 保留单文件，超过四百行                                                        | 41 个场景共用同一测试分层、发布门槛、环境约定与上下文矩阵，拆分后编号与门槛会分散，单文件便于连续核对。 |
| 单文件超过约四百行时按模块拆分 | 样式模块按页面或职责拆分，单个 CSS 文件不超过约 450 行                                         | 页面与编辑区的样式通常需要 200 至 450 行保持可读。样式按职责拆分，不设置覆盖层。                       |
| 测试目录与生产源码目录镜像     | 系统测试集中在 `tests/system/`，契约测试集中在 `tests/contract/` 并以 `*.contract.test.ts` 命名 | 系统测试按场景编号组织。契约测试以真实 DSH 运行时契约为边界，不归属单个源码模块。                       |
| 项目文档放在 `docs/` 目录      | 历史设计草案与证据调研保存在 `research/`                                                        | 历史材料只供溯源，不属于当前产品、架构、概念或验收规范，`research/README.md` 声明其非规范。             |
