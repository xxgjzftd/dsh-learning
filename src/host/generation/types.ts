import type {
  Agent,
  AgentRegistry,
  AgentSetup,
  ModelSelection,
} from '@deepseek-ai/dsh-agent';
import type { LlmRuntime } from '@deepseek-ai/dsh-llm';
import type { Session } from '@deepseek-ai/dsh-session';
import type { SessionDataService } from '@deepseek-ai/dsh-session-data';
import type { GenerationTask } from '../../shared/protocol';
import type { LearningSnapshot } from '../../shared/types';

/**
 * Host 生成服务使用的 DSH 服务端口与诊断接口。
 *
 * 这些结构类型只声明回答运行时实际调用的服务成员，使 Host 生成服务无需依赖完整 DSH
 * 插件类型即可被装配与测试。Host `ctx` 的结构满足这些端口。
 */

/** 诊断日志接口。只记录生命周期与清理失败，不记录学习正文或模型输出。 */
export interface GenerationLogger {
  warn(message: string): void;
}

/** 默认模型选择来源。 */
export interface DefaultModelSource {
  currentSelection(): ModelSelection;
}

/** 直接生成只使用 LLM 的调用准备入口。 */
export type LlmPort = Pick<LlmRuntime, 'prepareCall'>;

/** 模型可见的工具定义中，回答运行时检查所需的最小字段。 */
export interface AnswerToolDefinition {
  readonly name: string;
  readonly description?: string;
  readonly parameters?: unknown;
}

/** `ctx.tools` 的枚举入口。`scope` 为 Agent 作用域键，即 Agent 对象本身。 */
export interface AnswerToolRegistry {
  getAll(scope?: object): readonly AnswerToolDefinition[];
}

/** Agent 作用域下的工具注册表，额外提供白名单限制。 */
export interface ScopedAnswerToolRegistry extends AnswerToolRegistry {
  restrict(filter: { allow?: readonly string[]; deny?: readonly string[] }): () => void;
}

/** 预设注册表端口。`mount` 在 Agent 未发布的作用域中挂载预设组合。 */
export interface AgentPresetsPort {
  resolve(id?: string): Promise<{ readonly id: string; readonly broken?: string }>;
  mount(ctx: Parameters<AgentSetup>[0], id?: string): Promise<{ readonly id: string }>;
}

/** 网页能力端口。预检读取提供方列表与认证就绪状态。 */
export interface WebAccessPort {
  listProviders(): { readonly search: readonly unknown[]; readonly fetch: readonly unknown[] };
  searchReady(llmProvider?: string): Promise<boolean>;
  fetchReady(llmProvider?: string): Promise<boolean>;
}

/** 文件后端的能力事实。`sandboxMode` 缺失表示该后端不提供围栏能力。 */
export interface FileSystemCapabilityPort {
  readonly sandboxMode: string | undefined;
}

/** 终端后端的能力事实。`sandboxMode` 缺失表示该执行器不提供围栏能力。 */
export interface ShellCapabilityPort {
  readonly sandboxMode: string | undefined;
}

/** 沙箱策略解析端口。 */
export interface SandboxPolicyPort {
  resolve(request: { session?: Session }): { readonly mode: string };
}

/** 权限预设端口。 */
export interface PermissionPresetsPort {
  set(session: Session, name: string): void;
}

/** 审批策略端口。 */
export interface ApprovalPort {
  setPolicy(agent: Agent, policy: 'never'): void;
  overrideOf(session: Session): string | undefined;
}

/**
 * 回答运行时需要的 DSH Host 服务集合。
 *
 * 必需服务由插件硬 `inject` 保证。测试可构造满足本接口的替身上下文，或直接注入
 * `AgentRuntime` 替身绕过 DSH。
 */
export interface DshAnswerContext {
  agents: Pick<AgentRegistry, 'createFromData'>;
  agentPresets: AgentPresetsPort;
  sessionData: SessionDataService;
  tools: AnswerToolRegistry;
  web: WebAccessPort;
  fs: FileSystemCapabilityPort;
  shell: ShellCapabilityPort;
  sandboxPolicy: SandboxPolicyPort;
  permissionPresets: PermissionPresetsPort;
  approval: ApprovalPort;
  agentDefaultModel: DefaultModelSource;
  logger?: GenerationLogger;
}

/** 快照读取端口。`timeZone` 只影响调用方需要的 `today`，生成服务不读取它。 */
export interface GenerationSnapshotSource {
  snapshot(timeZone: string): Promise<LearningSnapshot> | LearningSnapshot;
}

/** 由回答 Agent 执行的回答生成任务。 */
export type AnswerGenerationTask = Extract<
  GenerationTask,
  'answer-initial' | 'answer-followup' | 'answer-reexplain'
>;

/** 直接经 `ctx.llm` 生成的草稿任务。 */
export type DirectGenerationTask = Exclude<GenerationTask, AnswerGenerationTask>;
