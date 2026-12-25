# 人类学习方法证据调研

**面向**：自用 DSH 学习插件（`dsh-learning`）  
**日期**：2026-12-24  
**类型**：定向证据综述，不是 PRISMA 系统综述或原创元分析。优先采用同行评议的元分析、系统综述、RCT 和重要原始实验；引用的效应量均来自各研究自身，不同研究的对照条件与结果指标不同，不能直接横向排名。  
**核心问题**：对人类学习而言，哪些方法有可靠证据、边界在哪里，以及这些证据应如何变成插件的默认交互？
**延伸设计**：[可分支的追问 + 图示解释设计草案](./branching-and-visuals-design.md)

---

## 一、结论摘要

1. **没有单一“最好的学习方法”。** 证据最稳定、最值得优先产品化的，是一组相互配合的认知活动：**主动提取 → 具体反馈 → 间隔后再提取 → 解释与应用**。
2. **检索练习（主动回忆）是性价比最高的核心动作。** 课堂元分析中平均测试效应为 `g = 0.37`，早期实验室/课堂元分析约为 `g = 0.50–0.61`。但“做选择题”不等于有效提取；短答、解释和生成答案更重要，而且**没有反馈的测试只完成了一半**。
3. **间隔效应很强，但不必迷信复杂调度算法。** 间隔后的提取明显优于集中提取；但“扩张间隔”并不显著优于“均匀间隔”（`g = 0.034`）。本轮没有找到 FSRS 优于 SM-2 或固定间隔的同行评议 RCT；FSRS 的公开基准主要衡量回忆概率预测。FSRS 可以作为好用的默认调度器，但不应被当成学习科学定论。
4. **新手与专家需要不同安排。** 新手先看带解释的样例、做完成题，再逐步撤掉支架；已有基础的人应更早进入独立解题。把所有内容固定成“先看例题”或“直接做题”都不对。
5. **交错练习有条件。** 它更适合高相似度、容易混淆的概念或题型；对无关主题随机混排、或一开始就交错，可能无效甚至更差。先分块学会，再交错辨别。
6. **学习时的流畅感不是学会的证据。** 重读、看 AI 讲解、当场答对都会让人感觉良好；真正要看的是延迟一段时间后、没有提示和 AI 时的提取与应用表现。
7. **AI 既可能是教练，也可能是拐杖。** 同一模型在不同护栏下结果相反：无约束的 GPT-4 使练习成绩提高 48%，但撤走 AI 后考试比对照组低 17%；带渐进提示、避免直接给答案的 GPT Tutor 使练习提高 127%，并基本消除了考试负效应。AI 应做提问、提示、反馈和草稿，而不是第一时间的答案机或掌握度裁判。
8. **对自用开发者的含义**：不需要课程平台、学习风格测试或排行榜。需要的是一个低摩擦的“问题收件箱 + 有反馈的主动回忆 + 间隔复习 + 少量解释/应用练习”，以及一个不抢走思考过程的 AI。

> 一句话设计原则：**让学习者在必须动脑的时刻先产出，随后得到具体反馈，并在快忘时再来一次；AI 只在这条链上做教练，不做捷径。**

---

## 二、证据地图：哪些方法值得押注

**证据强度口径**（本文判断）：**强**＝多项元分析/系统综述/RCT 方向一致；**中**＝有支持但异质或依赖条件；**有限**＝直接证据少；**争议**＝结果不一致。

### 1. 检索练习 / 主动回忆：强

**做法**：合上材料，从记忆中写出、说出或解释答案，再核对。相比重读、再认或重复接触，它更有利于长期保持。

**关键证据**

- Rowland（2014）的元分析（61 项研究、159 个效应量）发现测试相对重读的总体效应 `g = 0.50`；有反馈时 `g = 0.73`，无反馈时 `g = 0.39`；自由回忆优于再认题。
- Adesope 等（2017）纳入 118 个实验、272 个独立效应，总体 `g = 0.61`；相对重读的效应为 `g = 0.51`。
- Yang 等（2021）整合 222 项研究、48,478 名学生，课堂测试效应 `g = 0.499`。
- 在更贴近真实课堂的 2026 年元分析中，53 项研究、7,303 名参与者、233 个效应量的平均测试效应为 `g = 0.37`（Ruitenburg 等，2026）。
- Karpicke 与 Blunt（2011）发现，提取练习在有意义学习上优于以概念图方式进行精细加工学习；概念图有助于组织，但不能替代提取。
- Karpicke 与 Roediger（2008）的经典实验也显示：单纯重复学习对延迟回忆帮助有限，而重复提取带来明显收益。

**边界**

- **反馈是关键调节项。** 测试本身不是魔法；答错后看到正确答案与解释，才能纠正错误并巩固正确表征。
- **题型与学习结果要匹配。** 回忆/短答通常比再认更能考察生成；课堂数据中两者差距可能缩小。对于迁移，提取后的应用与推理题更值得关注。
- **迁移不是自动发生的。** Pan 与 Rickard（2018）纳入 122 项实验、192 个迁移效应量，平均迁移为正（约 `d = 0.40`），但在某些材料、题型或校正发表偏倚后会出现弱、零甚至负效应。要练什么，就要在输出上尽量接近什么。
- 对高度复杂、元素交互性很强的材料，有研究质疑单纯提取是否足够；也有研究反驳。保守做法是：**复杂内容先给样例/结构支架，再提取关键关系，并配合反馈**。
- Carpenter 等（2022）的综述把间隔与提取并列为最具应用价值的两个学习策略，并指出元认知会决定学习者是否真的使用它们。

**对插件**：默认先问后答；问题以短答、解释、比较、预测为主，选择题只是辅助；在用户作答前不要显示答案；每次作答后都给出正确内容、简短解释与来源。

### 2. 间隔练习：强；最佳间隔：中；具体调度算法：有限

**做法**：把同一内容的提取分散到不同时间，而不是一次集中重复。

**关键证据**

- Cepeda 等（2006）综合 839 个评估、317 个实验：间隔学习优于集中学习；间隔效果还与目标保留时间有关。
- Cepeda 等（2008）发现，最优间隔随测试延迟增长，但占延迟的比例会变化：对 1 周后的测试，最优间隔约为延迟的 20–40%；对 1 年后的测试，约为 5–10%。**不是“间隔越久越好”。**
- Latimier 等（2021）的元分析中，间隔提取相对集中提取的效应 `g = 0.74`；但“扩张间隔”与“均匀间隔”之间没有显著差异（`g = 0.034`）。
- 连续重学（successive relearning）把“提取到标准”与“跨天重新学习”结合。Rawson 与 Dunlosky（2011, 2022）报告其长期保持收益较好，但直接文献仍相对有限。
- 真实课堂元分析中的平均间隔效应较小：`g = 0.20`（Ruitenburg 等，2026）。这提醒我们，实验室效应外推到课堂、成人自学时会缩水，但方向不变。
- **FSRS 与调度算法**：FSRS/KDD 2022 的工作（Ye 等，2022）主要是记忆模型与短期复习路径优化；公开的 SRS Benchmark（Open Spaced Repetition，2026）评价的是回忆概率预测与复习成本，不是延迟学习成绩。本轮检索未找到证明 FSRS 优于 SM-2 或固定间隔的同行评议 RCT。

**对插件**：

- 复习间隔以“天”为单位，从约 1 天后开始，随成功次数拉长；答错/模糊则缩短。
- 新条目不要刚收进来就进入到期队列；先完成一次有效学习与提取，再开始排期。
- 调度器可替换、可解释，暴露目标保留率/每日负担；不要用算法神秘感代替可验证的延迟表现。
- 可以加入“连续重学”：不是做完一次就结束，而是在后续间隔中再次提取到稳定正确。

### 3. 反馈：中—强；具体内容比“即时还是延迟”更重要

**做法**：在尝试之后告诉学习者哪里对、哪里错、为什么，以及下一步怎么改。

**关键证据**

- Wisniewski 等（2020）纳入 435 项研究、994 个效应、N > 61,000，总体 `d = 0.48`，但异质性很高；反馈的类型与内容会显著改变结果。
- Rowland（2014）中，有反馈的测试效应（`g = 0.73`）明显高于无反馈（`g = 0.39`）。
- 反馈时机：Kandemir 等（2026）的计算机辅助学习元分析发现，即时与延迟反馈的总体差异不显著（`g = 0.03`，95% CI −0.08–0.13）。不必执着于“秒回”，但反馈必须在学习流程内闭环。
- 只给分数/等级通常不如给出具体评语；针对任务和过程的解释性反馈更可能有效。泛泛的“你很聪明”或与任务无关的反馈可能无效，甚至有害（Kluger & DeNisi，1996）。
- Shute（2008）与 Hattie、Timperley（2007）都强调：反馈应具体、可操作，回答“现在在哪、要去哪、下一步怎么走”，避免把注意力从任务引向自我评价。

**对插件**：每次尝试后提供“正确答案 + 为什么 + 来源摘录”是底线；答错时允许再看解释后重试一次；AI 反馈只在用户作答后出现，必须指出具体缺陷和下一步，不做泛泛鼓励或唯一裁决。

### 4. 自我解释与“教别人”：中—强，有条件

**做法**：让学习者用自己的话说明为什么、如何运作、何时失效、与什么相似或不同。

**关键证据**

- Bisra 等（2018）对 64 项报告、69 个效应量的元分析显示，自我解释提示的平均效应 `g = 0.55`。
- “学习后教别人”也有支持：Kobayashi（2019）纳入 28 项研究，仅准备教 `g = 0.35`，准备后实际教 `g = 0.56`；Kobayashi（2024）的另一项元分析将整体效应估计得更小（`g = 0.27`，有教学预期时 `g = 0.48`），异质性和边界条件明显。
- Lachner 等（2021）发现，写解释给虚构学生只带来较小效应（`g = 0.22`），口头解释优于书面解释。
- “费曼技巧”作为一整套流程，本轮没有检索到直接对照试验；支持的是它拆出来的成分：自我解释、教学预期、生成性讲解、发现并补上缺口。

**对插件**：不要要求每张卡都“讲给 AI 听”。每轮挑 1–2 个核心概念做解释/反讲，要求完整说明因果、边界或例子；AI 以 rubric 检查缺了什么，并追问一个缺口即可。对自用插件，可选的 60 秒口述比多一个复杂评分页面更实在。

### 5. 样例、完成题与指导渐隐：新手强，专家应反转

**做法**：新领域先看带解释的样例，再做完成题（部分步骤被挖空），最后独立解题；不是一上来就丢进题库。

**关键证据**

- Barbieri 等（2023）的数学元分析（55 项研究、181 个效应量）发现样例条件优于对照，`g = 0.48`。
- 更经典的 Sweller 与 Cooper（1985）代数实验已经发现：对新手而言，学习完整样例可以替代一部分解题练习，并改善后续解题表现。
- Tetzlaff 等（2025）对 60 项专长逆转实验的元分析显示：高教学辅助对低先备知识学习者有利（`d = 0.505`），对高先备知识学习者反而有负向影响（`d ≈ −0.43`）。这就是**专长逆转效应**（Kalyuga 等，2003）。
- Kirschner 等（2006）总结，最少指导的发现式/探究式学习通常不如有指导的方案；有指导的探究也可以有效。
- 编程领域：Muldner 等（2023）的综述指出，带解释的代码样例、子目标标注、程序可视化、Parsons 题（重排代码块）和完成题等都有研究支持。对新手，看到程序输出作为反馈也比只看到对错更有利于学习（Leinonen 等，2023）。

**对插件**：

- 新建主题时先提供 3–7 个关键问题和 1–2 个带解释的样例/来源，再过渡到“预测 → 修改 → 独立回答/编写”。
- 根据表现撤掉支架：完全解出后减少提示；连续稳定则直接进入独立提取。
- 编程练习应尽量给运行结果和测试反馈；如果只能给文字题，就明确标注这是概念检查，不等于会写代码。

### 6. 交错与迁移：中；条件比口号重要

**做法**：把相关但容易混淆的题目/概念混排，而不是成块重复；把同一知识用于不同情境。

**关键证据**

- Brunmair 与 Richter（2019）的元分析（59 项研究、238 个效应量）发现总体交错效应 `g = 0.42`，但材料差异很大：绘画约 0.67、数学约 0.34；说明文与味觉不显著；词汇甚至出现分块更优。
- Ruitenburg 等（2026）在真实课堂中的交错效应为 `g = 0.40`，同样受反馈等因素调节。
- 交错有效的一个关键条件是**相似且易混淆**：学习者必须辨别“这题到底属于哪一类、该用哪个方法”。完全不相关的主题混排不会产生这种收益。
- 迁移方面：检索练习可产生中等迁移（约 `d = 0.40`），在不同题型、应用和推理题上表现最好，但对未练材料、表层特征变化或远迁移可能减弱（Pan & Rickard，2018）。项目制学习的证据混杂，不能把“做过项目”当作迁移的保证。

**对插件**：

- 复习队列默认在**同一主题或相近主题**内交错；不要随机打散全部领域。
- 对刚开始学的主题使用“单主题聚焦”；等基础建立后再交错。
- 在回忆稳定后加入变式和应用题：换场景、换数据、换问法；编程题可用实际测试验收。

### 7. 刻意练习、项目与真实任务：必要但被夸大

**关键证据**

- Ericsson 等（1993）的刻意练习强调明确目标、针对弱项、即时反馈、反复修正，而不是“累计时间”。Macnamara 等（2014）的元分析（88 项研究、11,135 人）发现，练习量解释的成绩差异在游戏/音乐/体育/教育/职业领域分别约 26%/21%/18%/4%/<1%，总体 `r = 0.35`、约 12% 方差。定义与测量仍有争议。
- 项目制学习（PBL）的元综合显示，它在长期保持、技能和满意度上可能更好，但标准短考下传统教学常更好；证据多来自学校教育，且质量不一。
- 真实任务能提供情境与动机，但只有在**目标明确、难度合适、有反馈、有复盘**时才成为有效练习；“做项目”本身不是方法。

**对插件**：把练习做成针对薄弱点的小任务，给出反馈并逐步加难；真实项目作为应用场，不是替代提取和反馈的捷径。不要用“学习分钟数”或“完成项目数”当核心指标。

### 8. 元认知、动机与材料设计：重要，但不要变成花活

**关键证据**

- **元认知错觉**：重读、材料在眼前时的流畅感会抬高学习判断（Koriat & Bjork，2005）；学生学习时也常偏好重读而非提取（Karpicke 等，2009）。**先闭卷提取、再看答案并记录信心**，比只凭阅读后的感觉更能校准（Miller & Geraci，2014）。
- **自我调节**：显性策略教学 + 练习 + 反馈的干预有中等效应；泛泛的“写反思日记”证据较弱。
- **目标与习惯**：具体、有挑战性的目标优于“尽力而为”，但需要反馈和能力匹配（Locke & Latham，2002）；if–then 计划对目标达成有中到大的平均效应（`d = 0.65`，Gollwitzer & Sheeran，2006）。习惯形成通常需要数周至数月（Lally 等，2010），偶发中断不等于失败。
- **动机**：自主、胜任、关联感与内在动机相关（Ryan & Deci，2000）；内在动机更预测质量，外在激励更预测数量。游戏化平均效应小到中等且高异质（Sailer & Homner，2020）；连续打卡在部分情境中能提升使用与成绩（Aulagnon 等，2025），但不应成为核心或惩罚机制。
- **材料设计**：关键解释贴近问题、一次一个子题、删掉装饰、突出线索、分段呈现；这些“减负”原则在中到强证据范围内，但不要把它们当作主菜，更不能替代提取与反馈。

**对插件**：设置可选信心判断、延迟盲测和简短复盘；目标由用户定，系统只提供可控提醒；不搞排行榜、断签惩罚和复杂徽章系统；不做“学习风格测试”。

### 9. 应降温或放弃的流行说法

| 说法 | 证据判断 | 对我们的意义 |
|---|---|---|
| “按视觉/听觉/动觉学习风格匹配教学” | 没有可靠证据支持匹配假设（Pashler 等，2008；后续实验亦未支持） | 不做风格分型，不做匹配推荐；按任务和实测表现决定呈现方式 |
| “重读、划线是主要学习法” | 效用低（Dunlosky 等，2013） | 只能作为输入/摘录手段，不能作为核心学习活动 |
| “学习金字塔百分比” | 缺乏可靠原始证据 | 不用它背书“教别人能记住 90%” |
| “左脑型/右脑型” | 缺乏神经科学支持 | 不做相关测试或营销 |
| “遗忘曲线决定一切” | 遗忘曲线是特定材料/任务下的现象，不是普适定律；间隔取决于目标保留期 | 不按一条固定曲线安排所有内容 |
| “交错总是更好” | 有整体效应，但强依赖材料相似性与反馈 | 只交错相近、易混淆内容 |
| “FSRS 已被证明优于其他算法” | 预测准确度有基准；缺少与 SM-2/固定间隔直接比较的学习成绩 RCT | 用其作为透明、可替换的调度器，不神化 |
| “AI 讲得清楚，所以学得更快” | 流畅 ≠ 学习；无约束 AI 可能损害独立表现 | 先尝试、再提示、要输出、延迟验收 |

---

## 三、生成式 AI 作为学习教练：最关键的证据

### 1. 平均效应是正的，但异质性很高

2025–2026 年的多项元分析对 ChatGPT/生成式 AI 的学习效应给出正向平均估计（例如 Han 等，2025：`SMD ≈ 0.45`，68 项研究、337 个效应，`I² = 95%`；Deng 等，2025：`g ≈ 0.71`，51 项实验）。但这类结果存在几个严重限制：研究设计高度异质、结果多为即时或短期测验、部分依赖学生自报，且有的估计在发表偏倚校正后不再稳健。**不要把“AI 平均有效”理解为“任何 AI 学习产品都有效”。**

### 2. 两个直接改变设计的田野实验

**Kestin 等（2025，Scientific Reports）——有护栏的 AI 导师可以优于主动学习课堂**

- 194 名哈佛本科生，随机交叉设计，两个物理主题；对照为**主动学习课堂**，不是被动的讲授。
- 定制 GPT-4 导师（PS2 Pal）在系统提示中要求：分步引导、先提问再揭示、给即时反馈、避免直接给最终答案；并融入主动参与、认知负荷和成长型思维等教学设计。
- 结果：AI 组显著学到更多、用更少时间；中位后测 4.5 vs 3.5（合并前测中位数 2.75），中位用时约 49 vs 60 分钟；参与感和动机也更高。
- **边界**：短时、单课程、即时后测、无长期保持追踪；AI 条件还改变了地点/节奏/视频等。它证明的是“精心设计的 AI 活动可以很强”，不是“通用 ChatGPT 能替代课堂”。

**Bastani 等（2025，PNAS）——没有护栏的 AI 会变成拐杖**

- 近 1,000 名土耳其高中生，数学练习田野实验；同一 GPT-4 模型，两种界面。
- **GPT Base**（类标准 ChatGPT）：练习成绩提高 48%；但随后**撤走 AI** 的考试，比从没有 AI 的对照组低 17%。
- **GPT Tutor**（系统提示要求给渐进提示、避免给出完整答案，并附教师解答与常见错因）：练习成绩提高 127%，考试负效应基本消除；但考试与对照组相比也没有显著提升。
- 结论：同一个模型，护栏不同，结果可以从“练习更好但独立表现更差”变为“至少不伤害”。训练时的表现不等于学习。

**Fan 等（2025，BJET）——AI 可能让产出更漂亮，却让学习更浅**

- 117 名大学生随机分到 ChatGPT、人类专家、写作分析工具、无工具等条件。
- ChatGPT 组的作文分数提升最大，但知识获得与迁移测验没有显著优势；各组任务后内在动机无显著差异。过程数据显示自我调节/元认知活动可能有差异，作者用“元认知懒惰”来概括。
- 这是写作任务的实验，不能外推到所有学习；但和 Bastani 的“拐杖”机制一致：**让 AI 代做部分认知工作，可能提高成品质量，却不提升可独立调用的能力。**

### 3. AI 生成材料与反馈：适合做草稿，不适合无审查入队

- AI 生成题目的质量研究大多集中在医学教育：总体可与人类题相比，但异质性高、偏倚风险不低，适合低风险的形成性练习，不是高风险考试的替代品（Alani 等，2026）。
- AI 反馈与人类反馈的比较也没有稳定优势；一项 2026 年元分析的效应估计为 `g = 0.25`，95% CI 包含 0（Kaliisa 等，2026），异质性很高。
- 因此，插件应把 AI 产出当作**候选草稿**：题目、答案、解析进入收件箱，由用户确认或修改后才进入学习队列；所有内容保留来源；关键事实/计算以来源或本地验证为准。

### 4. 对学习插件的 6 条 AI 设计规则

1. **先作答，后提示。** 默认先让用户提交答案或解释；AI 只逐级给提示，完整答案需要显式请求，并记为“已看答案”。
2. **AI 只起草，人做终审。** 题目、答案、反馈草稿不自动入队；必须带来源和可判定答案，由用户确认。
3. **调度与掌握度不由 AI 决定。** 间隔、队列、掌握度由确定性规则和“无 AI 表现”决定；AI 不参与“是否学会”的裁决。
4. **每次 AI 交互都要求学习者产出。** 解释、反例、预测、下一步操作；避免“给我总结/讲给我听”成为默认。
5. **反馈必须具体、任务级、可执行。** “你漏掉了 X，因为 Y，下一步试试 Z”而不是“很好”或一个冷淡的分数。
6. **区分工作与学习。** 工作问答可以要求直接答案；学习模式默认不直接给答案。两者用不同入口，避免一个习惯侵蚀另一个。

---

## 四、把证据落到「dsh-learning」：建议的默认设计

### 1. 产品判据

结合“自用 + 专业开发者 + 多领域”：

- 你在熟悉的领域是专家，在新领域是新手；**支架强度应按主题和表现自适应**，而不是按用户整体身份设定。
- 时间有限且自主性强；最怕把学习做成“收集、整理、打卡”的负担。**录入必须轻，提取必须真，反馈必须短。**
- 多领域要求条目格式通用，但**复习不要随机跨领域交错**；按主题/相似概念组织。
- AI 很强，但不可靠地“显得懂”；默认设计应偏向**让用户先思考**，而不是让 AI 先讲。

### 2. 推荐的学习循环

```text
主题（目标 + 3–7 个关键问题 + 来源/样例）
   ↓ 学：看样例 / 读来源 → 尝试回答 → 提示 → 反馈 → 用自己的话解释
条目进入「待学」→ 首次无提示提取成功 → 进入间隔复习
   ↓ 复习：先答 → 记录信心 → 看答案 + 解释 + 来源 → 评分
       答错 → 再解释 / AI 追问 → 稍后重试
   ↓ 稳定后：变式应用题 / 编程微练习 / 跨情境迁移
   ↓ 每 1–2 周：延迟盲测 + 简短复盘 → 调整下一步
```

### 3. 与上一版方案相比的修改

| 设计点 | 建议 |
|---|---|
| **先答后看** | 每个条目默认先显示问题与作答区；答案、解析与来源在提交后出现。没有“直接看答案”作为主按钮。 |
| **反馈是必须项** | 自评前先给正确答案 + 简短解释 + 来源；答错时给一次重试或追问。不能只有“会/不会”。 |
| **新条目先“待学”** | 刚收进来的条目先不进入复习；完成一次学习与首次提取后，再排入到期队列。 |
| **新领域先样例** | 新主题先给关键问题地图与 1–2 个带解释的样例，再过渡到完成题和独立提取；老手可一键“跳过教学”。 |
| **解释与教** | 核心条目支持“用自己的话解释/讲给小白/为什么”；AI 给 rubric 与一个追问，不要求每张卡都写长文。 |
| **交错有条件** | 默认只在同一主题或相近概念间混排；提供“只复习本主题”。新主题首次学习先分块，基础建立后再交错。 |
| **AI 追问护栏** | 先答 → 信心 → 提示（最多 2–3 级）→ 再答 → AI 反馈/追问；完整答案需显式请求并记录。 |
| **评估指标** | 优先记录 7/30 天无提示回忆、应用题/代码题通过率、信心校准；不以打卡、完成量、当场流畅度为主。 |
| **不做的功能** | 学习风格测试、自动抓取全部会话、AI 自动生成整副卡并直接入队、排行榜/断签惩罚、知识图谱大工程。 |

### 4. 分阶段实施

**v0 — 先验证“学得牢”**

- 会话选区「收进学习」→ AI 草拟 1–3 个候选问题 + 答案 + 来源 → 用户确认 → 归属主题；支持手动记“疑问”。
- 复习队列：先答后看、答案 + 解释 + 来源、三档评分、间隔排期；新条目首次提取成功后入队。
- 本地存储、导出/导入；主题筛选。
- 这一版可以先不调用 AI 做复习追问；让“提取 + 反馈 + 间隔”先跑通。

**v1 — 解决“学新领域”**

- 主题目标与关键问题地图（AI 草稿、用户删改）；1–2 个带解释样例。
- 解释/反讲模式与 rubric；AI 渐进提示；信心校准。
- 每 1–2 周延迟盲测与一页复盘。

**v2 — 发挥 DSH 的工作区优势**

- 稳定性达标后，生成应用变式；编程类进入临时工作区做补全/改 bug/预测输出 + 测试反馈。
- 相似概念交错、难度自适应、错误类型统计。
- 可选的 AI 周报（仍以用户确认和延迟表现为主）。

---

## 五、如何验证它对你真的有效

对自用工具，不需要先做大规模教育实验，但可以避免被“当场好用”骗到：

### 建议内置的四个指标

1. **延迟无提示回忆率**：到期超过 7 天（以及 30 天）的条目，在没有任何提示和 AI 的情况下首次答对的比例。
2. **迁移/应用通过率**：新情境应用题、编程任务、反例判断题的通过率；这是比“像不像原题”更接近目标的指标。
3. **信心校准**：作答后、看答案前的信心评分与实际表现之差。高信心 + 答错尤其值得标记，通常是错误直觉或错觉。
4. **提示依赖度**：平均需要多少级提示才答对；持续上升可能表示“当时会了、独立不会”。

### 一个轻量的自测节奏

- 每 1–2 周做一次 5 题盲测：跨主题分层抽取，不显示答案、不给提示、不调用 AI；做完后只给反馈。
- 不要用“今天做完了几张”“连续打卡多少天”“看完 AI 讲解觉得懂了”作为掌握证据。
- 想比较设计（如“先答后看”vs“先看再测”），可对**同一主题内相似难度的条目**轮换，但样本很小，结果只当方向参考；优先看自己 7 天后的表现，而不是一次测试的即时分数。
- N-of-1 的结论不应过度外推；把插件当作你的学习工具，而不是临床试验。

---

## 六、证据局限

- 大部分研究来自中小学、大学生和课堂/实验室；**成人专业开发者、自导学习、多领域切换**的直接研究少得多。把这些结论用到 `dsh-learning` 上是合理外推，不是已被直接验证的产品效果。
- 效应量来自不同的对照、材料、延迟与结果指标；`g`、`d` 不可直接当作“方法排行榜”。平均效应也可能掩盖巨大异质性。
- AI 教育研究在 2023 年后快速增加，很多研究周期短、结果指标为即时测验；部分工作仍是预印本或技术报告。本文优先引用同行评议的田野实验，但仍需持续追踪。
- 本报告是**定向证据综述**，不是系统检索/筛选/编码的 PRISMA 综述，也没有对缺失研究做正式偏倚评估；用于产品决策和形成假设，不用于学术发表。
- 最重要的下一步不是再加更多功能，而是让 v0 的延迟结果积累起来：**你自己的无提示、跨天、应用表现，比任何平均效应更重要。**

---

## 七、参考文献

（1–41 按作者姓氏排序；42–53 为补充条目。）

1. Adesope, O. O., Trevisan, D. A., & Sundararajan, N. (2017). Rethinking the use of tests: A meta-analysis of practice testing. *Review of Educational Research, 87*(3), 659–701. https://doi.org/10.3102/0034654316689306
2. Barbieri, C. A., Miller-Cotto, D., Clerjuste, S. N., & Chawla, K. (2023). A meta-analysis of the worked examples effect on mathematics performance. *Educational Psychology Review, 35*, 11. https://doi.org/10.1007/s10648-023-09745-1
3. Bastani, H., Bastani, O., Sungu, A., Ge, H., Kabakcı, Ö., & Mariman, R. (2025). Generative AI without guardrails can harm learning: Evidence from high school mathematics. *Proceedings of the National Academy of Sciences, 122*(26), e2422633122. https://doi.org/10.1073/pnas.2422633122
4. Bisra, K., Liu, Q., Nesbit, J. C., Salimi, F., & Winne, P. H. (2018). Inducing self-explanation: A meta-analysis. *Educational Psychology Review, 30*(3), 703–725. https://doi.org/10.1007/s10648-018-9434-x
5. Brunmair, M., & Richter, T. (2019). Similarity matters: A meta-analysis of interleaved learning and its moderators. *Psychological Bulletin, 145*(11), 1029–1052. https://doi.org/10.1037/bul0000209
6. Carpenter, S. K., Pan, S. C., & Butler, A. C. (2022). The science of effective learning with spacing and retrieval practice. *Nature Reviews Psychology, 1*(9), 496–511. https://doi.org/10.1038/s44159-022-00089-1
7. Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. *Psychological Bulletin, 132*(3), 354–380. https://doi.org/10.1037/0033-2909.132.3.354
8. Cepeda, N. J., Vul, E., Rohrer, D., Wixted, J. T., & Pashler, H. (2008). Spacing effects in learning: A temporal ridgeline of optimal retention. *Psychological Science, 19*(11), 1095–1102. https://doi.org/10.1111/j.1467-9280.2008.02209.x
9. Deng, R., Jiang, M., Yu, X., Lu, Y., & Liu, S. (2025). Does ChatGPT enhance student learning? A systematic review and meta-analysis of experimental studies. *Computers & Education, 227*, 105224. https://doi.org/10.1016/j.compedu.2024.105224
10. Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students’ learning with effective learning techniques: Promising directions from cognitive and educational psychology. *Psychological Science in the Public Interest, 14*(1), 4–58. https://doi.org/10.1177/1529100612453266
11. Fan, Y., Tang, L., Le, H., Shen, K., Tan, S., Zhao, Y., Shen, Y., Li, X., & Gašević, D. (2025). Beware of metacognitive laziness: Effects of generative artificial intelligence on learning motivation, processes, and performance. *British Journal of Educational Technology, 56*(2), 489–530. https://doi.org/10.1111/bjet.13544
12. Gollwitzer, P. M., & Sheeran, P. (2006). Implementation intentions and goal achievement: A meta-analysis of effects and processes. *Advances in Experimental Social Psychology, 38*, 69–119. https://doi.org/10.1016/S0065-2601(06)38002-1
13. Han, X., Peng, H., & Liu, M. (2025). The impact of GenAI on learning outcomes: A systematic review and meta-analysis of experimental studies. *Educational Research Review, 48*, 100714. https://doi.org/10.1016/j.edurev.2025.100714
14. Hattie, J., & Timperley, H. (2007). The power of feedback. *Review of Educational Research, 77*(1), 81–112. https://doi.org/10.3102/003465430298487
15. Kaliisa, R., Misiejuk, K., López-Pernas, S., & Saqr, M. (2026). How does artificial intelligence compare to human feedback? A meta-analysis of performance, feedback perception, and learning dispositions. *Educational Psychology, 46*(1), 80–111. https://doi.org/10.1080/01443410.2025.2553639
16. Kalyuga, S., Ayres, P., Chandler, P., & Sweller, J. (2003). The expertise reversal effect. *Educational Psychologist, 38*(1), 23–31. https://doi.org/10.1207/S15326985EP3801_4
17. Kandemir, E. N., Esposito, E., Gurgand, L., & Ramus, F. (2026). A meta-analysis of the impact of feedback timing on learning outcomes in computer-assisted learning. *Educational Psychology Review, 38*(1), Article 13. https://doi.org/10.1007/s10648-026-10117-8
18. Karpicke, J. D., & Blunt, J. R. (2011). Retrieval practice produces more learning than elaborative studying with concept mapping. *Science, 331*(6018), 772–775. https://doi.org/10.1126/science.1199327
19. Karpicke, J. D., Butler, A. C., & Roediger, H. L., III. (2009). Metacognitive strategies in student learning: Do students practise retrieval when they study on their own? *Memory, 17*(4), 471–479. https://doi.org/10.1080/09658210802647009
20. Karpicke, J. D., & Roediger, H. L., III. (2008). The critical importance of retrieval for learning. *Science, 319*(5865), 966–968. https://doi.org/10.1126/science.1152408
21. Kestin, G., Miller, K., Klales, A., Milbourne, T., & Ponti, G. (2025). AI tutoring outperforms in-class active learning: An RCT introducing a novel research-based design in an authentic educational setting. *Scientific Reports, 15*, 17458. https://doi.org/10.1038/s41598-025-97652-6
22. Kirschner, P. A., Sweller, J., & Clark, R. E. (2006). Why minimal guidance during instruction does not work: An analysis of the failure of constructivist, discovery, problem-based, experiential, and inquiry-based teaching. *Educational Psychologist, 41*(2), 75–86. https://doi.org/10.1207/s15326985ep4102_1
23. Kobayashi, K. (2019). Learning by preparing-to-teach and teaching: A meta-analysis. *Japanese Psychological Research, 61*(3), 192–203. https://doi.org/10.1111/jpr.12221
24. Kobayashi, K. (2024). Interactive learning effects of preparing to teach and teaching: A meta-analytic approach. *Educational Psychology Review, 36*(1), 26. https://doi.org/10.1007/s10648-024-09871-4
25. Lachner, A., Jacob, L., & Hoogerheide, V. (2021). Learning by writing explanations: Is explaining to a fictitious student more effective than self-explaining? *Learning and Instruction, 74*, 101438. https://doi.org/10.1016/j.learninstruc.2020.101438
26. Latimier, A., Peyre, H., & Ramus, F. (2021). A meta-analytic review of the benefit of spacing out retrieval practice episodes on retention. *Educational Psychology Review, 33*(3), 959–987. https://doi.org/10.1007/s10648-020-09572-8
27. Macnamara, B. N., Hambrick, D. Z., & Oswald, F. L. (2014). Deliberate practice and performance in music, games, sports, education, and professions: A meta-analysis. *Psychological Science, 25*(8), 1608–1618. https://doi.org/10.1177/0956797614535810
28. Muldner, K., Jennings, J., & Chiarelli, V. (2023). A review of worked examples in programming activities. *ACM Transactions on Computing Education, 23*(1), 1–35. https://doi.org/10.1145/3560266
29. Pan, S. C., & Rickard, T. C. (2018). Transfer of test-enhanced learning: Meta-analytic review and synthesis. *Psychological Bulletin, 144*(7), 710–756. https://doi.org/10.1037/bul0000151
30. Pashler, H., McDaniel, M., Rohrer, D., & Bjork, R. (2008). Learning styles: Concepts and evidence. *Psychological Science in the Public Interest, 9*(3), 105–119. https://doi.org/10.1111/j.1539-6053.2009.01038.x
31. Rawson, K. A., & Dunlosky, J. (2011). Optimizing schedules of retrieval practice for durable and efficient learning: How much is enough? *Journal of Experimental Psychology: General, 140*(3), 283–302. https://doi.org/10.1037/a0023956
32. Rawson, K. A., & Dunlosky, J. (2022). Successive relearning: An underexplored but potent technique for obtaining and maintaining knowledge. *Current Directions in Psychological Science, 31*(4), 362–368. https://doi.org/10.1177/09637214221100484
33. Rowland, C. A. (2014). The effect of testing versus restudy on retention: A meta-analytic review of the testing effect. *Psychological Bulletin, 140*(6), 1432–1463. https://doi.org/10.1037/a0037559
34. Ruitenburg, S. K., Goos, M., Lambert, G., Kirschner, P. A., Jarodzka, H., & Camp, G. (2026). A meta-analysis of the effectiveness and boundary conditions of retrieval practice, distributed practice, and interleaved practice in authentic school classrooms. *Educational Psychology Review, 38*, Article 137. https://doi.org/10.1007/s10648-026-10225-5
35. Sailer, M., & Homner, L. (2020). The gamification of learning: A meta-analysis. *Educational Psychology Review, 32*(1), 77–112. https://doi.org/10.1007/s10648-019-09498-w
36. Shute, V. J. (2008). Focus on formative feedback. *Review of Educational Research, 78*(1), 153–189. https://doi.org/10.3102/0034654307313795
37. Soderstrom, N. C., & Bjork, R. A. (2015). Learning versus performance: An integrative review. *Perspectives on Psychological Science, 10*(2), 176–199. https://doi.org/10.1177/1745691615569000
38. Sweller, J., & Cooper, G. A. (1985). The use of worked examples as a substitute for problem solving in learning algebra. *Cognition and Instruction, 2*(1), 59–89. https://doi.org/10.1207/s1532690xci0201_3
39. Tetzlaff, L., Simonsmeier, B., Peters, T., & Brod, G. (2025). A cornerstone of adaptivity – A meta-analysis of the expertise reversal effect. *Learning and Instruction, 98*, 102142. https://doi.org/10.1016/j.learninstruc.2025.102142
40. Wisniewski, B., Zierer, K., & Hattie, J. (2020). The power of feedback revisited: A meta-analysis of educational feedback research. *Frontiers in Psychology, 10*, 3087. https://doi.org/10.3389/fpsyg.2019.03087
41. Yang, C., Luo, L., Vadillo, M. A., Yu, R., & Shanks, D. R. (2021). Testing (quizzing) boosts classroom learning: A systematic and meta-analytic review. *Psychological Bulletin, 147*(4), 399–435. https://doi.org/10.1037/bul0000309
42. Alani, N. H. S., Amaranathan, J., Dandoush, A., Rye, S., King, P. T., & Chin, M. H. (2026). Can large language models generate exam questions comparable to humans? A systematic review and meta-analysis study in medical education. *Medical Teacher*. https://doi.org/10.1080/0142159X.2026.2691072
43. Aulagnon, R., Cristia, J., Cueto, S., & Malamud, O. (2025). Streaks to success: The effects of highlighting streaks on student effort and learning. *Economics of Education Review, 109*, 102721. https://doi.org/10.1016/j.econedurev.2025.102721
44. Kluger, A. N., & DeNisi, A. (1996). The effects of feedback interventions on performance: A historical review, a meta-analysis, and a preliminary feedback intervention theory. *Psychological Bulletin, 119*(2), 254–284. https://doi.org/10.1037/0033-2909.119.2.254
45. Koriat, A., & Bjork, R. A. (2005). Illusions of competence in monitoring one's knowledge during study. *Journal of Experimental Psychology: Learning, Memory, and Cognition, 31*(2), 187–194. https://doi.org/10.1037/0278-7393.31.2.187
46. Leinonen, J., Hellas, A., & Edwards, J. (2023). Seeing program output improves novice learning gains. In *Proceedings of the 2023 Conference on Innovation and Technology in Computer Science Education V. 1* (pp. 180–186). ACM. https://doi.org/10.1145/3587102.3588796
47. Locke, E. A., & Latham, G. P. (2002). Building a practically useful theory of goal setting and task motivation: A 35-year odyssey. *American Psychologist, 57*(9), 705–717. https://doi.org/10.1037/0003-066X.57.9.705
48. Miller, T. M., & Geraci, L. (2014). Improving metacognitive accuracy: How failing to retrieve practice items reduces overconfidence. *Consciousness and Cognition, 29*, 131–140. https://doi.org/10.1016/j.concog.2014.08.008
49. Open Spaced Repetition. (2026). *SRS Benchmark* [Computer software documentation]. GitHub. https://github.com/open-spaced-repetition/srs-benchmark
50. Ryan, R. M., & Deci, E. L. (2000). Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being. *American Psychologist, 55*(1), 68–78. https://doi.org/10.1037/0003-066X.55.1.68
51. Ye, J., Su, J., & Cao, Y. (2022). A stochastic shortest path algorithm for optimizing spaced repetition scheduling. In *Proceedings of the 28th ACM SIGKDD Conference on Knowledge Discovery and Data Mining* (pp. 4381–4390). ACM. https://doi.org/10.1145/3534678.3539081
52. Lally, P., van Jaarsveld, C. H. M., Potts, H. W. W., & Wardle, J. (2010). How are habits formed: Modelling habit formation in the real world. *European Journal of Social Psychology, 40*(6), 998–1009. https://doi.org/10.1002/ejsp.674
53. Ericsson, K. A., Krampe, R. T., & Tesch-Römer, C. (1993). The role of deliberate practice in the acquisition of expert performance. *Psychological Review, 100*(3), 363–406. https://doi.org/10.1037/0033-295X.100.3.363

---

## 附：本次调研的边界与核验

- 主要结论由四组独立检索交叉汇总：检索/间隔/交错/反馈；新手—专家/样例/编程/迁移/教学；AI 导师与风险；元认知/动机/学习风格。
- 优先使用 DOI 可解析的同行评议来源；关键数字已对照摘要、出版社页面或元分析全文摘要核验。对于仅能取得摘要的研究，不引用其未公开的细节。
- 文中“强/中/有限/争议”为面向产品决策的证据判断，不是正式 GRADE 评级。
- 报告不构成对任何具体产品的效果承诺；`dsh-learning` 的实际效果需要在真实自用中按延迟、无提示、迁移指标验证。
