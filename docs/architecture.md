# 架构文档

## 模块

### 共享领域模型（`src/shared`）

- **职责**：定义学习数据、接口协议与跨端规则，包括实体、枚举、变更、生成任务、图示规格、日历调度、只读派生和错误码。
- **依赖**：不依赖 Node、DOM、React 或 DSH。Client 只引用类型与不依赖 Zod 的纯函数，Host 与测试加载 Zod schema。
- **公开接口契约**：
  - 类型：`LearningState`、`LearningData`、`LearningSnapshot`、`Topic`、`InquiryTree`、`LearningNode`、`AnswerVersion`、`Anchor`、`SupplementRecord`、`RetellRecord`、`DiagramRecord`、`ReviewQuestion`、`ReviewRecord`、`BlindTestRecord`。
  - 协议：`Mutation`、`GenerationTask`、`GenerationResult`、`ErrorCode`、`LearningSnapshot`，以及查询、提交、生成、导入的请求类型与 `GenerateData`、`CommitData`、`ImportData` 等数据形状。HTTP 响应包络由 Host 组装，Client 手工解析。
  - 纯函数：`dateKeyInTimeZone`、`addCalendarDays`、`nextReviewSchedule`、`getNodeTrail`、`deriveTreeSummary`、`deriveUnresolvedNodes`、`deriveDueQuestions`、`deriveReviewQueue`、`countBlindTestItems`、`sortBlindTestsNewestFirst`、`deriveLatestBlindTest`、`validateDiagramSpec`、`validateAnswerLinks`、`describeDiagram`、`answerPlainText`、`normalizePlainText`、`matchAnchorQuote`、`matchFocusQuote`。
  - `answerPlainText` 是唯一的可见文本投影：使用 `unified`、`remark-parse`、`remark-gfm` 解析 Markdown AST，按文档顺序合并标题、段落、列表项、表格单元格、引用、链接文字、图片替代文本、行内代码、代码块与脚注内容，去掉格式标记与原始 HTML，再做 NFKC 与空白折叠。Client 的 `react-markdown` 使用同一解析链。渲染时跳过原始 HTML 并把图片降级为替代文本。引文按输入原文保存，比较时统一经 `normalizePlainText` 处理。Host 以该投影校验锚点、引文、概念与数值，Client 以 jsdom 渲染的可见文本做一致性测试。锚点与焦点的引文匹配由 `src/shared/grammar.ts` 的 `matchAnchorQuote`、`matchFocusQuote` 统一判定，validation、mutations 与生成上下文各自保留错误码、issue 路径与中文错误文案。`direct` 锚点不参与引文匹配，仅校验来源回答版本与父节点关系。
  - 时间表示：时刻字段统一为 UTC ISO 8601，`DateKey` 为本地日历日 `YYYY-MM-DD`，`timeZone` 为 IANA 名称。界面展示时刻使用浏览器本地时区的 `YYYY-MM-DD HH:mm`，日历日保持 `YYYY-MM-DD`，不改变存储值。
  - 派生口径：未解问题是 `understanding` 为 `not_understood` 或 `deferred` 的节点，按 `createdAt` 降序、`id` 升序排列。到期问题是 `dueOn <= today` 的复习问题，按 `dueOn`、`createdAt`、`id` 升序排列。全局未解数是节点数，全局到期数是问题数。每条学习脉络按 `treeId` 汇总同口径。首页「最近学习脉络」按最新节点时间倒序取最多 3 条。分类筛选只作用于学习脉络页的学习脉络列表，不改变未解、到期、全部复习问题、盲测候选与全局计数。盲测记录按完成时间倒序排列，完成时间相同按数组后追加者优先。最近一次盲测取该顺序的首条，不依赖数组末位。
  - 常量：概念与建议追问上限均为 3，盲测题数为 3 至 5，复习间隔上限为 180 天，JSON 与导入请求大小上限，图示结构上限。未解判定由 `UNRESOLVED_UNDERSTANDING_STATES` 单处声明，展示顺序与评分提示引用对应的共享常量。

### Host 学习服务（`src/host/learning`）

- **职责**：提供学习数据的唯一读写入口，负责打开存储、初始化、串行写入、revision、操作回执、失败恢复、领域不变量、三档日历日调度与导入替换。F-001 至 F-013 的数据状态与 Q-001 由该服务保证。
- **依赖**：共享领域模型、`ctx.storageDomain`、可注入的时钟与 ID 来源。
- **公开接口契约**：
  - `LearningStore.open()` 与 `close()`。打开 `dsh_learning` domain，读取并校验 `main` 记录。无记录时使用 revision 为 0 的空状态，不写入空数据。打开失败时服务保持不可用，不能覆盖原数据。
  - `LearningStore.snapshot(timeZone)` 返回 `LearningSnapshot`，包含当前状态、revision、Host 按给定时区计算的 `today`。
  - `LearningStore.commit({ requestId, expectedRevision, timeZone, mutation })` 串行执行回执重放、revision 校验、纯归约、全量校验与一次 `put('main', next)`，成功后返回新快照与本次结果。
  - `LearningStore.importData({ requestId, expectedRevision, timeZone, data })` 校验后以一次写入替换数据，`revision` 取当前值加一，并清空旧回执。
  - 结果按变更返回新建或变更的 `treeId`、`nodeId`、`answerVersionId`、`diagramId`、`retellId`、`supplementId`、`reviewQuestionId`、`reviewRecordId`、`blindTestId`、`topicId` 及 `dueOn`。
  - 写入拒绝时关闭重开存储并核对结果。若读到本次 `requestId` 回执，则按成功返回原结果与当前快照。若确认写入未发生，返回可重试的 `STORAGE_FAILED`。若无法重开、读取或判定，返回 `STORAGE_UNAVAILABLE` 且 `details.outcome` 为 `unknown`，客户端必须先查询确认，不能换新 `requestId` 重写。所有变更使用同一 operation hash 规则，hash 覆盖 `timeZone`。

### Host 生成服务（`src/host/generation`）

- **职责**：按任务从当前快照构造最小上下文，调用用户当前默认模型或回答 Agent，产出并校验严格 JSON 草稿。该服务不写学习状态。
- **依赖**：共享领域模型、Host 学习服务的只读快照、Host 回答 Agent、`ctx.llm`、`ctx.agentDefaultModel`。
- **公开接口契约**：
  - `generate({ expectedRevision, task, input }, signal)` 先核对 revision 与任务前提，再组装上下文。生成前后 revision 改变时返回冲突，不返回过期草稿。
  - 生成是请求范围内的非流式调用，不建立持久任务或生成队列。Client 等待期间显示进行中并可取消，取消后不返回草稿。
  - 任务与输入：
    - `answer-initial`：`{ question }`，返回 `{ markdown, concepts, suggestedQuestions }`。
    - `answer-followup`：`{ parentNodeId, anchor, question }`，返回同 `answer-initial`。
    - `answer-reexplain`：`{ nodeId, baseAnswerVersionId }`，返回同 `answer-initial`。
    - `diagram`：`{ nodeId, answerVersionId, focus? }`，返回 `{ applicable: false, reason }` 或 `{ applicable: true, spec }`。
    - `retell-evaluate`：`{ nodeId, answerVersionId, explanation }`，返回 `{ verdict, basis, issues, insufficientEvidence }`。
    - `summary-draft`：`{ nodeId, baseAnswerVersionId }`，返回 `{ text }`。
    - `review-draft`：`{ nodeId, sourceAnswerVersionId }`，返回 `{ question, referenceAnswer, explanation }`。
  - 回答生成任务为 `answer-initial`、`answer-followup`、`answer-reexplain`，由 Host 回答 Agent 运行 DSH Agent 循环，模型可在过程中决定是否及如何调用 DSH 预设工具。其余任务直接经 `ctx.llm` 生成，不传工具，不创建 Agent。
  - 上下文范围：`answer-initial` 只发送根问题。`answer-followup` 发送根至父节点的问题链、父回答版本与当前追问。带锚点时另发锚点引文与上下文，`direct` 不发锚点段。`answer-reexplain` 发送当前问题、节点来源与活动回答。`diagram` 发送节点问题、目标回答与所选句。`retell-evaluate` 发送节点问题、节点来源、目标回答与用户讲解。`summary-draft` 发送父节点问题、当前问题与回答。带锚点时另发锚点，`direct` 不发锚点段。`review-draft` 发送节点问题、节点来源与活动回答。回答 Agent 的系统提示、工具定义与运行提示由学习回答预设固定提供。Host 不向回答 Agent 的系统提示、工具定义、运行提示或任务消息注入当前任务之外的学习上下文，其他分支、其他学习脉络、复习记录、盲测、分类名与视图状态不进入 Host 注入的任务消息。模型自行生成的网页查询与本地读取遵循 DSH 权限，不由此项约束。
  - 直接生成任务在每次生成开始时从 `ctx.agentDefaultModel.currentSelection()` 读取默认模型。调用经 `ctx.llm.prepareCall` 与 `BlockAssembler`，必须实际观察到终态 `finish` 块且原因为 `stop`。允许并忽略 `reasoning` 块，只从非空 `text` 块提取可见文本。缺少非空文本、出现 `tool-call` 或其他不支持块、终态不是 `stop`、只有 `reasoning` 均视为失败，不能接受 `BlockAssembler` 的缺省回退。取消与超时通过 `AbortSignal` 传播。
  - 输出处理：提取单个 JSON 对象，执行 Zod 与业务校验。回答任务的无效输出由回答 Agent 在同一内部会话中最多修复一次，仍失败则不返回草稿。直接生成任务失败时携带任务上下文、上次输出与错误列表最多修复一次，仍失败则不返回草稿。输出结构不得包含改写后的用户讲解、HTML、SVG 或 Mermaid。回答中的外部资料链接保持为 Markdown 链接，作为回答版本文本的一部分保存和导出。

### Host 回答 Agent（`src/host/generation/answer-agent.ts`）

- **职责**：通过 DSH Agent Loop 执行 `answer-initial`、`answer-followup` 与 `answer-reexplain`，允许模型按需调用 DSH 预设工具，产出回答草稿。该服务不写学习状态，不持久化内部会话。
- **依赖**：`ctx.agents`、`ctx.agentPresets`、`ctx.sessionData`、`ctx.tools`、`ctx.web`、`ctx.fs`、`ctx.shell`、`ctx.sandboxPolicy`、`ctx.permissionPresets`、`ctx.approval`、`ctx.agentDefaultModel`，以及 DSH 的 `@deepseek-ai/dsh-agent`、`@deepseek-ai/dsh-session`、`@deepseek-ai/dsh-session-data`、`@deepseek-ai/dsh-llm` 共享包。
- **公开接口契约**：
  - `AnswerAgent` 为 Host 生成服务提供回答运行接口。每次调用只服务一个回答任务，接收任务上下文、固定输出契约、校验回调与 `AbortSignal`，返回经过校验的回答草稿或错误。生产实现封装 DSH Runtime。内部以 `AgentRuntime` 窄接口隔离内存会话、预设挂载、有效工具枚举、轮次等待、取消与销毁，使自动测试可注入确定性事件序列。生成服务测试可注入返回固定草稿的 `AnswerAgent` 替身。
  - 回答 Agent 固定使用随包 `learning-answer` 预设，不提供预设覆盖配置。配置只有可选 `answerAgentTimeoutMs`（省略或 0 表示不设总时限，正整数 10000 至 600000 时启用硬上限）。Config 校验拒绝越界或非整数时限，非法配置使插件行不激活且不注册路由。计时从读取模型选择前开始，覆盖实验目录创建、预设解析与挂载、会话创建、权限设置、工具校验、初次轮次与修复轮次。清理仍须等待。读取模型选择失败返回 `MODEL_NOT_CONFIGURED`。学习回答预设解析或挂载失败、工具白名单不符合、工具白名单读取失败、权限或沙箱设置失败、实验目录创建失败，或创建前未检测到已注册的网页搜索或网页读取提供方、以所选模型 `provider` 进行的认证就绪检查失败时，返回 `AGENT_UNAVAILABLE`。公开接口的就绪检查只作快速失败，不能证明提供方选择在执行时一定成功，运行期以工具结果错误为准。必需服务缺失由硬 `inject` 阻止插件激活，不在运行期返回该错误。
  - 每次回答创建独立的内存 SessionData、一次性 Agent 与独立实验目录，不复用其他回答或节点的会话或目录。内部会话头固定记录 `learning-answer` 预设、`origin: 'subagent'` 与 `cwd` 为实验目录，不设置 `parentSession`、种子或持久化后端。会话使用 `ArraySessionData`，不进入 `$DSH_HOME/sessions`，不经导出或学习数据保存。实验目录位于 `$DSH_HOME/cache/dsh-learning/answer-sandboxes/<runId>`，不是学习数据或导出内容。
  - Agent 通过 `ctx.agents.createFromData(data, { mode: 'create', agentOptions, setup, signal })` 创建。`setup` 安装模型切换提示并调用 `ctx.agentPresets.mount(agentCtx, presetId)` 挂载学习回答预设。`agentOptions` 取自 `agentDefaultModel.currentSelection()`。学习回答预设由插件 `cordis.patch.yml` 插入，id 固定为 `learning-answer`。其插件组合为 persona、working-directory-context、time-context、latest-reminder、带工具白名单的 tool-registry-native、tool-fs（关闭 readImage）、tool-fs-search、当前平台终端工具（关闭 run_in_background 与超时转后台）、tool-web、compaction-basic 与 tool-result-pruner。预设不包含 agent-instructions、子代理、工作流、计划、目标、技能、定时任务、用户提问、插件管理或 Cordis 工具。
  - **权限与沙箱边界**：DSH `workspace-write` 只对文件写入与终端文件效果施加围栏。写入根由工具与平台决定。在 Windows 上，文件工具可写 Session 工作目录、配置的额外可写根与平台临时目录。终端可写 Session 工作目录与 DSH 会话私有临时目录，不获得额外可写根与平台临时目录授权。其他平台由 DSH 对应沙箱后端决定。读取、目录枚举、命令的网络访问与进程可见性不受该模式隔离。Windows 执行属于 DSH 声明的部分强制。实验目录是本次回答的工作目录，不是完整隔离容器。Host 不承诺阻止本地读取、网络访问，也不承诺清理 DSH 管理的临时目录。这些边界在任务说明和文档中如实呈现。
  - **权限设置与校验**：创建 Agent 前要求 `ctx.fs.sandboxMode` 与 `ctx.shell.sandboxMode` 能力事实存在，缺失则返回 `AGENT_UNAVAILABLE`。创建后调用 `ctx.permissionPresets.set(agent.session, 'workspace-write')`，再调用 `ctx.approval.setPolicy(agent, 'never')`，使文件与终端写入受 workspace-write 围栏且不发生交互审批。随后用 `ctx.sandboxPolicy.resolve({ session }).mode === 'workspace-write'` 与 `ctx.approval.overrideOf(agent.session) === 'never'` 校验实际生效策略。`permissionPresets.current()` 对此组合返回 `custom`，不作为校验条件。设置或校验失败时取消并销毁 Agent，返回 `AGENT_UNAVAILABLE`。运行期终端/文件执行若报告沙箱不可用或越界拒绝，按工具结果与网页工具错误语义处理。
  - **工具白名单**：`ANSWER_TOOL_NAMES` 为 `web_search`、`web_fetch`、`read`、`write`、`edit`、`apply_patch`、`glob`、`grep` 以及当前平台终端工具 `pwsh`（Windows）或 `bash`（POSIX）。预设固定，不提供覆盖配置。终端工具在预设中关闭后台运行与超时转后台。创建完成、发送任务前读取 `ctx.tools.getAll(agent)`，工具名必须恰为该集合，并确认终端工具定义未暴露后台运行参数。缺少、多余、后台入口存在或读取失败均取消并销毁 Agent，返回 `AGENT_UNAVAILABLE`。通过后在 Agent 作用域调用 `tools.restrict({ allow: ANSWER_TOOL_NAMES })` 作为防篡改层，并再次读取确认。Agent 作用域的 `agent/pre-step` 守卫在每一步开始时再次校验，不符时立即取消本次运行并返回 `AGENT_UNAVAILABLE`。系统提示与运行提示由学习回答预设定义，Host 不向其中注入其他学习数据。
  - 任务消息包含当前任务上下文、最终回答的 JSON 结构要求，以及在引用网页资料时使用 Markdown 链接的要求。DSH 预设负责系统提示、运行提示、工具声明、工具执行、上下文压缩与沙箱权限。模型自行决定是否调用 `web_search`、`web_fetch`、文件工具或终端工具及调用次数。Host 不生成查询、不实现工具循环、不抓取网页。
  - 每次提交（初次或修复）只接受该次提交对应 turn 的 `turn/end`，且原因必须为 `completed`。`error`、`aborted`、`blocked`、`max-tokens`、`interrupted` 或缺少终态均为失败。最终回答取该 turn 最后一条 `assistant/message`，要求没有 `tool-call` 块且至少一个非空 `text` 块。按内容顺序拼接文本块，忽略 `reasoning`、工具调用与工具结果。不把 `agent.status` 或 `whenIdle()` 单独当作完成依据。
  - 运行期间监测已提交的会话事件。先按同一 turn 的 `tool/call` 记录 `name` 与 `callId`，再以 `tool/result.message.toolCallId` 关联结果。仅当 `message.isError` 为真或存在 `error` 字段时视为工具失败，不扫描结果正文。来自旧 turn 的 `tool/result` 不参与本次运行判定。同 turn 中无法映射到已知工具调用的错误结果按运行失败保守处理。任一 `web_search` 或 `web_fetch` 失败时，立即记录失败原因并调用 `agent.cancel({ kind: 'user' })`，不等待模型继续生成，不返回草稿，最终返回 `AGENT_FAILED`。文件与终端工具返回的错误作为模型可见的工具结果，允许模型在本次循环中修正或重试，不自动终止生成。提供方选择可能在工具执行时才失败，因此认证就绪检查不能作为执行成功证明。
  - 最终文本解析与业务校验由生成服务执行。初次轮次为 `completed` 但没有可用最终消息，或输出校验失败时，回答 Agent 在同一内部会话中追加一条修复消息，说明错误并要求重新返回完整 JSON。修复产生新的 turn，只有该 turn 完成且通过校验才接受。最多修复一次。初次或修复轮次为非完成终态时直接返回 `AGENT_FAILED`。修复后仍无可用最终消息、校验失败或链接非法时返回 `MODEL_OUTPUT_INVALID`。
  - 取消与清理：用户取消时先标记本次任务已取消并调用 `agent.cancel({ kind: 'user' })`，即使随后观察到可解析的完成文本也不得返回草稿，也不得发起修复。取得句柄后，所有成功、失败、取消与超时出口都在 `finally` 中 `await handle.dispose()`。创建阶段失败由 DSH 工厂回滚。插件卸载时中止全部活动的回答 Agent 并等待清理完成。插件级可选总时限为 `answerAgentTimeoutMs`，省略或 0 时不启用。启用后从运行开始计时，覆盖实验目录创建、模型选择读取、预设解析与挂载、会话创建、权限设置、工具校验、初次与修复轮次。超时触发取消并销毁，返回 `AGENT_FAILED` 504。运行原因优先级为用户取消、超时、网页工具失败、正常完成。网页工具失败原因独立保存，不依赖取消产生的 turn 终态推断。由取消或超时引发的工具错误不覆盖用户取消或超时结果，不误报为 502。清理等待不受时限影响。不另设工具次数或步数上限。DSH 主会话不设整轮总时限，仅依赖取消、工具级协作时限与提供方流空闲超时。本插件默认相同，仅在显式配置总时限时额外约束整次回答。实验目录的删除失败记录诊断日志，不改变回答成功、失败、取消或超时的结果。
  - 回答 Agent 销毁后，内存会话从活动 Session 与 Agent 注册表移除。插件创建的实验目录在 `dispose()` 之后递归删除，成功、失败、取消与超时路径均尝试执行。插件启动时清理 `answer-sandboxes` 下最后修改早于 24 小时、未被本进程活动回答使用的遗留目录，避免同一用户并发实例正在使用的目录被误删。DSH 管理的平台临时目录与私有临时目录不在插件清理范围，按 DSH 生命周期管理。运行期间该内存会话可被 Host 的活动会话查询短暂看到，但 `persisted` 为假，DSH 侧栏会话列表按 `origin: 'subagent'` 隐藏。它不会写入普通 DSH 会话，不出现在学习数据导出、工具日志、学习节点或 DSH 侧栏会话列表，也不保存会话标题。实验文件与 DSH 临时文件不进入学习数据或导出。F-011 导出只包含 `AnswerVersion.markdown` 及其中的引用链接。实验目录不是读取或网络隔离边界，Host 不据此保证隐藏其他本地文件。
  - 链接校验：Host 从回答 Markdown 解析链接目标，只接受 `http` 与 `https`。其他协议、无法解析的链接目标，以及代码块与行内代码之外的裸 HTTP(S) URL，均视为输出无效并进入修复流程，要求改写为 Markdown 链接。Markdown 图片仍遵循既有安全规则，只以替代文本显示，不作为来源链接。Client 仍统一限制渲染锚点的协议、`target` 与 `rel`，作为第二道防线。

### Host 归档服务（`src/host/archive`）

- **职责**：生成可读 Markdown 与学习数据的 ZIP，读取并校验此前导出的 ZIP，为 F-011 提供数据转换。
- **依赖**：共享领域模型、`fflate`。不调用模型，不写磁盘，不修改状态。
- **公开接口契约**：
  - `buildArchive(data, exportedAt)` 返回 ZIP 字节。固定条目为 `manifest.json`、`learning.json`、`learning.md`。`learning.json` 包含 `format`、`formatVersion` 与 `data`，是唯一恢复源。`manifest.json` 包含格式、版本、导出时间与条目计数。`learning.md` 按分类与学习脉络呈现问题、回答版本、理解状态、摘要、复述、图示、复习问题、复习记录与盲测记录。直接追问标注为直接追问，不输出空引文或上下文块。导出前按与导入相同的归档预算检查，超过时返回 `EXPORT_TOO_LARGE`，不生成不可回导的文件。
  - `readArchive(bytes)` 只接受上述格式版本 1，要求 `learning.json` 通过共享 schema。归档预算为 ZIP 不超过 32 MiB、解压总量不超过 64 MiB、条目不超过 500、单条目不超过 32 MiB。拒绝重复条目、绝对路径、路径穿越、未知顶层条目与 manifest 不一致的文件。使用有界解压，不写入磁盘。失败不产生部分结果。归档只由 `LearningData` 构建，不包含操作回执、视图状态、草稿、进行中生成、普通 DSH 会话数据，也不包含回答运行期的临时会话、工具日志与实验文件。
  - 导入时归档服务只输出 `LearningData`，跨实体不变量仍由 `LearningStore` 在替换前校验。`manifest` 的计数与实际数据不一致时拒绝导入。

### Host 接口与装配（`src/host/api.ts`、`src/host/index.ts`）

- **职责**：注册路由，处理认证后的请求、响应包络、大小限制与错误映射，装配学习服务、生成服务与归档服务，管理插件生命周期。
- **依赖**：共享领域模型、Host 学习服务、Host 生成服务、Host 归档服务、`ctx.connection`、`ctx.storageDomain`、`ctx.llm`、`ctx.agentDefaultModel`、`ctx.agents`、`ctx.agentPresets`、`ctx.sessionData`、`ctx.tools`、`ctx.web`、`ctx.fs`、`ctx.shell`、`ctx.sandboxPolicy`、`ctx.permissionPresets`、`ctx.approval`。
- **公开接口契约**：
  - 路由如下，均为 `ctx.connection.fetch.register` 的 exact Fetch 路由。WebServer 不直接注册，不新增 CORS 或匿名入口。

| 用途 | 方法与路径                                                                                   | 请求                                                  | 成功响应                                       |
| ---- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------- |
| 查询 | `POST /api/dsh-learning/query`                                                               | `{ timeZone }`                                        | `{ ok: true, data: LearningSnapshot }`         |
| 生成 | `POST /api/dsh-learning/generate`                                                            | `{ expectedRevision, task, input }`                   | `{ ok: true, data: { baseRevision, result } }` |
| 提交 | `POST /api/dsh-learning/commit`                                                              | `{ expectedRevision, requestId, timeZone, mutation }` | `{ ok: true, data: { snapshot, result } }`     |
| 导出 | `GET /api/dsh-learning/export`                                                               | 无请求体                                              | `application/zip` 字节流                       |
| 导入 | `POST /api/dsh-learning/import?expectedRevision=N&requestId=UUID&confirm=true&timeZone=IANA` | `application/zip` 原始字节                            | `{ ok: true, data: { snapshot } }`             |

- 变更集合：`create-root`（`question`、`answer`）、`create-follow-up`（`parentNodeId`、`anchor`、`question`、`answer`）、`append-answer`（`nodeId`、`baseAnswerVersionId`、`answer`）、`set-understanding`（`nodeId`、`understanding`）、`append-summary`（`nodeId`、`baseAnswerVersionId`、`text`）、`save-retell`（`nodeId`、`answerVersionId`、`explanation`、`evaluation`）、`save-diagram`（`nodeId`、`answerVersionId`、`focus`、`spec`）、`create-review-question`（`nodeId`、`answerVersionId`、`question`、`referenceAnswer`、`explanation`）、`rate-review`（`questionId`、`rating`）、`save-blind-test`（`items`）、`create-topic`（`name`）、`rename-topic`（`topicId`、`name`）、`delete-topic`（`topicId`）、`assign-tree-topic`（`treeId`、`topicId`）、`delete-tree`（`treeId`）。`delete-tree` 在一次提交中级联移除该学习脉络的全部节点及其回答、图示、摘要与复述记录，移除由这些节点生成的复习问题及其复习记录，以及含任一被删复习问题的整条盲测记录。其他学习脉络、分类与无关盲测记录保留。
- 成功响应使用 `{ ok: true, data }`，错误响应使用 `{ ok: false, error: { code, message, retryable, details? } }`。导出成功返回 ZIP 字节，导出失败返回 JSON 错误。错误消息为中文，不包含堆栈、提供方原文或密钥。
- 错误码：`BAD_REQUEST`（400）、`NOT_FOUND`（404）、`REVISION_CONFLICT`（409，`details.currentRevision`）、`IDEMPOTENCY_KEY_REUSED`（409）、`NOT_DUE`（409）、`PRECONDITION_FAILED`（422）、`PAYLOAD_TOO_LARGE`（413）、`EXPORT_TOO_LARGE`（413）、`IMPORT_INVALID`（422）、`STORAGE_FAILED`（503，可重试）、`STORAGE_UNAVAILABLE`（503，可重试，可能带 `details.outcome: 'unknown'`）、`MODEL_NOT_CONFIGURED`（503）、`MODEL_FAILED`（502 或 504）、`AGENT_UNAVAILABLE`（503）、`AGENT_FAILED`（502 或 504，可重试）、`MODEL_OUTPUT_INVALID`（422）、`INTERNAL`（500）。
- 回答 Agent 的错误映射如下。`retryable` 由错误包络返回。用户取消不形成错误响应，不返回草稿。

| 情形                                                                                                                                                                               | 错误码                 | HTTP | retryable | 客户端提示方向                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---- | --------- | ----------------------------------------------- |
| 默认模型选择不可用或缺少 provider/model                                                                                                                                            | `MODEL_NOT_CONFIGURED` | 503  | false     | 检查 DSH 模型设置                               |
| 学习回答预设不存在或挂载失败、工具白名单不符或读取失败、文件或终端沙箱能力缺失、权限设置失败、实验目录创建失败，或创建前未检测到已注册的网页搜索或网页读取提供方、认证就绪检查失败 | `AGENT_UNAVAILABLE`    | 503  | false     | 检查 DSH 学习回答预设、权限、沙箱与网页工具设置 |
| Agent 创建、setup 或运行失败，turn 未完成                                                                                                                                          | `AGENT_FAILED`         | 502  | true      | 重试                                            |
| 网页工具返回错误或执行失败                                                                                                                                                         | `AGENT_FAILED`         | 502  | true      | 重试或检查网页工具配置                          |
| 可选回答 Agent 总时限 `answerAgentTimeoutMs` 到期（已配置时）                                                                                                                                      | `AGENT_FAILED`         | 504  | true      | 重试或取消                                      |
| turn 完成但无可用最终消息，JSON、schema、业务或链接校验在最多一次修复后仍失败                                                                                                      | `MODEL_OUTPUT_INVALID` | 422  | true      | 重新生成                                        |

- 回答 Agent 的必需服务由硬 `inject` 保证。服务缺失时插件不激活，路由不存在，因此运行期不返回「服务未装配」类错误。
- 请求体按流读取并自行限制大小。JSON 路由上限为 1 MiB，导入 ZIP 上限为 32 MiB，超限返回 413。导入缺少 `confirm=true` 时返回 400。取消由 `request.signal` 传播，不为生成设置独立取消路由。
- Host 入口导出 `name`、`inject`、`Config` 与 `apply`，`inject` 为 `llm`、`agentDefaultModel`、`agents`、`agentPresets`、`sessionData`、`tools`、`web`、`fs`、`shell`、`sandboxPolicy`、`permissionPresets`、`approval`、`connection`、`storageDomain`。`apply` 注册路由与关闭清理，卸载时中止生成、销毁活动的回答 Agent、清理活动实验目录，并等待写入队列收敛。`Config` 只含可选 `answerAgentTimeoutMs`（默认 0，不设总时限）。
- `createHandlers({ store, generation, archive, clock })` 不依赖 Cordis，测试直接构造 `Request` 调用。

### Client 控制器、接口与本地存储（`src/client/controller.ts`、`src/client/controller`、`src/client/api.ts`、`src/client/contracts.ts`、`src/client/storage.ts`、`src/client/index.tsx`）

- **职责**：注册独立学习入口与页面，定义 Client 公开状态、动作与选择器契约，管理浏览器状态、请求、生成任务、提交队列、草稿、视图与最后查看节点的版本化本地存储。
- **依赖**：共享领域模型、React、浏览器 fetch 与 localStorage。不把任何 DSH Client 包作为运行时依赖。
- **公开接口契约**：
  - Client 入口导出 Cordis `inject = ['slots', 'locale']` 与 `apply`。`apply` 注册 `ctx.locale` 的 `learning` 命名空间，通过 `ctx.slots.inject` 注册 `sidebar.panellist`（`id: 'learning'`、`order: 20`）与 keyed `main`（`key: 'learning'`），并在 `main` 的 `inject` 中只提供 observable hooks 与 actions。组件不接收 `ctx` 或整个 controller。两个 id 必须一致。图标为内联 SVG，使用自包含的固定填充与描边颜色。
  - `src/client/contracts.ts` 定义 `LearningClientState`、`LearningActions`、`LearningStateSource`、`LearningStateHook`、只读选择器与 `LEARNING_PANEL_ID`、`LEARNING_LOCALE_NAMESPACE`、`LAST_VIEWED_NODE_STORAGE_KEY` 等公开常量。`LearningView` 取值为 `overview`、`threads`、`topics`、`data`、`node`、`unresolved`、`review-center`、`review-session`、`blind-select`、`blind-session` 与 `blind-result`，其中 `threads`、`topics`、`data` 分别对应学习脉络页、分类页与数据页。`LearningActions` 提供 `showThreads`、`showTopics` 与 `showData` 等页面切换动作。到期、未解、最近盲测与全部盲测记录分别经 `selectDueQuestions`、`selectUnresolvedNodes`、共享 `deriveLatestBlindTest` 与 `selectBlindResults` 派生。视图、控制器与系统测试只依赖该契约，不接收 Cordis 上下文或整个 controller。
  - `src/client/storage.ts` 定义 `StorageLike` 与 `LastViewedNodeStore`，提供 localStorage 与内存适配器，以 `{ version: 1, nodes }` 保存每条学习脉络的最后查看节点。读取失败、数据损坏或版本不匹配按无记录处理，写入失败不影响学习数据，该存储不进入 Host 状态、导出或 revision。
  - `LearningApi` 是唯一直接调用 fetch 的模块，使用相对路径 `api/dsh-learning/...`，解析错误包络，支持 `AbortSignal`，并处理 ZIP 响应。
  - `LearningController` 持有 `LearningClientState`，提供 `load`、`commit`、`cancelGeneration`、`exportArchive`、导航、草稿与生成任务动作。页面通过 `useSyncExternalStore` 订阅切片。controller 在插件 `apply` 中创建，切换 DSH 面板后保留。插件卸载时 abort 生成并释放计时器。
  - 控制器按职责拆分：`controller/helpers.ts` 提供请求标识、本地日期、下载触发、锚点比较、节点查找与错误映射。`controller/write-reconciliation.ts` 提供 15 类 mutation 的纯确认对账。`controller/navigation.ts` 负责节点打开、视图/折叠/筛选与完成结果入口。`controller/write-effects.ts` 负责写成功后的草稿、会话与自动打开收尾，以及评分不再到期时的会话清理与反馈。子模块通过依赖端口访问状态与导航，不反向引用 `controller.ts`。`controller.ts` 保留公开 facade、生命周期、状态源、actions、写队列、生成任务、导入导出与模块接线。`beginFollowUp()` 无参数时以当前节点活动回答建立 `direct` 锚点草稿。`deleteTree(treeId)` 提交 `delete-tree` 并沿用写队列反馈。
  - 每次请求从浏览器 `Intl.DateTimeFormat().resolvedOptions().timeZone` 取得 IANA 时区，随查询、提交与导入传给 Host。Client 不提交时间戳或自行计算到期日。
  - 写操作走单一提交队列。每次生成任务通过对应动作调用 `LearningApi.generate` 产生草稿，再以固定 `requestId` 提交。保存失败与结果未知时保留原请求体，重试沿用同一 `requestId` 与 `expectedRevision`。明确冲突后刷新快照并重试。修改草稿后必须生成新的 `requestId`。结果未知时先查询确认，不直接放弃后换新 `requestId` 重写。
  - 导入确认弹窗打开时锁定所展示的 `expectedRevision` 与数据摘要，窗口重新聚焦触发的刷新不改变待确认基准。导入遇到 `REVISION_CONFLICT` 时不自动重试，刷新快照后回到确认弹窗，展示新状态并重新取得确认。确认后暂停新写入、中止进行中的生成，再上传 ZIP。导入成功才清空旧草稿与旧会话。
  - `LastViewedNodeStore` 按学习脉络保存最后查看节点，不进入 Host 状态、导出或 revision。当前学习脉络、当前节点、折叠集合、分类筛选、各编辑器草稿、进行中生成与未完成盲测保存在 controller 内存中，浏览器刷新后丢失，已确认的数据由 `query` 恢复。
  - 同一页面同时只运行一个生成任务，生成期间不提交其他写入。用户可切换节点、折叠与返回主线，这些动作不调用 AI，也不提交状态。生成完成时若上下文仍在，则自动提交并打开结果。否则保留完成结果与查看入口。

### Client 学习视图（`src/client/views`）

- **职责**：实现 F-001 至 F-013 的可见界面与交互状态，包括输入、学习脉络、节点、回答版本历史、复述、摘要、图示入口、未解问题、复习、盲测、盲测记录、分类、导入导出与删除学习脉络。
- **依赖**：Client 控制器接口、共享类型与纯派生、图示渲染、安全 Markdown 渲染、`src/client/styles/tokens.css` 设计令牌。不直接访问网络。
- **公开接口契约**：
  - `LearningPage` 采用 DSH 中性风格：纯色页面底、细顶栏、居中主工作区与右侧学习目录抽屉。非专注视图的顶栏只保留「学习」标题与 icon-only 刷新、目录按钮。首页（`OverviewView`，学习总览，`overview` 视图）只保留 `RootQuestionForm` 的 composer 输入卡片，卡片底栏左侧为 info icon，右侧为发送图标按钮。首页说明图标展示学习说明与学习概况，学习概况含未解问题、到期复习、全部复习问题、盲测候选、学习脉络与最近盲测六项概况。首页输入下方始终显示「最近学习脉络」与「全部学习脉络」入口，不渲染宣传语、长说明或独立于该区域的计数摘要与功能入口。目录由 `DirectoryMenu`（`directory-menu.tsx`）渲染，默认收起并保留导航 DOM。工作区按 `LearningView` 显示学习总览（`overview`）、节点工作区（`node`）、学习脉络页（`threads`）、未解问题页（`unresolved`）、复习页（`review-center`）、到期复习会话（`review-session`）、盲测选题与会话（`blind-select`、`blind-session`）、盲测记录（`blind-result`）、分类页（`topics`）与数据页（`data`）。到期复习会话、盲测选题与盲测会话为专注视图，不渲染目录。抽屉打开后焦点移到关闭按钮，Tab 焦点限制在抽屉内，Escape、遮罩与关闭按钮均可关闭并恢复焦点。视图变化自动收起。
  - `DirectoryMenu` 只渲染分组入口列表，不显示计数、业务控件、分类筛选、学习脉络列表、分类管理或导入导出，也不包含根问题表单。分组固定为学习（学习总览、学习脉络、未解问题）、复习与检测（复习、盲测、盲测记录）与管理（分类、数据）。当前视图对应的入口带 `aria-current`，选择入口后关闭抽屉并切换到对应页面。`LearningDrawer` 负责右侧抽屉的显隐、焦点与滚动管理，`icons` 提供自包含 SVG 图标。
  - `RootQuestionForm` 只供首页 composer 使用，统一根问题草稿、校验错误与 Ctrl/Cmd+Enter 提交。其他页面与目录不渲染根问题输入。`InfoTip` 统一说明图标、弹出面板、外部点击与 Escape 关闭、焦点恢复。学习脉络页、分类页、数据页、未解问题页、复习页与盲测记录页各有一个说明图标，到期复习会话、盲测选题与盲测会话在专注顶栏提供说明图标。首页说明与学习概况、节点回答操作、专注视图规则、草稿、复述、复习与盲测等操作说明均通过各自 InfoTip 按需展示，关闭时内容保留在页面 DOM。
  - 首页「最近学习脉络」始终渲染。无数据时显示「还没有学习脉络。」，有数据时最多显示 3 条，按最新节点时间倒序。每条显示根问题、分类、未解问题数量与到期复习数量，点击打开该学习脉络上次查看的节点。标题右侧「全部学习脉络」入口进入学习脉络页。
  - 学习脉络页（`ThreadsView`，`threads` 视图，`threads-view.tsx`）显示 H2「学习脉络」、说明图标。有学习脉络时显示学习脉络条数与「管理分类」入口。说明图标解释学习脉络、节点、未解问题与复习问题的关系。分类筛选使用带可见「分类」标签的内联 chips，包含全部、未分类与各分类，不依赖原生 select。列表每行显示根问题、未解问题数量、到期复习数量、分类菜单与删除入口，分类菜单由自定义菜单提供，包含未分类与各分类选项，不依赖原生 select。删除入口在行内展开二次确认，说明将一并删除该脉络的节点、回答、复习问题、复习记录与引用这些问题的盲测记录且不可恢复。取消或 Escape 关闭确认并恢复焦点。确认后留在学习脉络页，级联结果由新快照更新，筛选与空态自然呈现。写入、生成或导入期间删除入口禁用。没有学习脉络时显示空态，当前筛选无结果时显示筛选空态，可点击「查看全部学习脉络」回到全部分类。点击学习脉络行打开其上次查看的节点。
  - 分类页（`TopicsView`，`topics` 视图，`topics-view.tsx`）显示 H2「分类」、说明图标与分类数量。用户可创建、重命名与删除分类，名称去除首尾空白后不能为空。列表固定显示只读的「未分类」行及其关联学习脉络数量。删除分类需确认，删除后关联学习脉络归入「未分类」，节点、回答与复习问题保留。删除当前学习脉络筛选的分类后，分类筛选回到「全部」。分类操作与筛选不调用 AI。
  - 数据页（`DataView`，`data` 视图，`data-view.tsx`）显示 H2「数据」与说明图标，包含导出与导入两个区域。导出区提供「导出学习数据」按钮。导入区提供样式化的「选择 ZIP 文件」入口，底层为隐藏的 file input。导入仍经全局确认弹窗，提示将替换当前全部学习数据且不可撤销，取消不发送请求。导出等待写队列清空，导入确认、冲突与结果未知沿用既有恢复流程。
  - 未解问题页（`UnresolvedView`，`unresolved` 视图）由目录独立进入，显示理解状态为「未理解」或「暂缓」的节点。每条显示节点问题、理解状态、分类与所属学习脉络，节点为根节点时不重复显示所属学习脉络。点击「打开节点」按钮打开节点。
  - 复习页（`ReviewCenterView`，`review-center` 视图）显示 H2「复习」与单个说明图标，只包含两个并列标签页：「到期复习」（默认）与「全部复习问题」，只显示当前标签页的内容与计数。「到期复习」按到期时间列出当前到期的问题，每行是包含题名、分类、到期日、状态与箭头的整行按钮，点击进入到期复习会话。「全部复习问题」列出全部复习问题与每条问题的复习记录展开，显示评分、日期、下次到期与间隔，不提供会话入口。无复习记录时显示静态「暂无复习记录」，不提供空展开。有记录时仅在不同于复习日或当前间隔时显示上次到期与上次间隔。页内不放置盲测摘要或盲测入口。
  - 盲测由目录并列的「盲测」与「盲测记录」入口进入。「盲测」页（`BlindSelectView`、`BlindSessionView`，`blind-select` 与 `blind-session` 视图）先显示 H2「选择盲测复习问题」，列出全部复习问题供选择 3 至 5 道。盲测会话顶栏显示「盲测」，只显示当前问题、进度与自评动作。盲测记录页（`BlindResultView`，`blind-result` 视图）显示 H2「盲测记录」。有记录时突出最近一次，按完成时间倒序展示历史已保存记录，无记录时显示「还没有盲测记录。」。未确认保存成功的结果不标为最近一次。
  - 节点页（`node` 视图）定位为学习脉络中的节点，页头提供返回「学习脉络」页的入口。节点工作区默认显示活动回答、当前问题、根到当前节点的路径与节点操作。根节点以当前问题呈现根问题，非根节点以面包屑显示路径。「完整学习脉络」（`FullTree`，`node-tree.tsx`）默认收起在面板中，位于回答之后，展开后显示父子关系。当前路径高亮，其余分支可折叠与展开。点击节点只切换当前视图，选择“返回主线”回到根节点并保留理解状态。非根节点显示来源父节点与打开父节点入口。带锚点时同时显示锚点引文，直接追问显示“直接追问，未引用回答中的具体文本”，不渲染引文块。历史回答可以展开为只读版本。追问、摘要与复习草稿共用回答区的编辑槽，位于回答工具条后、图示前。打开后滚动并聚焦首个输入字段，宽屏操作行吸附底部，窄屏恢复普通布局。摘要与复习草稿常显保存目标，分别说明追加到父节点摘要与加入全部复习问题。复习反馈打开来源节点时定位到 `sourceAnswerVersionId` 所示版本，并显示该版本的图示。
  - 分类筛选只作用于学习脉络页的学习脉络列表。首页「最近学习脉络」、未解问题页、到期复习、全部复习问题与盲测候选不受分类筛选影响，全局计数保持不变。
  - 条件渲染遵循 F-005.5、F-008.2、F-009.2。复述保存成功前不渲染任何回答版本、图示、节点来源、补充区与旧复述记录。到期复习标签页、盲测选题与盲测会话只显示问题、到期状态和分类等非答案信息，不显示参考答案、解释、图示、来源节点或 AI 提示。「全部复习问题」标签页同样不显示答案类内容，但保留每条复习问题的复习记录。「到期复习」提交前不向会话组件传入参考答案、解释、图示、来源节点或所属学习脉络。盲测会话只接收当前问题、进度和自评动作。答案与专注会话相关内容的隐藏通过省略 DOM 实现，不使用仅视觉隐藏。学习目录抽屉关闭时保留导航 DOM 并以 `hidden` 移出可访问性树，其中不包含答案内容。
  - 点击回答工具条的「追问」可直接打开直接追问编辑器。先在回答中选中非空文本或点击可追问概念，再打开编辑器时建立对应锚点。建议追问只在编辑器内显示，点击只填入可编辑问题，不自动提交。空问题、空讲解、空分类名、空复习问题或空参考答案在本地给出提示，Host 再校验一次。带锚点追问的空引文仍在本地与 Host 拒绝。
  - 节点提供理解状态切换、图示解释入口、复述讲解入口与最近一次复述记录。`重新解释` 在已有回答的节点上可用，追加版本后旧版本保留在可展开的历史回答中，理解状态重置为「已解答」。`生成摘要` 只在非根且已理解时可用。`转为复习问题` 对有回答的节点可用，存在复习问题时显示“已加入复习”。
  - 到期复习会话顶栏显示「到期复习」，作答页与反馈页提供「返回复习」入口，提交评分后返回复习页。会话在提交后显示参考答案、解释、保存的图示与来源节点链接，再显示三档评分。反馈中的图示不重复显示所属节点，来源卡只保留一个打开来源节点入口。来源节点为根时不再重复所属学习脉络。未选择评分时「提交评分」禁用，选择后启用。「无法回忆」提供常显说明。评分保存失败保留反馈与选择。盲测记录保存成功后才显示为最近一次。导入必须经确认弹窗，取消不发送请求，确认说明列出未保存草稿与进行中生成会在成功后清除。
  - Markdown 不启用原始 HTML。图片只显示替代文本，不加载远程资源。链接仅允许 `http` 与 `https`，使用新窗口并设置 `noreferrer`。
  - 所有按钮、输入、选择器与链接使用原生语义元素。校验错误与动作结果使用可读文本与 live region。生成与保存期间显示进行中并提供取消或重试，不显示伪进度。错误说明当前数据状态与下一步操作。

### Client Markdown 渲染（`src/client/markdown.tsx`）

- **职责**：安全渲染回答、解释与复述等 Markdown 文本，启用 GFM 解析链并保留代码块，不启用原始 HTML，图片降级为替代文本。
- **依赖**：React、`react-markdown`、`remark-gfm`、主题 token。不访问模型或网络。
- **公开接口契约**：
  - `Markdown` 接收 `{ markdown }`，样式由 `src/client/styles/markdown.css` 提供。解析链与共享 `answerPlainText` 的 `react-markdown`、`remark-gfm` 投影一致。
  - 链接只保留可解析的 HTTP(S) 地址，使用 `target="_blank"` 与 `rel="noopener noreferrer"`，其他协议与相对地址降级为纯文本。图片只显示替代文本，不生成 `img` 元素或发起远程图片请求。

### Client 图示渲染（`src/client/diagram`）

- **职责**：从已验证的 `DiagramSpec` 渲染五类图示、标题、说明、所属节点、折叠控制与文字替代。
- **依赖**：共享图示类型、React、`@dagrejs/dagre`、主题 CSS token。不访问模型，不接收原始 HTML、SVG 或 Mermaid。
- **公开接口契约**：
  - `DiagramFrame` 接收 `diagram`、`expanded` 与 `onToggle`，`nodeQuestion` 与打开所属节点的回调为可选。节点视图、复述结果与复习反馈使用同一组件。复习反馈不传所属节点信息，复习提交前与盲测不挂载该组件。
  - 对比表使用原生 `<table>`、`<caption>` 与行列表头。流程图、状态机与概念关系图由纯函数用 dagre 分层布局后输出自绘 SVG，支持有向边、边标签、状态初始标记与终态。时序图按参与者列与消息行确定性排布。布局不读取 DOM 尺寸与随机数。
  - 每张图同时生成结构化文字替代。布局或渲染失败时由错误边界回退到文字替代与标题说明。折叠只改变视图状态，不删除数据，不隐藏原回答。
  - 颜色仅来自主题 token 与 CSS 类，不把颜色作为唯一语义编码。SVG 有可访问名称与描述，滚动区域可聚焦，宽图与宽表在容器内横向滚动。窄屏不把文字整体缩小到不可读。
  - 结构与数值校验可以拦截越界结构和来源外数字，不能完全判定语义是否与回答一致。语义一致性依靠任务提示、来源引文、最多一次修复与用户查看原文核对。

### Client 样式（`src/client/styles`）

- **职责**：为学习视图提供作用域内的配色、布局与交互样式。设计令牌、共享原语与各页面、编辑区样式分别维护，不承载业务逻辑。
- **依赖**：`tokens.css` 定义的 `--dsh-learning-*` 设计令牌与 DSH 配色变量。无运行库依赖。
- **公开接口契约**：
  - `src/client/styles/index.ts` 是唯一样式入口，以 `?raw` 导入 23 个 `.css` 模块，按固定顺序拼接为 `learningStyles`，由 `LearningPage` 注入一次 `<style>`。加载顺序为 Markdown、图示、令牌、基础、控件、说明浮层、顶栏、首页、目录、学习脉络、分类、节点、完整学习脉络、回答、编辑区、复述、未解问题、复习页、复习会话、盲测、数据、导入弹窗、响应式。新增模块必须在此登记，不追加覆盖层。
  - `tokens.css` 定义全局 `--dsh-learning-*` 设计令牌与浅色与深色主题。Markdown 的 `--dsh-learning-md-*` 与图示组件作用域内的局部配色变量属于组件私有令牌，只在各自模块声明，不跨模块消费。组件自身的深色与状态细节随所属模块，可使用 DSH 配色变量及 conventions 允许的明确字面色值。除这些私有令牌外，模块只引用 `tokens.css` 的令牌。
  - 样式按职责拆分为 `tokens`、`base`、`controls`、`infotip`、`topbar`、`home`、`directory`、`threads`、`topics`、`node`、`tree`、`answer`、`editors`、`retell`、`unresolved`、`review-center`、`review-session`、`blind`、`data`、`dialog`、`responsive`、`markdown` 与 `diagram`。模块使用 `.dsh-learning-*` 作用域类名，不写全局元素选择器、`!important` 或 TS 模板样式，单个文件控制在约 450 行以内。
  - 构建端由 `scripts/build.mjs` 的 esbuild 插件把 `.css?raw` 读取为文本。Vitest 开启 `css: true`，`src/client/css.d.ts` 声明模块类型，`package.json` 的 `format` 覆盖 CSS 文件。

### 构建与包（`scripts`、根目录）

- **职责**：把同一 bundle 的 Host 与 Client 源码构建为 DSH 可加载的文件，维护包清单、补丁、显示元数据与构建检查。
- **依赖**：TypeScript、esbuild、pnpm。运行时依赖 DSH 0.3.0-rc.5 与宿主 React。
- **公开接口契约**：
  - 包名 `@local/dsh-learning`。Host 实现产物 `dist/index.js` 为 ESM，导出 `name`、`inject`、`Config`、`apply`。DSH 插件加载器直接读取包根 `index.js`，因此根目录保留只转导出 `dist/index.js` 的源码入口。Client 入口 `dist/client.js` 为 `window.__ModuleLoader__.load({ id: '@local/dsh-learning', factory(require) { ... } })`，只把 `react` 与 `react/jsx-runtime` 设为 external。`package.json` 的 `exports` 将 `.` 指向根 `index.js`、`./client` 指向 `dist/client.js`，`files` 同时包含根入口与 `dist/` 产物。
  - DSH Host 共享实例包与 `zod` 外部化并声明为 peer 依赖，同时保留开发依赖供类型检查与测试。回答 Agent 直接导入的 `@deepseek-ai/dsh-agent`、`@deepseek-ai/dsh-session`、`@deepseek-ai/dsh-session-data`、`@deepseek-ai/dsh-llm` 同时列入 peer 与 dev 依赖。`@deepseek-ai/dsh-brand` 仅由契约测试导入 `brandString`，只列入 devDependencies，不列入 peerDependencies，Host 生产产物不导入。`learning-answer` 预设与契约测试引用的 DSH 工具包、权限与沙箱包由运行安装或测试开发依赖解析。第三方 `fflate`、`@dagrejs/dagre`、`react-markdown`、`remark-gfm` 与共享代码打入对应产物。Client 不包含 DSH Client 包。
  - `cordis.patch.yml` 插入两行：Host 插件 `@local/dsh-learning`，以及 id 为 `learning-answer` 的 `@deepseek-ai/dsh-agent-preset` 声明（`preset-learning-answer` 行）。预设声明 persona、working-directory-context、time-context、latest-reminder、tool-registry-native、tool-fs、tool-fs-search、平台终端工具、tool-web 与压缩插件，`tool-registry-native` 的工具白名单与 `ANSWER_TOOL_NAMES` 一致。契约测试直接读取该 `preset-learning-answer` 行并按当前平台物化条件，不在测试中维护预设副本。`dsh.bundle.patch` 指向该文件。`dsh.client` 声明 `platform: 'web'` 与 `inject`（`@deepseek-ai/dsh-client-ui-layout`、`@deepseek-ai/dsh-client-ui-sidebar`、`@deepseek-ai/dsh-client-locale`），不设置 `immediately`。`exports` 包含 `.`、`./client`、`./icon`、`./package.json`，并导出 locale 元数据。
  - 构建脚本生成 `dist/index.js`、`dist/client.js` 与对应 source map，这些构建产物位于 `dist/` 且不入库。根 `index.js` 为源码入口，不在此列。Client 样式来自 `src/client/styles/*.css`，由 esbuild `?raw` 导入为文本并随页面根注入，类名以 `dsh-learning-` 为前缀。`pnpm check` 动态导入根入口并校验 `name`、`inject`、`Config` 与 `apply`，在 jsdom 中执行 Client loader 并校验其返回 `apply` 与 `inject`，用 Node `SourceMap` 探针验证 Client source map 与最终产物的行和列对齐，并校验 Host source map 可解码。检查还覆盖：`en` 与 `zh` locale 元数据均为中文，`zod` 同时为 peer 与 dev 且不在运行时依赖中，Host 静态导入包均位于 peer 与 dev 且没有未使用 peer，图标自包含 fill 与 stroke 颜色且不依赖 `currentColor` 或 CSS 变量，`cordis.patch.yml` 的预设 id、固定插件行、工具白名单 allow、终端后台运行与超时转后台禁用以及平台开关。基础检查同时验证入口格式、loader id、React 外部化、没有运行时 DSH Client 导入、没有 `dangerouslySetInnerHTML` 与 `document.body.appendChild`。`pnpm verify` 执行 `pnpm build` 与 `pnpm check`。重建 `dist/client.js` 后，已打开的 DSH Web 页面可由 Client HMR 重载，重载会重置插件内 React 状态。Host 变更、包清单或补丁变更需重新组合插件或重启 DSH。仓库不提供文件监听或根 HMR 配置，每次修改后需手动执行 `pnpm build`。

## 数据模型

### 学习状态 LearningState

- **字段**：
  - `revision`：非负整数，每次成功提交或导入加一。
  - `data`：`LearningData`，包含 `topics`、`trees`、`nodes`、`reviewQuestions`、`reviewRecords`、`blindTests`。
  - `recentRequests`：`AppliedRequest[]`，最近 200 条成功操作回执。
- **约束**：全部引用可解析且 ID 唯一。所有写入先通过完整 schema 与跨实体不变量。`data` 按规范化 JSON 序列化后的 UTF-8 字节数不超过 8 MiB，提交与导入使用同一数据预算。`recentRequests` 只用于重试与恢复，不进入快照与导出。
- **生命周期**：无记录时从 revision 0 的空数据开始。只有 `commit` 与导入可以改变它。写入确认成功后 revision 递增。写入拒绝后关闭重开并核对：确认未写入才报告失败，确认已写入则返回成功，无法核对则报告结果未知，不向客户端断言原数据未变。
- **存储位置**：DSH `storageDomain` 的 `dsh_learning` domain，`layout: 'single'`，`state` 表 `main` 记录。文件为 `$DSH_HOME/storages/dsh_learning.json`。

### 分类 Topic

- **字段**：`id`、`name`、`createdAt`。
- **约束**：`name` 去除首尾空白后非空，允许重名。所有引用使用 `id`。
- **生命周期**：创建与重命名通过提交完成。删除时移除分类，并在同一次提交中把相关学习脉络的 `topicId` 置空，节点、回答、复习问题与其他数据保留。
- **存储位置**：`LearningState.data.topics`。

### 学习脉络 InquiryTree

- **字段**：`id`、`topicId`、`rootNodeId`、`createdAt`。
- **约束**：`rootNodeId` 必须指向本条学习脉络唯一根节点。`topicId` 为空或指向现有分类。每条学习脉络恰好一个父级为空的节点，其余节点经 `parentId` 的父链无环并最终到达 `rootNodeId`。每条学习脉络至少有一个带回答的根节点。
- **生命周期**：与根节点在同一次提交中创建。删除分类只清空 `topicId`。学习脉络可经 `delete-tree` 删除，删除时级联移除其节点、回答、复习问题、复习记录与相关盲测记录，详见 `delete-tree` 变更。删除后不可恢复。
- **存储位置**：`LearningState.data.trees`。

### 节点 LearningNode

- **字段**：
  - `id`、`treeId`、`parentId`、`anchor`、`question`、`understanding`、`answers`、`activeAnswerVersionId`、`supplements`、`retell`、`createdAt`。
  - `understanding` 取值为 `answered`、`understood`、`not_understood`、`deferred`。
- **约束**：根节点 `parentId` 与 `anchor` 为空，非根节点的父节点存在且位于同一条学习脉络，父链无环并到达根，且必须有来源锚点。来源锚点为 `direct` 时没有引文与上下文。`answers` 非空，`activeAnswerVersionId` 指向其中一个回答版本。`supplements` 可多条。`retell` 最多一条。节点问题去除首尾空白后非空。
- **生命周期**：创建时带第一个回答版本，初始理解为 `answered`。用户可将理解状态切换为 `understood`、`not_understood` 或 `deferred`。重新解释成功后追加回答版本、切换活动版本并把理解状态重置为 `answered`。节点没有独立删除入口，随所属学习脉络经 `delete-tree` 级联删除。
- **存储位置**：`LearningState.data.nodes`。

### 回答版本 AnswerVersion

- **字段**：`id`、`kind`、`markdown`、`concepts`、`suggestedQuestions`、`diagrams`、`createdAt`。`kind` 为 `initial` 或 `reexplanation`。
- **约束**：版本不可变，`markdown` 非空。`concepts` 与 `suggestedQuestions` 各最多 3 条，去除首尾空白后非空且不重复。概念必须出现在该版本的 `answerPlainText` 中，否则不保存。`diagrams` 只保存属于该版本的图示。通过网页工具获得的外部资料引用以 HTTP(S) Markdown 链接保存在 `markdown` 中，不单独保存来源记录。
- **生命周期**：首个版本随节点创建。重新解释追加新版本并设为活动版本，旧版本、旧图示与旧概念建议保留。只有活动回答可以生成图示、复述评判、摘要或复习问题。
- **存储位置**：所属节点的 `answers` 数组。

### 锚点 Anchor

- **字段**：`answerVersionId`、`origin`、`quote`、可选 `contextBefore` 与 `contextAfter`。`origin` 为 `selection`、`concept` 或 `direct`。
- **约束**：`answerVersionId` 属于父节点。新建锚点只能引用父节点当时的活动回答。`selection` 与 `concept` 的 `quote` 保存输入原文并去除首尾空白后非空。`selection` 锚点的 `quote` 经 `normalizePlainText` 后必须出现在来源回答版本的 `answerPlainText` 中，`concept` 锚点的 `quote` 必须等于该版本的一个概念。上下文用于复核与显示，不保存 DOM 偏移、Range 或选择器。`direct` 锚点不带引文与上下文，`quote` 必须为空字符串，表示用户直接基于当前节点活动回答继续追问。它仍记录来源回答版本，因此不丢来源关系。`direct` 不参与引文匹配。
- **生命周期**：随子节点创建，之后不可修改或删除。子节点据此指回父节点与来源回答版本。`selection`、`concept` 锚点显示引文，`direct` 锚点仅显示来源父节点与直接追问说明。重新解释后旧锚点仍绑定旧回答版本，但新锚点只能取活动回答。学习脉络经 `delete-tree` 删除时，其节点锚点一并移除。
- **存储位置**：子节点 `LearningNode.anchor`。

### 摘要回写 SupplementRecord

- **字段**：`id`、`sourceNodeId`、`sourceAnswerVersionId`、`text`、`createdAt`。
- **约束**：只存于父节点的 `supplements`，来源节点是父节点的直接子节点，`sourceAnswerVersionId` 是确认时来源节点的活动回答版本。`text` 去除首尾空白后非空。父节点原回答不变。
- **生命周期**：非根节点理解状态为 `understood` 时可生成草稿，用户编辑确认后追加一条，之后理解状态改变或重新解释不删除已有摘要，也不改变其绑定版本。没有编辑与删除入口。
- **存储位置**：父节点 `LearningNode.supplements`。

### 复述记录 RetellRecord

- **字段**：`id`、`answerVersionId`、`explanation`、`verdict`、`basis`、`issues`、`insufficientEvidence`、`createdAt`。`verdict` 为 `correct`、`partially_correct` 或 `incorrect`。`issues` 每项包含 `kind`（`error` 或 `omission`）与 `detail`。
- **约束**：`explanation` 与 `basis` 非空。`verdict` 不是 `correct` 时至少有一项问题或遗漏。`insufficientEvidence` 为真时必须由 `basis` 说明依据不足。记录不包含改写后的讲解。
- **生命周期**：每次成功保存替换节点的最近一次记录，旧记录不保留。重新解释后旧记录仍绑定旧回答版本。保存不自动改变理解状态。取消与确认未写入的失败不替换旧记录，写入结果未知时按存储恢复流程核对。
- **存储位置**：`LearningNode.retell`。

### 图示 DiagramRecord 与规格 DiagramSpec

- **字段**：
  - 记录：`id`、`focus`、`spec`、`createdAt`。`focus` 为空表示整段回答，否则包含所选 `quote` 与可选上下文。
  - 规格：`kind`、`title`、`description`、`sourceQuotes` 及类型字段。`kind` 为 `comparison`、`flow`、`state_machine`、`sequence` 或 `concept_map`。`comparison` 含 `columns` 与带行标题的 `rows`。`flow` 含 `startId`、`nodes`、`edges`。`state_machine` 含 `initialStateId`、可选的终态列表、状态与迁移。`sequence` 含 `participants` 与按序消息。`concept_map` 含节点与带必填标签的关系。
- **约束**：五类图示均须有标题与说明。对比表列为 2 至 5、行为 1 至 8。流程图节点为 2 至 12、边为 1 至 16。状态机状态为 2 至 10、迁移为 1 至 16。概念关系图节点为 2 至 10、关系为 1 至 14。时序图参与者为 2 至 6、消息为 1 至 12。状态机与流程图允许环和自环，概念关系图允许环。所有关系与消息标签非空，状态迁移标签非空，流程边标签可省略。节点与关系 ID 在各自图内唯一，端点存在。`focus.quote` 经 `normalizePlainText` 后必须出现在目标回答的 `answerPlainText` 中。`sourceQuotes` 为 1 至 3 条逐字引文，规范化后必须出现在当前问题的规范化文本、目标回答的 `answerPlainText` 或 `focus.quote` 中。图中数值 token 为 NFKC 后带可选正负号、小数与百分号的数字，必须出现在当前问题的规范化文本、目标回答或 `focus.quote` 中。ID 字段不参与数值提取。图示不接受 HTML、SVG、Mermaid 或链接。
- **生命周期**：由生成服务产生 `DiagramSpec`，Host 再校验后作为新记录追加到活动回答版本的 `diagrams`。不适用的生成结果是成功但不写记录。图示可多条，无编辑与删除入口，可折叠只属于视图状态。
- **存储位置**：活动回答版本 `AnswerVersion.diagrams`。

### 复习问题 ReviewQuestion

- **字段**：`id`、`sourceNodeId`、`sourceAnswerVersionId`、`question`、`referenceAnswer`、`explanation`、`diagramIds`、`intervalDays`、`dueOn`、`lastRating`、`lastReviewedAt`、`createdAt`。`lastRating` 与 `lastReviewedAt` 在首次评分前为空。
- **约束**：来源节点存在，`sourceAnswerVersionId` 是创建时的活动回答版本。问题和参考答案非空，解释可为空。`diagramIds` 是创建时该回答版本全部图示的冻结集合。`intervalDays` 初始为 1，`dueOn` 初始为创建次日。同一节点可有多个问题。没有评分记录时 `lastRating` 与 `lastReviewedAt` 为空，且 `intervalDays` 与 `dueOn` 保持初始值。有评分记录时，这两个字段与 `intervalDays`、`dueOn` 必须等于该问题最后一条复习记录的后值。
- **生命周期**：用户确认生成草稿后创建。每次评分更新 `intervalDays`、`dueOn`、`lastRating`、`lastReviewedAt` 并追加一条复习记录。问题无独立删除与编辑入口。节点改为已理解或重新解释后，旧问题仍保留。所属学习脉络经 `delete-tree` 删除时，由该脉络节点生成的复习问题及其复习记录一并删除。
- **存储位置**：`LearningState.data.reviewQuestions`。

### 复习记录 ReviewRecord

- **字段**：`id`、`reviewQuestionId`、`rating`、`reviewedAt`、`reviewedOn`、`previousDueOn`、`dueOn`、`previousIntervalDays`、`intervalDays`。
- **约束**：`rating` 为 `not_mastered`、`partially_mastered` 或 `mastered`。`reviewedAt` 为 UTC 时刻，`reviewedOn` 为按请求时区计算的本地日期。每次评分必须基于 `dueOn <= today` 的到期问题，且 `reviewedOn` 不早于 `previousDueOn`。首条记录的 `previousDueOn` 是问题创建时的 `dueOn`，`previousIntervalDays` 为 1。每条记录的 `dueOn` 必须等于 `addCalendarDays(reviewedOn, intervalDays)`。某问题的记录按追加顺序构成连续链，最后一条的后值等于问题当前字段。
- **生命周期**：每次成功评分追加一条，不修改旧记录。不保存用户作答文本。评分与时间全部保留。
- **存储位置**：`LearningState.data.reviewRecords`。

### 盲测记录 BlindTestRecord

- **字段**：`id`、`items`、`createdAt`。`items` 每项为 `{ questionId, correct }`。
- **约束**：题数为 3 至 5，`questionId` 不重复且存在。正确数、错题列表、最近一次结果与历史顺序均由选择器派生，不存储冗余计数。盲测不要求问题当前到期。
- **生命周期**：全部题目自评完成后创建。中途退出不写记录。多次盲测保留多条，通常按完成顺序追加。最近一次按完成时间倒序选择，完成时间相同按数组后追加者优先。盲测不改写理解状态、复习问题、到期日或复习记录。
- **存储位置**：`LearningState.data.blindTests`。

### 操作回执 AppliedRequest

- **字段**：`requestId`、`requestHash`、`result`、`revision`。
- **约束**：同一 `requestId` 只允许对应相同的 `requestHash`。冲突返回 `IDEMPOTENCY_KEY_REUSED`。`requestHash` 覆盖 `expectedRevision`、`timeZone` 与完整 mutation。导入覆盖导入数据摘要、`expectedRevision` 与 `timeZone`。只保留最近 200 条。
- **生命周期**：成功写入时追加，导入时只保留本次导入。仅在内存恢复与存储核对后用于重放，不进入快照与导出。
- **存储位置**：`LearningState.recentRequests`。

### 学习快照 LearningSnapshot

- **字段**：`revision`、`data`、`today`、`timeZone`。`today` 为 Host 时钟在请求时区下的 `YYYY-MM-DD`。
- **约束**：只包含已成功提交的数据。不包含 `recentRequests`、草稿、视图状态与生成中内容。`data` 与数据库中的已提交状态一致。
- **生命周期**：按请求派生，不持久化。查询、提交、导入的成功响应均返回新快照。客户端只有收到成功响应后才替换快照。
- **存储位置**：不持久化，由 `LearningStore.snapshot` 与选择器构造。

## 关键流程

### 回答 Agent 运行

1. 首次回答、追问回答或重新解释开始时，Host 为本次任务创建独立实验目录、内存 SessionData 与 `origin: 'subagent'` 的 Session 头，固定记录 `learning-answer` 预设与实验目录 `cwd`，不写入持久化存储。创建前确认文件与终端沙箱能力事实存在。创建后设置 `workspace-write` 与审批 `never`，并按实际策略解析校验。
2. Host 通过 `ctx.agents.createFromData()` 创建一次性 Agent。`setup` 安装模型选择并在 Agent 作用域挂载学习回答预设。模型选项取当前默认模型。发送任务前校验 `ctx.tools.getAll(agent)` 恰好为 `ANSWER_TOOL_NAMES`，限制工具并复验，同时在 `agent/pre-step` 每一步复验。
3. Host 发送包含当前任务上下文与回答 JSON 要求的消息。DSH Agent Loop 负责模型调用、工具声明、工具执行、多步循环与上下文压缩。模型自行决定是否检索资料、读写实验文件或运行命令。Host 不创建查询、不执行工具循环。网页工具失败立即记录并取消。文件与终端错误作为工具结果留给模型修正。
4. Host 等待本次提交的 `turn/end`，取最后一条 `assistant/message` 的非空文本并解析为回答 JSON。无效时在同一内部会话追加一次修复消息。有效后把草稿返回生成服务，由 Client 以新的 `requestId` 提交 `create-root`、`create-follow-up` 或 `append-answer`。
5. 完成、失败或取消后调用 `agent.cancel()`（如仍活动）并销毁 Agent，随后清理本次实验目录。DSH 管理的临时目录按 DSH 生命周期。内部会话不持久化、不导出。取消时不返回草稿，不写学习数据。生成期间 revision 改变时返回冲突并丢弃草稿。

### 提问、直接追问与锚点追问

1. 用户在首页提交根问题后，Client 以当前 revision 调用 `answer-initial`。Host 用回答 Agent 只带入当前问题，模型可调用 DSH 预设工具，返回合法草稿，不写状态。Client 再以固定 `requestId` 提交 `create-root`，Host 在一次写入中创建学习脉络、根节点与首个回答版本。成功后打开新的学习脉络的根节点并清空提问草稿。
2. 生成失败、取消或确认未写入的提交失败不创建学习脉络与节点，保留输入。提交失败或结果未知时先按存储恢复流程核对，再以同一请求与 `requestId` 重试。保存失败或结果未知时保留草稿与错误提示，不重新调用模型。
3. 用户可直接点击活动回答工具条的「追问」打开直接追问编辑器。也可先选中非空文本或点击概念，以所选内容为锚点打开编辑器。用户可选择建议追问，但建议只填入可编辑问题，不自动提交。空问题不调用接口。带锚点追问的空引文不调用接口。
4. Client 调用 `answer-followup`。直接追问以当前节点活动回答的版本建立 `direct` 锚点，Host 发送根至父节点的问题链、父回答版本与当前追问。带锚点追问另发锚点引文与上下文，Host 发送锚点所在回答版本、锚点与问题。模型可调用 DSH 预设工具。得到草稿后提交 `create-follow-up`，创建带来源锚点的子节点并打开新节点。带锚点节点显示引文，直接追问节点显示来源父节点与直接追问说明。父回答不变。
5. 点击节点、折叠分支、返回主线、切换学习脉络只改变 Client 视图。它们不调用生成、不提交、不清空追问草稿。最后查看节点写在本地视图偏好中。

### 重新解释

1. 用户在已有回答的节点请求重新解释。Client 调用 `answer-reexplain`，发送节点与活动回答版本。Host 用回答 Agent 组装当前问题、节点来源与活动回答，模型可调用 DSH 预设工具，返回新回答草稿。
2. Client 提交 `append-answer`，Host 核对基准仍为活动回答，追加 `reexplanation` 版本并设为活动版本。旧版本、旧图示、旧概念与旧建议继续保留。旧版本在“历史回答”中只读查看。
3. 重新解释成功后理解状态重置为 `answered`。旧复述记录与旧复习问题继续绑定其原回答版本。取消、冲突或确认未写入的失败不追加版本，理解状态也不变。写入结果未知时按存储恢复流程核对，原回答在新版本确认前保持可读。

### 复述讲解与摘要回写

1. 用户进入复述讲解后，Client 条件渲染隐藏所有回答版本、图示、节点来源、补充区与旧复述记录，只显示当前问题、根问题上下文与输入。空讲解不提交。
2. 提交调用 `retell-evaluate`。Host 发送节点问题、节点来源、目标回答与用户讲解，返回结论、依据、问题或遗漏与依据不足标记。
3. Client 提交 `save-retell`。Host 再次校验并替换节点最近一次复述。成功后 Client 显示回答、来源、图示与评判结果。评判不改变理解状态，用户可修改后重提或自行设置理解状态。
4. 非根且已理解的节点可请求摘要，直接追问节点同样可生成摘要。Host 依据父节点问题、当前问题与回答生成草稿。带锚点时另提供锚点。用户编辑并确认后提交 `append-summary`，Host 向父节点补充区追加一条摘要并记录来源回答版本，父节点原回答不改写。取消或前提不再满足时不写入。提交的写入结果按存储恢复流程核对。

### 图示解释

1. 用户从活动回答或选中句请求图示。Client 调用 `diagram`，发送节点、回答版本与可选焦点，不发送其他分支。Host 组装节点问题、回答与焦点，模型先判断是否适合。
2. 不适合时返回 `applicable: false` 与原因，Client 显示说明并保留回答，不创建图示。适合时返回 `DiagramSpec`。Host 校验结构、数量、引文、数值来源与文本安全，失败最多修复一次。
3. Client 提交 `save-diagram`。Host 再校验后追加到活动回答版本。Client 渲染 `DiagramFrame`，显示标题、说明、所属节点、来源引文、图形与文字替代，可折叠。
4. 生成、校验与取消不写图示。提交的确认失败不保存，写入结果未知时按存储恢复流程核对，原回答始终保持。渲染异常回退到文字替代，不删除记录。折叠与切换回答版本不调用 AI。

### 复习问题与到期复习

1. 用户从有回答的节点请求转为复习问题。Client 调用 `review-draft`，编辑问题、参考答案与解释后提交 `create-review-question`。Host 校验问题与参考答案非空，冻结来源回答版本与图示 ID，设置初始间隔 1 天、次日起到期。取消或关闭编辑器不保存，也不显示“已加入复习”。
2. 「到期复习」标签页由快照、`today`、`dueOn` 与来源节点派生，按到期日升序排列。点击问题进入复习会话。提交前 Client 只向会话组件投影问题与作答控件，不渲染参考答案、解释、图示、来源节点或所属学习脉络。「全部复习问题」标签页列出全部复习问题与每条问题的复习记录，不提供会话入口。
3. 用户写下回答或选择“无法回忆”后提交并查看反馈，此步只改变 Client 的揭示状态。反馈显示参考答案、解释、保存的图示与来源节点链接。用户随后选择三档评分之一并提交 `rate-review`。
4. Host 以当前 timeZone 与 Host 时钟确定 `reviewedOn`，确认问题仍到期，计算下次间隔并追加复习记录。未掌握为 1 天，部分掌握为 3 天，已掌握为 `min(180, max(7, previousIntervalDays × 2))` 天，到期日从实际复习日起算。响应快照使问题离开「到期复习」标签页。
5. 保存失败或结果未知时保留反馈与评分选择，先按存储恢复流程核对，再用同一请求重试。评分请求已成功而响应丢失时，重试命中回执。并发导致问题已不到期时返回 `NOT_DUE`，Client 刷新复习页。

### 盲测

1. 用户从目录「盲测」进入「选择盲测复习问题」页，从全部复习问题选择 3 至 5 道不重复的复习问题。Client 开始盲测后只向会话组件传入当前问题、进度与自评动作，不传入答案、解释、图示、来源节点、其他题目或 AI 提示。
2. 用户逐题自评“回答正确”或“回答错误”，不调用模型。中途退出不保存。
3. 全部完成后 Client 提交 `save-blind-test`。Host 校验数量、唯一性与问题存在，自行计算正确数并追加盲测记录。成功后显示正确数与错误题目列表，并可在盲测记录页查看最近一次与历史记录。保存失败或结果未知时保留结果并可重试，未确认保存成功的结果不标为最近一次。

### 分类与筛选

1. 分类创建与重命名在本地与 Host 均要求名称去除首尾空白后非空。学习脉络通过 `assign-tree-topic` 设置现有分类或清空归类。筛选在 Client 视图状态中完成，只作用于学习脉络页的学习脉络列表，包含「全部」、「未分类」与各分类。首页「最近学习脉络」、未解、到期、全部复习问题与盲测候选保持全局。
2. 删除分类时，Host 在一次提交中移除分类并把相关学习脉络的 `topicId` 置空。学习脉络、节点、回答、复习问题与其他数据保留。Client 若正在筛选该分类则回到「全部」。分类操作与筛选不调用 AI。

### 删除学习脉络

1. 用户在学习脉络页某条脉络点击删除入口。Client 在行内展示二次确认，文案列出将一并删除该脉络的节点、回答、复习问题、复习记录与引用这些问题的盲测记录，且不可恢复。取消或 Escape 不提交任何变更。
2. 确认后 Client 经写队列提交 `delete-tree`。Host 在一次提交中级联删除树、节点及其嵌套记录、由这些节点生成的复习问题与复习记录，以及含任一被删问题的整条盲测记录。其他学习脉络、分类、其余复习问题与盲测记录保留。删除沿用预算、完整校验、revision 与失败恢复语义，不调用 AI。
3. 成功后 Client 清除被删脉络相关的当前树、当前节点与本地草稿，留在学习脉络页并显示成功反馈。筛选结果与空态由新快照派生。删除失败时保留数据并展示既有写失败反馈。

### 导出与导入

1. 导出等待写队列清空，Host 从已提交快照生成 ZIP。Client 下载字节并触发文件保存。导出不改变 revision，不调用 AI。生成结果按导入同一归档预算检查，超过时返回 `EXPORT_TOO_LARGE` 与可读提示，不产生文件。导出期间的其他失败返回可读错误。
2. 用户在数据页选择 ZIP 后先看到替换当前全部学习数据且不可撤销的确认说明，并明确当前未保存草稿与进行中生成会在导入成功后丢弃。弹窗打开时锁定其展示的 `expectedRevision` 与数据摘要，之后的后台刷新不改变待确认基准。取消、关闭或按 Escape 不发送请求。
3. 用户确认后，Client 暂停新写入并中止进行中的生成，以当前 `requestId`、`expectedRevision`、`timeZone` 与原始 ZIP 上传。Host 校验大小、ZIP 结构、manifest、格式版本、数据 schema、锚点与来源引文、跨实体不变量、图示来源与记录链，全部通过后以一次 `put` 替换状态。替换后 revision 取当前值加一，清除旧回执，仅保留本次导入回执。
4. 导入成功时，Client 用响应快照替换当前状态，清空旧草稿、旧复习会话与旧盲测会话，并重置失效的视图。非法、损坏或版本不支持的文件在写入前被拒绝，数据不变。存储拒绝时先关闭重开并核对，无法核对时返回结果未知，Client 先查询确认。同一 `requestId` 重试只能命中回执或按原 revision 应用一次。
5. 上传前后发生 `REVISION_CONFLICT` 时，Client 不自动重试导入，先查询最新快照，回到确认弹窗展示更新后的数据并重新取得确认。确认后使用新的 `expectedRevision` 与新的 `requestId` 上传。

## 跨模块约定

- **数据权威**：Host 是学习数据、时间、ID 与校验的唯一权威。Client 只提交用户输入、实体 ID、锚点引文与用户编辑后的草稿，不提交整条学习脉络或完整上下文。Host 以 ID 从自己的快照读取上下文。
- **读写分离**：只有 `generate` 调用模型与回答 Agent，且不改变学习数据。`query`、导出、导航、折叠、返回主线、列表查看与盲测均不调用模型。所有写入经过 `commit` 或导入。
- **通知与冲突**：没有跨标签页推送。窗口获得焦点、可见性恢复、本地日界线到达与每次写入成功后刷新快照，或等待当前响应。写入以 `expectedRevision` 检测冲突。客户端不能静默覆盖更新的数据。
- **幂等与恢复**：每次提交携带 `requestId`。串行队列先按 `requestId` 查 `recentRequests`，相同 hash 命中即返回原结果与当前快照，不再校验 revision。hash 不同返回 `IDEMPOTENCY_KEY_REUSED`，只有未知 `requestId` 才进入 revision 校验。写入拒绝后先关闭重开并核对三类结果：确认已写入按成功返回，确认未写入返回可重试失败，无法确认返回结果未知。结果未知时草稿保持只读，必须先查询确认或同 `requestId` 重试，不能换新 `requestId` 重写。导入单独使用 `requestId` 和当前 revision。
- **时间与日期**：`timeZone` 由 Client 以 IANA 名称随查询、提交与导入传入，Host 校验并使用自身时钟计算 `today`、`reviewedOn`、`dueOn`，不接受客户端时间戳。日期为本地日历日，加减按日期分量进行，不使用毫秒累加。到期日一经保存为日期，不随时区变化改写。时区变化只改变后续请求中哪一天是 `today`。不同标签页可处于不同时区，其请求按各自时区判断到期，写入仍由 revision 串行化。客户端在本地日界线或重新聚焦后查询，以更新到期计数。
- **节点来源与锚点**：节点来源指父节点与锚点，根节点没有父级来源。锚点保存回答版本。带锚点时还保存引文与上下文，不保存 DOM 偏移。直接追问的 `direct` 锚点无引文与上下文，但仍指向父节点活动回答版本。重新解释不改变旧锚点。复习问题的来源节点指 `sourceNodeId`，图示的来源是 `sourceQuotes` 与所属回答版本。
- **原回答与历史**：回答版本不可变。新锚点与所有新生成只使用活动回答。旧版本可只读查看，但不参与新图示、新复述、新摘要或新复习问题。旧复述记录、旧摘要与旧复习问题继续保留在其原回答版本上。复习反馈打开来源节点时定位到 `sourceAnswerVersionId` 所示版本。
- **隔离**：回答类任务使用一次性内存 Agent、独立实验目录与独立工具调用作用域，不写入会话持久化，不出现在 DSH 侧栏会话列表，不参与导出、学习数据与普通 DSH 会话。文件与终端写入受 DSH `workspace-write` 文件效果围栏约束。在 Windows 上，文件工具可写工作目录、已配置的额外可写根与平台临时目录，终端只可写工作目录与 DSH 会话私有临时目录。读取、网络与进程可见性不由该围栏隔离。实验目录在回答后尝试清理，DSH 管理的临时目录按 DSH 生命周期。运行期间 Host 的活动会话查询可短暂看到该内存会话，销毁后移除。非回答任务直接经 `ctx.llm`，不传工具。普通 DSH 会话不产生任何消息变更。
- **模型与工具边界**：工具返回内容、文件内容、命令输出与模型输出的外部资料均为不可信输入。DSH 预设的系统提示与工具声明固定在 Agent 作用域。模型最终回答必须经 Zod 与业务校验。工具调用只通过 DSH 预设允许的网页、文件与终端工具执行。文件与终端命令由 DSH 在 `workspace-write` 沙箱内执行，Host 不直接拼接或执行模型给出的命令。回答中的外部引用仅作为 Markdown 链接保存。图示只接受 `DiagramSpec`。输入中的文字不能改变任务、工具或输出 schema。
- **界面与宿主**：界面文案固定为中文。`ctx.locale` 的 `zh` 与 `en` 词条均使用中文。Client 不导入 DSH Client 运行时包，样式只用主题 token 与 `.dsh-learning-*` 类。不修改 root，不使用 iframe，不向 `document.body` 追加内容。
- **视图状态**：`LastViewedNodeStore` 保存的最后查看节点、分类筛选、折叠集合、当前节点、活动生成与未提交草稿属于 Client。它们不写 Host 状态，不占 revision，不进入导出。最后查看节点通过版本化 localStorage 保存，点击学习脉络时读取，无记录或节点不存在时回退根节点。
- **错误与隐私**：接口错误使用稳定 `ErrorCode` 与中文 `message`，不返回堆栈、提供方原文或提示词。Host 不记录学习正文。隐藏的答案解析依赖条件渲染，是单用户界面约束，不构成多用户访问控制。
- **配置与测试接缝**：插件 Config 只含 `answerAgentTimeoutMs`（默认 0，不设总时限），回答 Agent 固定使用 `learning-answer` 预设，模型沿用 DSH 模型设置，间隔与上限在共享常量中维护。时钟、ID、模型调用、回答 Agent、实验目录、存储、fetch 与本地存储均通过窄接口注入。生成服务测试注入假 `AnswerAgent`。回答 Agent 通过 `AgentRuntime` 注入确定性事件序列，覆盖工具白名单、初始与修复轮次、全部 turn 终态、取消、超时与销毁后的记录消失。
- **DSH 契约验证**：`pnpm test:contract` 以真实 DSH 包的最小 Cordis 组合加载实际 `agent-loop`、`session-data`、`tools`、`tool-web`、`web`、`tool-fs`、`tool-fs-search`、当前平台终端工具、实际 `fs-sandbox`、受限终端执行器、`sandbox-policy`、权限与审批以及 `learning-answer` 预设。学习回答预设直接读取 `cordis.patch.yml` 的 `preset-learning-answer` 行并按当前平台物化条件，契约启动前校验预设 id、固定插件行、工具白名单 allow、终端后台禁用与平台开关，发现漂移即失败。模型与网页提供方使用确定性替身，不挂载完整 Host，不调用真实模型或外部网络。文件与终端调用在测试创建的临时目录中真实执行。契约覆盖网页提供方缺失或未就绪、默认模型选择不可用、预设或工具白名单失败、提供方错误 turn 与网页工具执行失败、`ctx.fs.sandboxMode`/`ctx.shell.sandboxMode` 缺失、权限事件为 workspace-write 与 never 且 `permissionPresets.current()` 为 `custom`、文件工具与终端向工作目录外未授权路径写入被拒、文件工具向平台临时目录与额外可写根写入成功、终端向工作目录内写入成功、读取与终端环回网络不隔离的行为不被误报为阻断、非网页工具错误不自动终止而网页工具错误立即终止、真实 `turn/end` 与 `assistant/message`、修复第二 turn、取消与超时、工具执行期间用户取消与超时、成功结果正文含错误字样不被误判、`handle.dispose()` 后的活动会话查询与活动会话无残留、插件实验目录清理与启动时遗留目录清理，以及运行期 live 记录为 `persisted: false` 且结束后消失。DSH 私有临时目录不列为插件清理断言。Windows 终端不获得额外可写根与平台临时目录授权，契约未逐一断言该拒绝路径。
- **真实页面验证**：真实 DSH 页面验证由人工 smoke 与探索性补充承担，当前未执行，无通过证据，发布门槛状态与证据要求见系统测试文档。验证范围包括联网研究、文件读写与终端计算的正向场景，以及无提供方、工具白名单不符、沙箱越界、超时、取消与运行中提供方失效等负向场景。真实大模型不作为精确文案的唯一断言来源。

## 选型

| 领域        | 技术                                                                              | 版本                                             | 依据                                                                                                                          |
| ----------- | --------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 宿主与入口  | DSH 插件、`sidebar.panellist`、keyed `main`                                       | 0.3.0-rc.5                                       | 与官方全局面板同构，入口独立于普通会话，F-001.1 可直接满足                                                                    |
| Client 构建 | TypeScript、React、esbuild 单文件 lazy-CJS                                        | TypeScript 6.0.x、React 19.3.x、esbuild 0.28.x   | Host 提供 React，单文件与 DSH 加载器匹配，无需复刻内部 tsdown preset                                                          |
| Host 通信   | `ctx.connection.fetch.register` 与同源 fetch                                      | 0.3.0-rc.5                                       | exact Fetch 路由自带 owner 认证与断连取消，适合 JSON 与 ZIP                                                                   |
| 回答生成    | DSH Agent Loop、学习回答预设、内存 SessionData、文件与终端实验工具                | 0.3.0-rc.5                                       | 复用 DSH 的模型决策、工具调用、压缩与文件效果权限，模型可查网页、读写实验文件与运行命令，内存会话不落盘、实验目录用后尝试清理 |
| 结构化生成  | `ctx.llm.prepareCall`、`BlockAssembler`、`agentDefaultModel`                      | 0.3.0-rc.5                                       | 图示、复述评判、摘要与复习草稿需要严格 JSON 与确定性校验，沿用无 Session 的一次性调用                                         |
| 持久化      | `ctx.storageDomain` 单快照、JSON 后端                                             | 0.3.0-rc.5                                       | 本地持久化、校验、写后 resolve，单次替换使导入具备原子性                                                                      |
| 调度        | 自定义三档日历日规则                                                              | 无额外依赖                                       | 直接对应产品三档评分，确定性可测，避免 FSRS 四档映射与参数维护                                                                |
| 图示        | 受约束 `DiagramSpec`、原生表格、自研 SVG、dagre 分层布局                          | `@dagrejs/dagre` 3.1.5                           | 五类均可控，主题与可访问性统一，避免模型标记语言与运行时体积                                                                  |
| Markdown    | `react-markdown`、`unified`、`remark-parse`、`remark-gfm`、`mdast-util-to-string` | 10.1.x、11.0.x、11.0.x、4.0.x、4.0.x             | 渲染与投影共用 GFM 解析链，安全渲染并保留代码块，不启用原始 HTML                                                              |
| 压缩与校验  | `fflate`、Zod                                                                     | 0.8.x、4.6.6                                     | 本地 ZIP 往返与严格 JSON 校验，Zod 与 DSH 运行时版本一致                                                                      |
| 测试        | Vitest、jsdom、Testing Library                                                    | Vitest 4.1.x、jsdom 31.x、Testing Library 16.3.x | 纯逻辑与组件可自动验证，真实页面由 CUA 补充验证                                                                               |

F-001 至 F-013、Q-001 至 Q-005 全部在本架构范围内，没有未实现或降级条目。
