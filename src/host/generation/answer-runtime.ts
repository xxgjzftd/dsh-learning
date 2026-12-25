import { randomUUID } from 'node:crypto';
import { installModelSelection } from '@deepseek-ai/dsh-agent';
import type {
  Agent,
  AgentHandle,
  AgentOptions,
  PreStepDecision,
} from '@deepseek-ai/dsh-agent';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import type { AssistantMessage } from '@deepseek-ai/dsh-llm';
import { buildSessionHeader, checkSessionLog, SessionId } from '@deepseek-ai/dsh-session';
import type { SessionEvent, TurnEndReason } from '@deepseek-ai/dsh-session';
import { ArraySessionData } from '@deepseek-ai/dsh-session-data';
import { LearningDomainError } from '../../shared/errors';
import { raceWithAbort, RunAbortedError, throwIfRunAborted } from './abort';
import {
  ANSWER_TOOL_NAMES,
  LEARNING_ANSWER_PRESET,
  TERMINAL_TOOL_NAME,
  WEB_TOOL_NAMES,
} from './constants';
import { agentFailed, agentUnavailable } from './errors';
import { readDefaultModelSelection } from './model-selection';
import {
  createAnswerSandboxManager,
  markActiveAnswerSandbox,
  unmarkActiveAnswerSandbox,
} from './sandbox';
import type { AnswerSandboxManager } from './sandbox';
import type {
  AnswerToolDefinition,
  DshAnswerContext,
  GenerationLogger,
  ScopedAnswerToolRegistry,
} from './types';

/**
 * DSH 回答运行时。
 *
 * 一次回答拥有独立的内存会话、一次性 Agent 与独立实验目录。运行时负责挂载固定学习
 * 回答预设、设置 workspace-write 与 never 审批、校验工具白名单、监测会话事件并在网页
 * 工具失败时立即取消。它不写学习数据，也不持久化内部会话。
 */

/** 取消本次回答运行的原因。 */
export type AnswerRuntimeCancelCause = 'user' | 'timeout';

/** 单次提交的 turn 结果。 */
export type AnswerTurnOutcome =
  | { readonly kind: 'completed'; readonly finalText: string | null }
  | { readonly kind: 'unavailable'; readonly reason: string }
  | { readonly kind: 'web-tool-failure'; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string }
  | { readonly kind: 'cancelled' };

/** 回答运行时句柄。每次调用只服务一个回答任务。 */
export interface AgentRuntimeHandle {
  readonly runId?: string;
  readonly sandboxDir?: string;
  readonly sessionId?: string;
  /** 提交本次任务的用户消息并等待新 turn 的终态。 */
  submit(prompt: string): Promise<AnswerTurnOutcome>;
  /** 取消正在进行的运行。 */
  cancel(cause: AnswerRuntimeCancelCause): void;
  /** 取消并销毁 Agent，等待清理与实验目录删除。必须幂等。 */
  dispose(): Promise<void>;
}

/** 回答运行时窄接口。自动测试可注入确定性事件序列的替身。 */
export interface AgentRuntime {
  /**
   * 读取默认模型选择并创建本次回答的运行时资源。
   *
   * 信号中止后必须尽快完成已创建资源的清理并使本方法 settle。成功返回句柄后，
   * 后续清理由调用方经 `dispose` 负责。
   */
  start(signal: AbortSignal): Promise<AgentRuntimeHandle>;
}

/** 发现终端工具暴露后台运行参数。 */
function exposesBackgroundParameter(parameters: unknown): boolean {
  const seen = new Set<unknown>();
  const visit = (schema: unknown): boolean => {
    if (typeof schema !== 'object' || schema === null || seen.has(schema)) {
      return false;
    }
    seen.add(schema);
    if (Array.isArray(schema)) {
      return schema.some(visit);
    }
    const record = schema as Record<string, unknown>;
    const properties = record.properties;
    if (typeof properties === 'object' && properties !== null && !Array.isArray(properties)) {
      const propertyRecord = properties as Record<string, unknown>;
      if (Object.hasOwn(propertyRecord, 'run_in_background') || Object.hasOwn(propertyRecord, 'background')) {
        return true;
      }
      for (const value of Object.values(propertyRecord)) {
        if (visit(value)) {
          return true;
        }
      }
    }
    for (const key of ['items', 'anyOf', 'oneOf', 'allOf', '$defs', 'definitions']) {
      if (visit(record[key])) {
        return true;
      }
    }
    return false;
  };
  return visit(parameters);
}

/**
 * 校验回答工具白名单。
 *
 * 工具名必须恰好等于 `ANSWER_TOOL_NAMES`，且当前平台终端工具的参数不得暴露后台运行。
 * 任何缺失、多余或读取失败均返回 `AGENT_UNAVAILABLE`。
 */
export function verifyAnswerToolSet(tools: readonly AnswerToolDefinition[]): void {
  const expected = new Set(ANSWER_TOOL_NAMES);
  const actual = new Set(tools.map((tool) => tool.name));
  if (
    tools.length !== ANSWER_TOOL_NAMES.length
    || actual.size !== expected.size
    || [...expected].some((name) => !actual.has(name))
  ) {
    throw agentUnavailable();
  }
  const terminal = tools.find((tool) => tool.name === TERMINAL_TOOL_NAME);
  if (terminal === undefined || exposesBackgroundParameter(terminal.parameters)) {
    throw agentUnavailable();
  }
}

function readAgentTools(ctx: DshAnswerContext, agent: Agent): readonly AnswerToolDefinition[] {
  try {
    return ctx.tools.getAll(agent);
  } catch {
    throw agentUnavailable();
  }
}

function verifyAgentTools(ctx: DshAnswerContext, agent: Agent): void {
  try {
    verifyAnswerToolSet(readAgentTools(ctx, agent));
  } catch (error) {
    if (error instanceof LearningDomainError) {
      throw error;
    }
    throw agentUnavailable();
  }
}

function extractFinalText(message: AssistantMessage | undefined): string | null {
  if (message === undefined) {
    return null;
  }
  let text = '';
  let hasText = false;
  for (const block of message.content) {
    if (block.type === 'tool-call') {
      return null;
    }
    if (block.type === 'text') {
      text += block.text;
      if (block.text.trim().length > 0) {
        hasText = true;
      }
    }
    // reasoning 与其他非文本块不进入最终回答文本。
  }
  return hasText ? text : null;
}

/** 默认 DSH 运行时的构造选项。 */
export interface DshAgentRuntimeOptions {
  /** 实验目录管理器。省略时使用 `$DSH_HOME/cache/dsh-learning/answer-sandboxes`。 */
  sandbox?: AnswerSandboxManager;
  /** DSH Home 覆盖。省略时读取 `$DSH_HOME`，空白则使用 `~/.dsh`。 */
  dshHome?: string;
  logger?: GenerationLogger;
  /** 本次回答的 runId 来源。默认使用随机 UUID。 */
  createRunId?: () => string;
}

interface ActiveTurn {
  targetTurn: number | undefined;
  readonly calls: Map<string, string>;
  lastAssistant: AssistantMessage | undefined;
  settled: boolean;
  readonly resolve: (outcome: AnswerTurnOutcome) => void;
  readonly promise: Promise<AnswerTurnOutcome>;
}

function createDeferredTurn(): ActiveTurn {
  let resolveTurn: (outcome: AnswerTurnOutcome) => void = () => {};
  const promise = new Promise<AnswerTurnOutcome>((resolve) => {
    resolveTurn = resolve;
  });
  return {
    targetTurn: undefined,
    calls: new Map(),
    lastAssistant: undefined,
    settled: false,
    resolve: resolveTurn,
    promise,
  };
}

class DshAgentRuntimeHandle implements AgentRuntimeHandle {
  readonly runId: string;
  readonly sandboxDir: string;
  readonly sessionId: string;
  private readonly ctx: DshAnswerContext;
  private readonly agent: Agent;
  private readonly agentHandle: AgentHandle;
  private readonly sandbox: AnswerSandboxManager;
  private readonly logger: GenerationLogger | undefined;
  private readonly listeners: (() => void)[] = [];
  private activeTurn: ActiveTurn | undefined;
  private unavailableTriggered = false;
  private webFailureTriggered = false;
  private disposed = false;
  private disposing: Promise<void> | undefined;

  constructor(input: {
    ctx: DshAnswerContext;
    runId: string;
    sandboxDir: string;
    sandbox: AnswerSandboxManager;
    agentHandle: AgentHandle;
    logger: GenerationLogger | undefined;
  }) {
    this.ctx = input.ctx;
    this.runId = input.runId;
    this.sandboxDir = input.sandboxDir;
    this.sandbox = input.sandbox;
    this.agentHandle = input.agentHandle;
    this.agent = input.agentHandle.agent;
    this.sessionId = input.agentHandle.agent.session.id;
    this.logger = input.logger;
  }

  /** 注册 Agent 作用域监听：会话事件、每步工具守卫与运行错误。 */
  attach(): void {
    const agent = this.agent;
    this.listeners.push(
      agent.ctx.on('session/event', (session, event) => {
        if (session === agent.session) {
          this.onSessionEvent(event);
        }
      }),
      agent.ctx.on('agent/pre-step', async (payload, next): Promise<PreStepDecision> => {
        if (payload.agent !== agent) {
          return next();
        }
        try {
          verifyAgentTools(this.ctx, agent);
        } catch {
          this.unavailableTriggered = true;
          try {
            agent.cancel({ kind: 'hook', reason: 'answer-tool-policy-violation' });
          } catch {
            // 取消失败仍以拒绝该步结束运行。
          }
          this.settle(this.activeTurn, {
            kind: 'unavailable',
            reason: '回答工具白名单不再符合学习回答预设。',
          });
          return { kind: 'reject' };
        }
        return next();
      }, { prepend: true }),
      agent.ctx.on('agent/error', (payload) => {
        if (payload.agent !== agent) {
          return;
        }
        this.settle(this.activeTurn, { kind: 'failed', reason: '回答运行出错。' });
      }),
    );
  }

  submit(prompt: string): Promise<AnswerTurnOutcome> {
    if (this.disposed) {
      return Promise.resolve({ kind: 'failed', reason: '回答运行时已销毁。' });
    }
    if (this.unavailableTriggered) {
      return Promise.resolve({ kind: 'unavailable', reason: '回答工具白名单不再符合学习回答预设。' });
    }
    if (this.activeTurn !== undefined) {
      return Promise.resolve({ kind: 'failed', reason: '回答运行时已有进行中的提交。' });
    }

    const active = createDeferredTurn();
    this.activeTurn = active;
    const message = createUserMessage({
      content: [{ type: 'text', text: prompt }],
      source: { kind: 'user' },
    });
    try {
      this.agent.followup(message);
    } catch {
      this.activeTurn = undefined;
      return Promise.resolve({ kind: 'failed', reason: '无法提交回答消息。' });
    }

    // 不把 whenIdle() 单独当作完成依据。仅当它先于目标 turn 的 turn/end 到达时，
    // 判定缺少终态并结束等待。正常完成仍由 turn/end 经会话事件决定。
    void this.agent.whenIdle().then(
      () => {
        this.settle(active, { kind: 'failed', reason: '回答未产生终止状态。' });
      },
      () => {
        this.settle(active, { kind: 'failed', reason: '回答未产生终止状态。' });
      },
    );
    return active.promise;
  }

  cancel(cause: AnswerRuntimeCancelCause): void {
    if (this.disposed) {
      return;
    }
    try {
      this.agent.cancel(cause === 'user'
        ? { kind: 'user' }
        : { kind: 'hook', reason: 'answer-agent-timeout' });
    } catch {
      // 取消失败由后续销毁收敛。
    }
  }

  dispose(): Promise<void> {
    if (this.disposing !== undefined) {
      return this.disposing;
    }
    this.disposing = (async () => {
      this.disposed = true;
      for (const off of this.listeners.splice(0)) {
        try {
          off();
        } catch {
          // 监听器释放失败不阻止清理。
        }
      }
      try {
        this.agent.cancel({ kind: 'disposed' });
      } catch {
        // 销毁仍继续。
      }
      try {
        await this.agentHandle.dispose();
      } catch {
        this.warnCleanup();
      }
      const pending = this.activeTurn;
      this.settle(pending, { kind: 'cancelled' });
      try {
        await this.sandbox.remove(this.sandboxDir);
      } catch {
        this.warnCleanup();
      } finally {
        unmarkActiveAnswerSandbox(this.sandboxDir);
      }
    })();
    return this.disposing;
  }

  private warnCleanup(): void {
    try {
      this.logger?.warn('学习回答实验目录清理失败。');
    } catch {
      // 诊断日志失败不改变回答结果。
    }
  }

  private settle(active: ActiveTurn | undefined, outcome: AnswerTurnOutcome): void {
    if (active === undefined || active.settled) {
      return;
    }
    active.settled = true;
    if (this.activeTurn === active) {
      this.activeTurn = undefined;
    }
    active.resolve(outcome);
  }

  private onSessionEvent(event: SessionEvent): void {
    const active = this.activeTurn;
    if (active === undefined || active.settled) {
      return;
    }
    switch (event.type) {
      case 'turn/start':
        if (active.targetTurn === undefined) {
          active.targetTurn = event.data.turn;
        }
        return;
      case 'tool/call':
        if (active.targetTurn === event.data.turn) {
          active.calls.set(event.data.callId, event.data.name);
        }
        return;
      case 'tool/result': {
        if (active.targetTurn !== event.data.turn) {
          return;
        }
        const failed = event.data.message.isError === true || event.data.error !== undefined;
        if (!failed) {
          return;
        }
        const name = active.calls.get(event.data.message.toolCallId);
        if (name !== undefined && WEB_TOOL_NAMES.has(name)) {
          this.webFailureTriggered = true;
          try {
            this.agent.cancel({ kind: 'user' });
          } catch {
            // 记录失败后即使取消失败也不再接受草稿。
          }
          this.settle(active, { kind: 'web-tool-failure', reason: '网页工具调用失败。' });
          return;
        }
        if (name === undefined) {
          try {
            this.agent.cancel({ kind: 'hook', reason: 'unmapped-tool-error' });
          } catch {
            // 保守失败由结果映射处理。
          }
          this.settle(active, { kind: 'failed', reason: '无法关联到工具调用的错误结果。' });
          return;
        }
        // 文件与终端工具错误保留为模型可见结果，由模型在本次循环中修正或重试。
        return;
      }
      case 'assistant/message':
        if (active.targetTurn === event.data.turn) {
          active.lastAssistant = event.data.message;
        }
        return;
      case 'turn/end':
        if (active.targetTurn !== event.data.turn) {
          return;
        }
        this.finishTurn(active, event.data.reason);
        return;
      default:
        return;
    }
  }

  private finishTurn(active: ActiveTurn, reason: TurnEndReason): void {
    if (this.unavailableTriggered) {
      this.settle(active, { kind: 'unavailable', reason: '回答工具白名单不再符合学习回答预设。' });
      return;
    }
    if (this.webFailureTriggered) {
      this.settle(active, { kind: 'web-tool-failure', reason: '网页工具调用失败。' });
      return;
    }
    if (reason.kind === 'completed') {
      this.settle(active, { kind: 'completed', finalText: extractFinalText(active.lastAssistant) });
      return;
    }
    if (reason.kind === 'aborted') {
      this.settle(active, { kind: 'cancelled' });
      return;
    }
    this.settle(active, { kind: 'failed', reason: `回答未完成：${reason.kind}。` });
  }

}

/** 真实 DSH 回答运行时。 */
export class DshAgentRuntime implements AgentRuntime {
  private readonly ctx: DshAnswerContext;
  private readonly sandbox: AnswerSandboxManager;
  private readonly logger: GenerationLogger | undefined;
  private readonly createRunId: () => string;

  constructor(ctx: DshAnswerContext, options: DshAgentRuntimeOptions = {}) {
    this.ctx = ctx;
    this.sandbox = options.sandbox ?? createAnswerSandboxManager({ dshHome: options.dshHome });
    this.logger = options.logger ?? ctx.logger;
    this.createRunId = options.createRunId ?? (() => randomUUID());
  }

  async start(signal: AbortSignal): Promise<AgentRuntimeHandle> {
    const ctx = this.ctx;
    let sandboxDir: string | undefined;
    let agentHandle: AgentHandle | undefined;

    try {
      throwIfRunAborted(signal);
      const selection = readDefaultModelSelection(ctx.agentDefaultModel);
      throwIfRunAborted(signal);

      let fsMode: string | undefined;
      let shellMode: string | undefined;
      try {
        fsMode = ctx.fs?.sandboxMode;
        shellMode = ctx.shell?.sandboxMode;
      } catch {
        throw agentUnavailable();
      }
      if (fsMode === undefined || shellMode === undefined) {
        throw agentUnavailable();
      }

      await this.checkWebReady(selection.provider, signal);
      throwIfRunAborted(signal);

      let preset: Awaited<ReturnType<DshAnswerContext['agentPresets']['resolve']>>;
      try {
        preset = await raceWithAbort(
          ctx.agentPresets.resolve(LEARNING_ANSWER_PRESET),
          signal,
        );
      } catch (error) {
        if (error instanceof RunAbortedError) {
          throw error;
        }
        throw agentUnavailable();
      }
      if (preset.broken !== undefined) {
        throw agentUnavailable();
      }
      throwIfRunAborted(signal);

      const runId = this.createRunId();
      try {
        sandboxDir = await raceWithAbort(
          this.sandbox.create(runId),
          signal,
          (directory) => { void this.removeLateSandbox(directory); },
        );
      } catch (error) {
        if (error instanceof RunAbortedError) {
          throw error;
        }
        throw agentUnavailable();
      }
      markActiveAnswerSandbox(sandboxDir);
      throwIfRunAborted(signal);

      let data: ArraySessionData;
      try {
        const sessionId = SessionId(runId);
        const header = buildSessionHeader(sessionId, {
          cwd: sandboxDir,
          origin: 'subagent',
          agentPreset: LEARNING_ANSWER_PRESET,
        });
        const log = checkSessionLog(sessionId, header, undefined, undefined, 'snapshot');
        data = new ArraySessionData(log, ctx.sessionData);
      } catch {
        throw agentFailed();
      }
      throwIfRunAborted(signal);

      const agentOptions: AgentOptions = {
        provider: selection.provider,
        model: selection.model,
        ...selection.reasoningEffort === undefined
          ? {}
          : { reasoningEffort: selection.reasoningEffort },
      };
      let setupStage: 'model-selection' | 'preset-mount' | undefined;
      let handle: AgentHandle;
      try {
        handle = await ctx.agents.createFromData(data, {
          mode: 'create',
          agentOptions,
          signal,
          setup: async (agentCtx) => {
            try {
              installModelSelection(agentCtx);
            } catch (error) {
              setupStage = 'model-selection';
              throw error;
            }
            try {
              await ctx.agentPresets.mount(agentCtx, LEARNING_ANSWER_PRESET);
            } catch (error) {
              setupStage = 'preset-mount';
              throw error;
            }
            setupStage = undefined;
          },
        });
      } catch (error) {
        if (signal.aborted) {
          throw new RunAbortedError();
        }
        if (setupStage === 'preset-mount') {
          throw agentUnavailable();
        }
        if (setupStage === 'model-selection') {
          throw agentFailed();
        }
        if (error instanceof LearningDomainError || error instanceof RunAbortedError) {
          throw error;
        }
        throw agentFailed();
      }
      agentHandle = handle;
      throwIfRunAborted(signal);

      try {
        ctx.permissionPresets.set(handle.agent.session, 'workspace-write');
        ctx.approval.setPolicy(handle.agent, 'never');
      } catch {
        throw agentUnavailable();
      }
      try {
        const policy = ctx.sandboxPolicy.resolve({ session: handle.agent.session });
        if (policy.mode !== 'workspace-write') {
          throw agentUnavailable();
        }
        if (ctx.approval.overrideOf(handle.agent.session) !== 'never') {
          throw agentUnavailable();
        }
      } catch (error) {
        if (error instanceof LearningDomainError) {
          throw error;
        }
        throw agentUnavailable();
      }
      throwIfRunAborted(signal);

      try {
        verifyAgentTools(ctx, handle.agent);
        const scopedTools = (handle.agent.ctx as unknown as { tools: ScopedAnswerToolRegistry }).tools;
        scopedTools.restrict({ allow: ANSWER_TOOL_NAMES });
        verifyAgentTools(ctx, handle.agent);
      } catch (error) {
        if (error instanceof LearningDomainError) {
          throw error;
        }
        throw agentUnavailable();
      }
      throwIfRunAborted(signal);

      const runtimeHandle = new DshAgentRuntimeHandle({
        ctx,
        runId,
        sandboxDir,
        sandbox: this.sandbox,
        agentHandle: handle,
        logger: this.logger,
      });
      runtimeHandle.attach();
      return runtimeHandle;
    } catch (error) {
      if (agentHandle !== undefined) {
        try {
          agentHandle.agent.cancel({ kind: 'disposed' });
        } catch {
          // 销毁继续。
        }
        try {
          await agentHandle.dispose();
        } catch {
          this.warnCleanup();
        }
      }
      if (sandboxDir !== undefined) {
        await this.removeSandbox(sandboxDir);
      }
      if (error instanceof RunAbortedError) {
        throw error;
      }
      if (error instanceof LearningDomainError) {
        throw error;
      }
      throw agentFailed();
    }
  }

  private async checkWebReady(provider: string, signal: AbortSignal): Promise<void> {
    let providers;
    try {
      providers = this.ctx.web.listProviders();
    } catch {
      throw agentUnavailable();
    }
    if (
      !Array.isArray(providers.search)
      || !Array.isArray(providers.fetch)
      || providers.search.length === 0
      || providers.fetch.length === 0
    ) {
      throw agentUnavailable();
    }
    try {
      const [searchReady, fetchReady] = await raceWithAbort(
        Promise.all([
          this.ctx.web.searchReady(provider),
          this.ctx.web.fetchReady(provider),
        ]),
        signal,
      );
      if (!searchReady || !fetchReady) {
        throw agentUnavailable();
      }
    } catch (error) {
      if (error instanceof RunAbortedError) {
        throw error;
      }
      if (error instanceof LearningDomainError) {
        throw error;
      }
      throw agentUnavailable();
    }
  }

  private async removeLateSandbox(directory: string): Promise<void> {
    try {
      await this.sandbox.remove(directory);
    } catch {
      this.warnCleanup();
    } finally {
      unmarkActiveAnswerSandbox(directory);
    }
  }

  private async removeSandbox(directory: string): Promise<void> {
    try {
      await this.sandbox.remove(directory);
    } catch {
      this.warnCleanup();
    } finally {
      unmarkActiveAnswerSandbox(directory);
    }
  }

  private warnCleanup(): void {
    try {
      this.logger?.warn('学习回答实验目录清理失败。');
    } catch {
      // 诊断日志失败不改变回答结果。
    }
  }
}
