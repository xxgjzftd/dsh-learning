import { LearningDomainError } from '../../shared/errors';
import type { AnswerDraft, ValidationIssue } from '../../shared/types';
import { raceWithAbort } from './abort';
import type {
  AgentRuntime,
  AgentRuntimeHandle,
  AnswerTurnOutcome,
} from './answer-runtime';
import {
  agentFailed,
  agentUnavailable,
  GenerationCancelledError,
  modelOutputInvalid,
} from './errors';
import { resolveAnswerAgentTimeoutMs } from './model-selection';
import type { OutputValidation } from './output';
import { buildAnswerPrompt, buildAnswerRepairPrompt } from './prompts';
import type { AnswerGenerationTask, GenerationLogger } from './types';

/**
 * 回答 Agent 服务。
 *
 * 每次调用只服务一个回答任务：在独立运行时中运行初次轮次，解析并校验最终回答。
 * 无效时在同一内部会话追加一次修复消息。用户取消、超时、网页工具失败与运行失败按
 * 固定优先级映射，所有出口都等待运行时清理。该服务不写学习状态，也不持久化会话。
 */

/** 回答 Agent 的任务请求。 */
export interface AnswerAgentRequest {
  task: AnswerGenerationTask;
  /** 由生成服务组装的最小任务上下文。 */
  context: string;
  /** 解析单个 JSON 对象并执行回答草稿校验。 */
  validate: (output: string) => OutputValidation<AnswerDraft>;
}

/** 生成服务注入的回答 Agent 窄接口。测试可返回固定草稿。 */
export interface AnswerAgentRunner {
  run(request: AnswerAgentRequest, signal?: AbortSignal): Promise<AnswerDraft>;
}

/** AnswerAgent 构造选项。 */
interface AnswerAgentOptions {
  /** 回答运行时。生产使用 `DshAgentRuntime`，自动测试可注入确定性替身。 */
  runtime: AgentRuntime;
/** 可选回答总时限，0 表示不设总时限；正整数允许 10000 至 600000 的整数。 */
  timeoutMs?: number;
  logger?: GenerationLogger;
}

interface ActiveRun {
  abort: () => void;
  done: Promise<void>;
}

/** 回答 Agent 的有效修复次数。 */
const MAX_REPAIR_ATTEMPTS = 1;

/** 回答 Agent 生命周期状态。 */
export class AnswerAgent implements AnswerAgentRunner {
  private readonly runtime: AgentRuntime;
  private readonly timeoutMs: number;
  private readonly logger: GenerationLogger | undefined;
  private readonly activeRuns = new Set<ActiveRun>();
  private disposed = false;
  private disposing: Promise<void> | undefined;

  constructor(options: AnswerAgentOptions) {
    this.runtime = options.runtime;
    this.timeoutMs = resolveAnswerAgentTimeoutMs(options.timeoutMs);
    this.logger = options.logger;
  }

  /** 当前进行中的回答运行数量。 */
  get activeRunCount(): number {
    return this.activeRuns.size;
  }

  /**
   * 运行一次回答任务。
   *
   * 计时从读取模型选择之前开始，覆盖运行时启动、初次轮次与最多一次修复轮次。超时返回
   * `AGENT_FAILED`（`details.httpStatus` 为 504）。用户取消抛 `GenerationCancelledError`。
   * 预检失败返回 `AGENT_UNAVAILABLE`。运行失败与网页工具失败返回 `AGENT_FAILED`。
   * 修复后仍无效返回 `MODEL_OUTPUT_INVALID`。清理在返回前等待。
   */
  async run(request: AnswerAgentRequest, signal?: AbortSignal): Promise<AnswerDraft> {
    if (this.disposed) {
      throw agentUnavailable('回答 Agent 已停止。');
    }

    let resolveDone: () => void = () => {};
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    let finished = false;
    let userCancelled = false;
    let timedOut = false;
    let handle: AgentRuntimeHandle | undefined;
    let startPromise: Promise<AgentRuntimeHandle> | undefined;
    const controller = new AbortController();

    const cancelHandle = (cause: 'user' | 'timeout'): void => {
      if (handle === undefined) {
        return;
      }
      try {
        handle.cancel(cause);
      } catch {
        // 取消失败由销毁收敛。
      }
    };

    const markUserCancelled = (): void => {
      if (finished || userCancelled) {
        return;
      }
      userCancelled = true;
      controller.abort('user');
      cancelHandle('user');
    };

    const activeRun: ActiveRun = { abort: markUserCancelled, done };
    this.activeRuns.add(activeRun);

    const timer = this.timeoutMs > 0
      ? setTimeout(() => {
          if (finished || userCancelled || timedOut) {
            return;
          }
          timedOut = true;
          controller.abort('timeout');
          cancelHandle('timeout');
        }, this.timeoutMs)
      : undefined;

    const onExternalAbort = (): void => {
      markUserCancelled();
    };
    if (signal?.aborted === true) {
      markUserCancelled();
    } else {
      signal?.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      if (userCancelled) {
        throw new GenerationCancelledError();
      }

      startPromise = Promise.resolve().then(() => this.runtime.start(controller.signal));
      try {
        handle = await raceWithAbort(startPromise, controller.signal);
      } catch (error) {
        if (userCancelled) {
          throw new GenerationCancelledError();
        }
        if (timedOut) {
          throw agentFailed(true);
        }
        if (error instanceof LearningDomainError) {
          throw error;
        }
        throw agentFailed();
      }
      if (userCancelled) {
        throw new GenerationCancelledError();
      }
      if (timedOut) {
        throw agentFailed(true);
      }

      let issues: ValidationIssue[] = [];
      let previousOutput: string | undefined;

      for (let attempt = 0; attempt <= MAX_REPAIR_ATTEMPTS; attempt += 1) {
        if (userCancelled) {
          throw new GenerationCancelledError();
        }
        if (timedOut) {
          throw agentFailed(true);
        }

        const prompt = attempt === 0
          ? buildAnswerPrompt(request.task, request.context)
          : buildAnswerRepairPrompt(issues, previousOutput);

        let outcome: AnswerTurnOutcome;
        try {
          outcome = await raceWithAbort(handle.submit(prompt), controller.signal);
        } catch (error) {
          if (userCancelled) {
            throw new GenerationCancelledError();
          }
          if (timedOut) {
            throw agentFailed(true);
          }
          if (error instanceof LearningDomainError) {
            throw error;
          }
          throw agentFailed();
        }
        if (userCancelled) {
          throw new GenerationCancelledError();
        }
        if (timedOut) {
          throw agentFailed(true);
        }

        if (outcome.kind === 'completed') {
          let validation: OutputValidation<AnswerDraft>;
          if (outcome.finalText === null) {
            validation = {
              ok: false,
              issues: [{ path: '$', message: '上一轮没有返回可用的最终回答文本。' }],
            };
          } else {
            try {
              validation = request.validate(outcome.finalText);
            } catch {
              throw agentFailed();
            }
          }

          if (validation.ok) {
            if (userCancelled) {
              throw new GenerationCancelledError();
            }
            if (timedOut) {
              throw agentFailed(true);
            }
            return validation.value;
          }

          issues = validation.issues;
          previousOutput = outcome.finalText ?? undefined;
          if (attempt === MAX_REPAIR_ATTEMPTS) {
            throw modelOutputInvalid({ issues });
          }
          continue;
        }

        if (outcome.kind === 'unavailable') {
          throw agentUnavailable();
        }
        if (outcome.kind === 'web-tool-failure') {
          throw new LearningDomainError(
            'AGENT_FAILED',
            '网页工具调用失败，请重试或检查网页工具配置。',
          );
        }
        if (outcome.kind === 'failed') {
          throw agentFailed();
        }
        // 运行时报告取消：用户取消与超时已在上方优先判定，其余按运行失败处理。
        if (userCancelled) {
          throw new GenerationCancelledError();
        }
        if (timedOut) {
          throw agentFailed(true);
        }
        throw agentFailed();
      }

      throw modelOutputInvalid({ issues });
    } finally {
      finished = true;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      signal?.removeEventListener('abort', onExternalAbort);

      if (handle !== undefined) {
        try {
          await handle.dispose();
        } catch {
          this.warnCleanup();
        }
      } else if (startPromise !== undefined) {
        // 启动被取消或超时时等待运行时回滚并清理。迟到的句柄同样销毁。
        try {
          const lateHandle = await startPromise;
          try {
            await lateHandle.dispose();
          } catch {
            this.warnCleanup();
          }
        } catch {
          // 启动已失败或中止，运行时自身负责清理。
        }
      }

      this.activeRuns.delete(activeRun);
      resolveDone();
    }
  }

  /**
   * 中止全部活动的回答运行并等待其销毁与实验目录清理。
   *
   * 插件卸载时调用。已开始运行以用户取消结束，不返回草稿。方法幂等。
   */
  dispose(): Promise<void> {
    if (this.disposing !== undefined) {
      return this.disposing;
    }
    this.disposed = true;
    const runs = [...this.activeRuns];
    for (const run of runs) {
      run.abort();
    }
    this.disposing = Promise.allSettled(runs.map((run) => run.done)).then(() => undefined);
    return this.disposing;
  }

  private warnCleanup(): void {
    try {
      this.logger?.warn('回答 Agent 清理失败。');
    } catch {
      // 诊断日志失败不改变回答结果。
    }
  }
}
