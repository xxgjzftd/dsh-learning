# 概念表

| 概念 | 代码标识符 | 定义 | 禁用别名 |
| --- | --- | --- | --- |
| 学习入口 | `LEARNING_PANEL_ID` | 侧栏中标识学习视图的入口常量，值为 `learning`。 | 学习菜单、学习面板 |
| 学习视图 | `LearningPage` | 展示提问、追问、复述、图示、复习、盲测、主题与导入导出的页面。 | 学习界面、学习工作台 |
| 学习数据 | `LearningData` | 由主题、追问树、节点、复习问题、复习记录与盲测记录构成的数据集合。 | 课程数据、知识库 |
| 学习状态 | `LearningState` | 由学习数据、revision 与操作回执组成的持久化状态。 | 状态文档、总状态 |
| 学习快照 | `LearningSnapshot` | 由 `revision`、`data`、`today` 与 `timeZone` 组成的只读响应视图，不含 `recentRequests`。 | 状态快照、响应副本 |
| 追问树 | `InquiryTree` | 以根问题为根节点、按追问关系组织的树。 | 学习树、问题树 |
| 节点 | `LearningNode` | 追问树中的一个问题及其回答版本、理解状态、摘要与复述记录。 | 卡片、问题卡、知识卡片 |
| 根节点 | `rootNodeId` | 追问树中没有父节点且承载根问题的节点。 | 主节点、树顶节点 |
| 当前节点 | `currentNodeId` | Client 当前正在查看的节点。 | 焦点节点、活动节点 |
| 当前树 | `currentTreeId` | Client 当前打开的追问树。 | 打开树、活动树 |
| 回答版本 | `AnswerVersion` | 节点中一次不可变的回答及其概念、建议追问与图示。 | 回答副本、答复稿 |
| 活动回答 | `activeAnswerVersionId` | 节点当前用于新操作的回答版本。 | 当前回答、最新回答 |
| 锚点 | `Anchor` | 新追问引用的来源回答版本、选中文本与上下文。 | 引用位置、定位点 |
| 来源 | `parentId`、`anchor` | 非根节点的父节点与锚点，根节点没有父级来源。 | 引用出处、来源标记 |
| 来源节点 | `sourceNodeId` | 复习问题所来自的节点。 | 原节点、出处节点 |
| 来源回答版本 | `sourceAnswerVersionId` | 复习问题创建时冻结的来源回答版本。 | 原始回答版本、基准版本 |
| 理解状态 | `UnderstandingState` | 节点的已解答、已理解、未理解或暂缓状态。 | 掌握程度、学习阶段 |
| 摘要回写 | `SupplementRecord` | 非根且已理解节点确认后追加到父节点补充区并绑定来源回答版本的摘要。 | 总结、回写内容 |
| 补充区 | `supplements` | 父节点中展示子节点摘要回写的区域。 | 主线补充、笔记区 |
| 复述讲解 | `retell` | 用户隐藏回答后用自己的语言讲解并由 AI 给出评判的交互。 | 费曼讲解、复述模式 |
| 复述记录 | `RetellRecord` | 节点最近一次成功保存的讲解、评判结论、依据与问题遗漏。 | 复述存档、讲解存档 |
| 图示解释 | `diagram` | 根据活动回答或选中的句子生成并展示图示的任务与功能。 | 配图、插图、图形解释 |
| 图示 | `DiagramRecord` | 归属于回答版本的一条图示及其焦点、规格与创建时间。 | 图示对象、图表记录 |
| 图示规格 | `DiagramSpec` | 模型输出并经校验的图示结构。 | 图形描述、Mermaid 源码 |
| 图示类型 | `DiagramKind` | 对比表、流程图、状态机、时序图与概念关系图之一。 | 图表种类、图形种类 |
| 图示依据 | `sourceQuotes` | 图示规格中来自当前问题、回答或选中句的逐字引文。 | 图源、参考出处 |
| 图示焦点 | `focus` | 图示对应的选中句引文与上下文，为空表示整段回答。 | 高亮范围、目标句 |
| 复习问题 | `ReviewQuestion` | 从节点回答生成、带参考答案、解释、调度与来源信息的问题。 | 复习卡片、记忆卡、复习题 |
| 复习队列 | `reviewQuestions` | 全部已保存复习问题的集合。 | 题库、复习池 |
| 到期复习 | `deriveDueQuestions`、`selectDueQuestions` | 到期日不晚于 today 的复习问题集合。 | 今日复习、待复习 |
| 复习记录 | `ReviewRecord` | 一次复习评分的评分、时间、前后到期日与间隔。 | 评分日志、复习历史 |
| 复习评分 | `ReviewRating` | 未掌握、部分掌握与已掌握三档之一。 | 掌握等级、回答质量 |
| 盲测 | `BlindTestSessionState` | 从全部复习问题选择 3 至 5 道并逐题自评的会话。 | 小测、随机测试 |
| 盲测记录 | `BlindTestRecord` | 已完成盲测的题目、逐题正确性与完成时间。 | 盲测数据、测试存档 |
| 盲测结果 | `deriveLatestBlindTest`、`selectLatestBlindResult` | 最近一次盲测记录及其正确数量与错题列表。 | 测试结果、分数页 |
| 主题 | `Topic` | 用于归类追问树的命名分组，一棵树至多属于一个主题。 | 分类、专题 |
| 主题筛选 | `topicFilter` | Client 中筛选追问树列表的主题值。 | 分类筛选、标签过滤 |
| 未归类 | `uncategorized` | 未设置主题的追问树筛选值。 | 无主题、默认主题 |
| 未解问题 | `deriveUnresolvedNodes`、`selectUnresolvedNodes` | 理解状态为未理解或暂缓的节点。 | 待解决问题、未掌握问题 |
| 最后查看节点 | `LastViewedNodeStore` | 由版本化 localStorage 适配器按追问树保存的上次打开节点，存储键为 `LAST_VIEWED_NODE_STORAGE_KEY`。 | 上次节点、最近节点 |
| 追问草稿 | `FollowUpDraft`、`followUpDrafts` | Client 中按节点保存的未提交追问输入，草稿包含锚点与校验提示。 | 追问缓存、待发问题 |
| 操作回执 | `AppliedRequest` | 记录请求标识、请求摘要、结果与 revision 的幂等记录。 | 幂等凭据、回执记录 |
| 生成任务 | `GenerationTask` | 一次由模型生成回答、图示、评判、摘要或复习问题草稿的请求。 | AI 任务、模型请求 |
| 变更 | `Mutation` | 一次提交中原子应用的数据修改。 | 改动、变更指令 |
| 可追问概念 | `concepts` | AI 在回答中标记、可点击发起追问的词语，最多三个。 | 知识点、关键词 |
| 建议追问 | `suggestedQuestions` | AI 提供且可编辑的追问问题，最多三条。 | 推荐问题、追问建议 |
| 引文 | `quote` | 锚点或图示焦点保存的用户选中原文。 | 选中内容、引用文本 |
| 参考答案 | `referenceAnswer` | 复习问题用于核对掌握情况的答案。 | 标准答案、核对答案 |
| 解释 | `explanation` | 复习问题中说明参考答案的内容。 | 释义、解说 |
| 日历日 | `DateKey` | Host 在请求时区下计算的 `YYYY-MM-DD` 日期。 | 日期字符串 |
| 时区 | `timeZone` | Client 传入并由 Host 校验的 IANA 时区标识。 | 时差、地区 |
| 到期日 | `dueOn` | 复习问题下一次应复习的日历日。 | 截止日、下次复习时间 |
| 复习间隔 | `intervalDays` | 本次评分后距下次到期的天数。 | 记忆间隔、复习周期 |
| 请求标识 | `requestId` | Client 为一次可重试写入生成的幂等标识。 | 请求编号、请求 ID |
| 数据版本 | `revision` | 学习状态每次成功写入后递增的整数。 | 数据编号、修订号 |
| 回答 Agent | `AnswerAgent` | 由 Host 创建、使用内存会话运行 DSH Agent 循环的一次性 Agent，负责首次回答、追问回答与重新解释，使用网页、文件与终端工具。 | 隐式 Agent、后台助手、临时机器人 |
| 学习回答预设 | `LEARNING_ANSWER_PRESET` | 插件随包提供并固定使用的 DSH Agent 预设，决定系统提示、允许工具、工作目录提示与压缩，不包含子代理等工具。 | 学习聊天预设、默认聊天、回答 Agent 预设 |
| 工具白名单 | `ANSWER_TOOL_NAMES` | 回答 Agent 允许使用的 DSH 工具名称集合：网页搜索、网页读取、文件读写编辑与搜索，以及当前平台的终端工具。 | 工具清单、工具集 |
| 实验目录 | `AnswerSandboxManager`、`sandboxDir` | 每次回答单独创建的工作目录，也是 DSH workspace-write 的工作区根。文件工具还可写已配置的额外可写根与平台临时目录，Windows 终端只可写工作目录与 DSH 会话私有临时目录。读取、网络访问与进程可见性不由此隔离，回答结束后尝试清理。 | 临时工作区、沙盒路径 |
