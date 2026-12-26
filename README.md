# dsh-learning

`@local/dsh-learning` 是 DeepSeek Harness（DSH）的本地学习插件。它在独立的学习视图中逐层追问、查看图示、进行复述讲解，以学习脉络组织学习路径，并把回答转化为间隔复习问题。

## 功能

- 学习入口、首页提问与直接或带锚点的追问，以学习脉络组织完整学习路径。
- 回答 Agent 通过 `learning-answer` 预设自主使用网页、文件与终端工具，每次回答使用独立实验目录。
- 图示解释、复述评判、摘要回写与复习问题生成。
- 到期复习与全部复习问题、三档间隔复习、盲测与盲测记录。
- 学习脉络列表、分类筛选与分类管理、删除学习脉络、未解问题页与学习概况。
- 数据页导出与导入，归档含 JSON 学习数据与 Markdown 阅读版。
- 全部学习数据保存在本机 DSH 存储中，不修改普通 DSH 会话。

回答 Agent 默认不设总时限，与 DSH 普通会话一样可由用户取消，并受工具级时限与提供方流空闲超时约束。如需额外的硬上限，可在插件配置中用 `answerAgentTimeoutMs` 设为 10000 至 600000 毫秒。

## 开发

要求 Node.js >=24.22.3、pnpm 12.x 与 DSH 0.3.x（当前基线 0.3.0-rc.5）。

| 命令 | 用途 |
| --- | --- |
| `pnpm build` | 构建 `dist/index.js`、`dist/client.js` 与对应 source map |
| `pnpm check` | 校验 Host 导出、Client 入口与 source map、locale、依赖、图标与预设配置 |
| `pnpm verify` | 执行 `pnpm build` 与 `pnpm check` |
| `pnpm lint` | 执行 TypeScript 与 Oxlint 检查 |
| `pnpm test:unit` | 单元测试 |
| `pnpm test:system` | 系统测试 |
| `pnpm test:contract` | 回答 Agent 的 DSH 运行时契约测试 |
| `pnpm format` | 格式化源码、CSS、脚本、配置与 docs 文档 |

构建产物位于 `dist/`，包括 `dist/index.js`、`dist/index.js.map`、`dist/client.js` 与 `dist/client.js.map`，不入库，由 `pnpm build` 生成。根目录 `index.js` 是 DSH 插件加载器要求的源码入口，只负责转导出 `dist/index.js`。克隆仓库后先执行 `pnpm install` 与 `pnpm verify`，再加载到 DSH。

### 开发流程

- Host 改动（`src/host/**`、包清单与 `cordis.patch.yml`）需要重新组合插件行或重启 DSH 后生效，`src/host/**` 改动先执行 `pnpm build`。
- Client 改动（`src/client/**`）执行 `pnpm build` 后，已打开的 DSH Web 页面可由 Client HMR 重载 `dist/client.js`，无需重启 Host。重载会重置插件内的 React 状态。仓库不提供文件监听或根 HMR 配置，每次修改后需手动执行 `pnpm build`。
- 界面样式位于 `src/client/styles/`，按页面与职责拆分为真实 CSS 模块。`styles/index.ts` 是唯一样式入口与加载顺序，全局设计令牌在 `tokens.css` 定义。构建时以 `?raw` 导入并注入页面，不生成独立 CSS 产物。

使用 DSH 的插件管理安装本目录后，插件随包提供 `learning-answer` 回答预设。界面语言固定为中文，`locale/en.json` 与 `locale/zh.json` 均提供中文元数据，使任意 DSH 界面语言下的入口保持中文。

## 边界说明

回答 Agent 的工具调用遵循 DSH 权限与沙箱语义。`workspace-write` 只对文件写入和终端文件效果施加围栏，写入边界为本次回答的实验目录、DSH 允许的临时目录与已配置的额外可写根。读取本地文件、目录枚举、终端网络访问与进程可见性**不**由该模式隔离，Windows 下文件工具可写工作目录、额外可写根与平台临时目录。终端仅可写工作目录与 DSH 会话私有临时目录，额外可写根与平台临时目录授权不继承。实验目录不是读取、网络或进程隔离边界。每次回答的独立实验目录如下。

```text
$DSH_HOME/cache/dsh-learning/answer-sandboxes/<runId>
```

回答成功、失败、取消或超时后，插件尝试清理自己创建的实验目录。超过 24 小时的遗留目录在下一次启动时清理。DSH 管理的临时目录按其生命周期管理，实验文件不会进入学习数据或导出。

详细设计见 [产品文档](docs/product.md)、[架构文档](docs/architecture.md)、[系统测试文档](docs/testing.md) 与 [运行时契约测试](tests/contract/README.md)。`research/` 保存前期设计草案与学习方法证据调研，仅作历史溯源，不属于当前规范。
