# 运行时契约测试

`pnpm test:contract` 在真实的 DSH 最小 Cordis 组合上验证回答 Agent 运行时、`learning-answer` 预设、工具白名单、文件与终端沙箱边界、权限审批以及会话与实验目录生命周期。测试不挂载完整 Host，不读取用户 profile，不调用真实模型或外部网络。

## 真实组合

`support/real-dsh.ts` 用真实 `@deepseek-ai/cordis`、`cordis-plugin-loader` 启动以下真实插件。

- Agent 循环与会话包含 `dsh-llm`、`dsh-session-store`、`dsh-session-projection`、`dsh-system-prompt`、`dsh-agent`、`dsh-agent-loop`、`dsh-agent-default-model`、`dsh-session-query-sqlite`（仅内存 `:memory:`，`openAt: 'never'`）。
- 预设包含 `dsh-agent-preset-registry`、`dsh-agent-preset` 与随包 `learning-answer` 配置（persona、working-directory-context、time-context、latest-reminder、tool-registry-native、tool-fs、tool-fs-search、当前平台终端工具、tool-web、compaction-basic、tool-result-pruner）。Windows 下为 `tool-pwsh`，POSIX 下为 `tool-bash`。预设直接读取包根 `cordis.patch.yml` 的 `preset-learning-answer` 行，并按当前平台物化 `!!js` 条件后交给真实 `dsh-agent-preset`，不在测试中维护配置副本。
- 工具与沙箱包含 `dsh-tools`、`dsh-tool-registry-native`、`dsh-tool-fs`、`dsh-tool-fs-search`、`dsh-tool-pwsh`、`dsh-tool-web`、`dsh-web`、`dsh-fs-local`、`dsh-fs-sandbox`、`dsh-pwsh-local`、`dsh-pwsh-sandbox`、`dsh-sandbox-local`、`dsh-sandbox-policy`、`dsh-jobs-local`、`dsh-subprocess-local`、`dsh-shell-env`、`dsh-token-meter`。
- 权限与审批包含 `dsh-permission-presets`、`dsh-user-approval`。
- 会话数据中，`ArraySessionData` 由生产 `DshAgentRuntime` 创建，`ctx.sessionData` 使用 `dsh-agent-loop-testkit` 的 `MemorySessionDataService`。

加载预设前会校验 YAML 的预设 id、固定插件行、`tool-registry-native` 的 `allow` 与 `ANSWER_TOOL_NAMES` 一致、两个终端工具的后台运行与超时转后台禁用配置、平台禁用标记、关键工具开关，以及 persona 对 workspace-write 边界的表述。任一漂移都会使契约测试在启动组合前失败。`support/real-dsh.ts` 对 `!!js` 的求值与 DSH Loader 挂载随包补丁时一致。

每个用例在仓库 `.tmp/contract-runs/` 下创建独立夹具目录，并在结束时删除。回答实验目录位于夹具的临时 `$DSH_HOME/cache/dsh-learning/answer-sandboxes/<runId>`。文件与终端调用在该目录内真实执行。终端使用 DSH 的真实 Windows ACL 受限执行器，文件写入使用 DSH 真实的 `workspace-write` 围栏。夹具的“根外”路径位于仓库 `.tmp` 下，不在 `os.tmpdir()` 中，因此不会与 DSH 允许的平台临时目录重叠。

## 替身范围

- 模型使用 `support/scripted-llm.ts` 的 `ScriptedLlmAdapter` 实现真实 `LlmAdapter`，按脚本产生真实 DSH `StreamChunk`，记录 `GenerateOptions`（系统提示、消息历史、工具声明）。测试从不连接模型提供方。
- 网页提供方由 `support/web-double.ts` 通过真实 `ctx.web.registerSearchProvider` / `registerFetchProvider` 注册确定性提供方，可控制结果、`ready()` 与抛错。真实 `dsh-web` 负责选择与就绪检查，真实 `web_search`/`web_fetch` 执行工具。
- AnswerAgent 计时与竞争由 `answer-agent.contract.test.ts` 用窄 `AgentRuntime` 替身与 Vitest 假时钟驱动 `AnswerAgent` 的修复、超时、取消与清理排序。真实 `DshAgentRuntime` 的取消、超时与清理另由真实组合用例覆盖。
- 事件映射组合由 `tool-result-mapping.contract.test.ts` 使用真实 `DshAgentRuntime`、真实 Agent Loop 与真实 Session。模型请求保持在流式挂起状态，测试向活动 Session 追加真实 `SessionEvent`（`surfaceOp: 'append'`），覆盖真实 Loop 自身不会产生的旧 turn 结果、乱序结果、错配错误结果与混合 assistant 块。普通 turn、真实工具执行和真实修复轮次由 `answer-runtime.contract.test.ts` 的脚本化模型走完整个 Loop。

## 测试文件

| 文件 | 覆盖 |
| --- | --- |
| `answer-runtime.contract.test.ts` | 真实 Loop 覆盖 web/文件/终端工具、`web_search`/`web_fetch` 失败立即终止、成功正文含 error 不误判、文件与终端错误（含终端超时）不终止、reasoning 与多 text 块、无最终文本修复、非法链接修复、一次修复耗尽、提供方错误、用户取消、10 秒总时限 504、会话头、live/persisted 与清理。 |
| `answer-agent.contract.test.ts` | `AnswerAgent` 窄接口覆盖首次成功、同句柄一次修复、修复耗尽、无最终文本、不可用/取消/网页失败映射、取消与超时优先级、超时期间/开始时迟到句柄、慢清理等待、`dispose()` 中止全部运行。 |
| `runtime-preflight.contract.test.ts` | `fs.sandboxMode`/`shell.sandboxMode` 缺失、无网页提供方或 ready 为假、默认模型缺失、预设缺失/损坏/挂载失败、`permissionPresets.set`/`approval.setPolicy`/策略或审批不符、工具读取失败、缺工具、多工具、终端后台参数、二次读取失败、`tools.restrict` 失败、pre-step 变化、实验目录创建失败、Agent 创建或 setup 失败及清理。 |
| `sandbox-boundary.contract.test.ts` | 真实 `write`/`read` 与终端覆盖根外写入拒绝、根外读取成功、平台临时目录与额外可写根写入成功、终端根内写入成功而根外写入拒绝、本机环回网络不被隔离。 |
| `sandbox-cleanup.contract.test.ts` | 启动清理 24 小时边界、近期与活动目录保留、缺失根目录、runId 校验、清理失败诊断不改变成功或失败结果。 |
| `tool-result-mapping.contract.test.ts` | 旧 turn 结果忽略、按 `toolCallId` 乱序关联、错配错误结果保守失败、`web_fetch` 顶层 `error`、最终消息仅取最后一条 assistant、混合 tool-call/text、reasoning-only、空文本、多 text 顺序拼接、非完成 turn 终态（error/blocked/max-tokens/interrupted/aborted）。 |

## 边界与未覆盖

- 不启动完整 Host 插件、HTTP 路由、存储与 profile。`answerAgentTimeoutMs` 配置 schema 由单元测试覆盖；插件行停用由 DSH 配置加载机制保证，本套件未做装载层测试。
- Windows 上只执行 `pwsh` 与 Windows ACL 沙箱。`bash`、bwrap/Landlock 分支未在本机执行。
- “缺少 turn 终态”由真实 `whenIdle()` 兜底路径处理，真实 Loop 总会写入 `turn/end`，本套件未构造该异常。
- 真实模型、真实网页提供方与真实 DSH 侧栏隐藏仍属真实页面 smoke，本套件以真实最小 Cordis 组合覆盖运行时的可执行契约，不再需要另外的契约探针脚本。发布前按 `docs/testing.md` 在真实 DSH 页面执行 Q-003.2 等 smoke。

## 依赖说明

新增的开发依赖包括 `@deepseek-ai/cordis`、`@deepseek-ai/cordis-plugin-loader`、`@deepseek-ai/cordis-plugin-group`、`@deepseek-ai/dsh-base`（提供 DSH 运行时依赖闭包与 Loader 解析基址）、`@deepseek-ai/dsh-agent-preset`、`@deepseek-ai/dsh-persona`、`@deepseek-ai/dsh-time-context`、`@deepseek-ai/dsh-latest-reminder`、`@deepseek-ai/dsh-agent-loop-testkit`。`yaml` 用于解析 `cordis.patch.yml`。`@deepseek-ai/dsh-brand` 仅由契约测试导入 `brandString`，保留在 `devDependencies`，不列为 Host peer 依赖。`pnpm-workspace.yaml` 的 `allowBuilds` 明确拒绝 `koffi`、`node-pty`、`protobufjs` 与 `@deepseek-ai/dsh-subprocess-local` 的安装脚本。`node-pty` 自带 win32-x64 预构建，其余脚本在 Windows 上不是本契约执行所需。
