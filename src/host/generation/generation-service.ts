import { LearningDomainError } from '../../shared/errors';
import type { GenerateData, GenerateRequest, GenerationResult } from '../../shared/protocol';
import { answerDraftSchema, generateRequestSchema } from '../../shared/schema';
import type { AnswerDraft, DiagramValidationContext } from '../../shared/types';
import { toValidationIssues } from '../../shared/validation';
import { combineAbortSignals } from './abort';
import { AnswerAgent, type AnswerAgentRunner } from './answer-agent';
import { DshAgentRuntime } from './answer-runtime';
import type { AnswerSandboxManager } from './sandbox';
import { resolveGenerationContext } from './context';
import { generateDirectResult } from './direct-generation';
import {
  GenerationCancelledError,
  agentFailed,
  agentUnavailable,
  isGenerationCancelled,
  throwIfCancelled,
} from './errors';
import { resolveAnswerAgentTimeoutMs } from './model-selection';
import {
  validateAnswerDraftOutput,
  validateDiagramOutput,
  validateRetellOutput,
  validateReviewOutput,
  validateSummaryOutput,
} from './output';
import type {
  AnswerGenerationTask,
  DefaultModelSource,
  DshAnswerContext,
  GenerationLogger,
  GenerationSnapshotSource,
  LlmPort,
} from './types';

/**
 * Host 生成服务。
 *
 * 按任务从当前已提交快照构造最小上下文，调用回答 Agent 或当前默认模型，产出并校验
 * 严格 JSON 草稿。服务不写学习状态。生成前后 revision 改变时返回冲突，不返回过期草稿。
 */

/** 生成服务构造选项。 */
export interface GenerationServiceOptions {
  /** 学习服务只读快照入口。生成服务以 `'UTC'` 读取 data 与 revision。 */
  store: GenerationSnapshotSource;
  /** 直接生成使用的 LLM 调用准备入口。 */
  llm: LlmPort;
  /** 默认模型来源。回答 Agent 与直接生成都在每次生成开始时读取一次。 */
  agentDefaultModel: DefaultModelSource;
  /** 回答 Agent 运行器。省略时若提供 `dsh` 则由工厂构造默认回答 Agent。 */
  answerAgent?: AnswerAgentRunner;
  /** 回答 Agent 总时限。仅工厂自建 AnswerAgent 时使用，默认 120000。 */
  answerAgentTimeoutMs?: number;
  /** DSH Host 上下文。用于构造默认回答 Agent。 */
  dsh?: DshAnswerContext;
  /** 默认回答 Agent 的实验目录管理器。 */
  sandbox?: AnswerSandboxManager;
  /** 默认回答 Agent 的 DSH Home 覆盖。 */
  dshHome?: string;
  logger?: GenerationLogger;
  /** 默认回答 Agent 的 runId 来源。 */
  createRunId?: () => string;
}

/** Host 生成服务公开接口。 */
export interface GenerationServiceContract {
  generate(request: GenerateRequest, signal?: AbortSignal): Promise<GenerateData>;
  dispose(): Promise<void>;
}

interface ActiveGeneration {
  readonly controller: AbortController;
  readonly done: Promise<void>;
}

export class GenerationService implements GenerationServiceContract {
  private readonly store: GenerationSnapshotSource;
  private readonly llm: LlmPort;
  private readonly agentDefaultModel: DefaultModelSource;
  private readonly answerAgent: AnswerAgentRunner | undefined;
  private readonly ownedAnswerAgent: AnswerAgent | undefined;
  private readonly activeGenerations = new Set<ActiveGeneration>();
  private disposing: Promise<void> | undefined;
  private disposed = false;

  constructor(options: GenerationServiceOptions) {
    this.store = options.store;
    this.llm = options.llm;
    this.agentDefaultModel = options.agentDefaultModel;
    // Host Config 已校验。此处再校验一次，避免直接调用工厂时传入非法时限。
    resolveAnswerAgentTimeoutMs(options.answerAgentTimeoutMs);
    this.answerAgent = options.answerAgent;
    if (options.answerAgent === undefined && options.dsh !== undefined) {
      const runtime = new DshAgentRuntime(options.dsh, {
        ...options.sandbox === undefined ? {} : { sandbox: options.sandbox },
        ...options.dshHome === undefined ? {} : { dshHome: options.dshHome },
        ...options.logger === undefined ? {} : { logger: options.logger },
        ...options.createRunId === undefined ? {} : { createRunId: options.createRunId },
      });
      const agent = new AnswerAgent({
        runtime,
        timeoutMs: options.answerAgentTimeoutMs,
        ...options.logger === undefined ? {} : { logger: options.logger },
      });
      this.answerAgent = agent;
      this.ownedAnswerAgent = agent;
    } else {
      this.ownedAnswerAgent = undefined;
    }
  }

  /**
   * 生成一份草稿。
   *
   * 先校验请求、revision 与任务前提，再组装最小上下文并调用模型或回答 Agent。成功返回
   * `{ baseRevision, result }`。生成后 revision 已改变时抛 `REVISION_CONFLICT`，不返回
   * 过期草稿。用户取消抛 `GenerationCancelledError`。其余失败抛 `LearningDomainError`。
   *
   * 服务跟踪每次进行中的生成。`dispose()` 会中止全部进行中的生成并等待它们结束。
   */
  async generate(request: GenerateRequest, signal?: AbortSignal): Promise<GenerateData> {
    if (this.disposed) {
      throw new GenerationCancelledError();
    }
    let resolveDone: () => void = () => {};
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    const controller = new AbortController();
    const active: ActiveGeneration = { controller, done };
    this.activeGenerations.add(active);
    const combined = combineAbortSignals([signal, controller.signal]);
    try {
      return await this.generateInternal(request, combined.signal);
    } finally {
      combined.dispose();
      this.activeGenerations.delete(active);
      resolveDone();
    }
  }

  private async generateInternal(request: GenerateRequest, signal?: AbortSignal): Promise<GenerateData> {
    throwIfCancelled(signal);

    const parsedRequest = generateRequestSchema.safeParse(request);
    if (!parsedRequest.success) {
      throw new LearningDomainError('BAD_REQUEST', '生成请求参数无效。', {
        issues: toValidationIssues(parsedRequest.error),
      });
    }
    const validRequest = parsedRequest.data as GenerateRequest;

    const snapshot = await this.store.snapshot('UTC');
    throwIfCancelled(signal);
    if (snapshot.revision !== validRequest.expectedRevision) {
      throw new LearningDomainError('REVISION_CONFLICT', undefined, {
        currentRevision: snapshot.revision,
      });
    }

    const context = resolveGenerationContext(snapshot.data, validRequest);
    throwIfCancelled(signal);

    let result: GenerationResult;
    switch (validRequest.task) {
      case 'answer-initial':
      case 'answer-followup':
      case 'answer-reexplain':
        result = await this.generateAnswer(validRequest.task, context.promptContext, signal);
        break;
      case 'diagram': {
        if (context.diagram === undefined) {
          throw new LearningDomainError('INTERNAL');
        }
        const diagramContext: DiagramValidationContext = {
          question: context.diagram.question,
          answerMarkdown: context.diagram.answerMarkdown,
          ...context.diagram.focusQuote === undefined
            ? {}
            : { focusQuote: context.diagram.focusQuote },
        };
        result = await generateDirectResult(
          {
            llm: this.llm,
            agentDefaultModel: this.agentDefaultModel,
            task: 'diagram',
            context: context.promptContext,
            validate: (text) => validateDiagramOutput(text, diagramContext),
          },
          signal,
        );
        break;
      }
      case 'retell-evaluate':
        result = await generateDirectResult(
          {
            llm: this.llm,
            agentDefaultModel: this.agentDefaultModel,
            task: 'retell-evaluate',
            context: context.promptContext,
            validate: validateRetellOutput,
          },
          signal,
        );
        break;
      case 'summary-draft':
        result = await generateDirectResult(
          {
            llm: this.llm,
            agentDefaultModel: this.agentDefaultModel,
            task: 'summary-draft',
            context: context.promptContext,
            validate: validateSummaryOutput,
          },
          signal,
        );
        break;
      case 'review-draft':
        result = await generateDirectResult(
          {
            llm: this.llm,
            agentDefaultModel: this.agentDefaultModel,
            task: 'review-draft',
            context: context.promptContext,
            validate: validateReviewOutput,
          },
          signal,
        );
        break;
    }

    throwIfCancelled(signal);
    const latest = await this.store.snapshot('UTC');
    throwIfCancelled(signal);
    if (latest.revision !== snapshot.revision) {
      throw new LearningDomainError('REVISION_CONFLICT', undefined, {
        currentRevision: latest.revision,
      });
    }
    return { baseRevision: snapshot.revision, result };
  }

  /**
   * 中止全部进行中的生成并等待其结束与清理，然后销毁工厂自建的回答 Agent。
   *
   * 外部注入的 `answerAgent` 由调用方负责销毁。本方法仍会通过中止信号让进行中的回答
   * 运行取消并等待对应 `generate()` 结束。方法幂等。
   */
  dispose(): Promise<void> {
    if (this.disposing !== undefined) {
      return this.disposing;
    }
    this.disposed = true;
    this.disposing = (async () => {
      const active = [...this.activeGenerations];
      for (const generation of active) {
        generation.controller.abort('generate-service-dispose');
      }
      await Promise.allSettled(active.map((generation) => generation.done));
      if (this.ownedAnswerAgent !== undefined) {
        await this.ownedAnswerAgent.dispose();
      }
    })();
    return this.disposing;
  }

  private async generateAnswer(
    task: AnswerGenerationTask,
    context: string,
    signal?: AbortSignal,
  ): Promise<AnswerDraft> {
    if (this.answerAgent === undefined) {
      throw agentUnavailable();
    }
    let draft: AnswerDraft;
    try {
      draft = await this.answerAgent.run(
        { task, context, validate: validateAnswerDraftOutput },
        signal,
      );
    } catch (error) {
      if (isGenerationCancelled(error) || signal?.aborted === true) {
        throw new GenerationCancelledError();
      }
      if (error instanceof LearningDomainError) {
        throw error;
      }
      throw agentFailed();
    }
    throwIfCancelled(signal);
    const checked = answerDraftSchema.safeParse(draft);
    if (!checked.success) {
      throw new LearningDomainError('MODEL_OUTPUT_INVALID', undefined, {
        issues: toValidationIssues(checked.error),
      });
    }
    throwIfCancelled(signal);
    return checked.data;
  }
}

/** 创建 Host 生成服务。 */
export function createGenerationService(options: GenerationServiceOptions): GenerationService {
  return new GenerationService(options);
}
