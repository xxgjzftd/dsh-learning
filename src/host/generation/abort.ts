/**
 * 运行期等待与取消的组合工具。
 *
 * 回答 Agent 以一次运行的总信号竞速运行时启动与轮次等待。信号中止时立即结束等待，
 * 由调用方按用户取消、超时或网页工具失败的优先级映射结果。底层 Promise 的迟到值可
 * 通过回调清理，避免遗留会话或实验目录。
 */

/** 运行总信号中止。由 AnswerAgent 按已记录的原因转换为取消或超时。 */
export class RunAbortedError extends Error {
  constructor() {
    super('生成已取消。');
    this.name = 'RunAbortedError';
  }
}

/** 信号中止时抛出运行中止错误。 */
export function throwIfRunAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new RunAbortedError();
  }
}

/** 组合后的中止信号及其监听器释放函数。 */
export interface CombinedAbortSignal {
  readonly signal: AbortSignal;
  dispose(): void;
}

/**
 * 合并多个中止信号。任一信号中止时组合信号随之中止，并沿用最先到达的原因。
 *
 * 空列表返回一个不会中止的信号。单个信号直接复用。调用方在结束时调用 `dispose` 解除
 * 注册的监听器。
 */
export function combineAbortSignals(
  signals: readonly (AbortSignal | undefined)[],
): CombinedAbortSignal {
  const active = signals.filter((signal): signal is AbortSignal => signal !== undefined);
  if (active.length === 0) {
    return { signal: new AbortController().signal, dispose: () => {} };
  }
  if (active.length === 1 && active[0] !== undefined) {
    return { signal: active[0], dispose: () => {} };
  }
  const controller = new AbortController();
  const cleanups: (() => void)[] = [];
  for (const signal of active) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    const onAbort = (): void => {
      controller.abort(signal.reason);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    cleanups.push(() => {
      signal.removeEventListener('abort', onAbort);
    });
  }
  return {
    signal: controller.signal,
    dispose: () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
    },
  };
}

/**
 * 等待 `promise`，但与 `signal` 竞速。
 *
 * 信号先中止时拒绝 `RunAbortedError`。`promise` 随后的 fulfillment 交给 `onLate` 清理，
 * 其 rejection 被吸收。信号未中止时，`promise` 的 fulfillment 与 rejection 原样传递。
 */
export function raceWithAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal,
  onLate?: (value: T) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;

    const settleLate = (value: T): void => {
      try {
        onLate?.(value);
      } catch {
        // 迟到清理失败不改变已经返回的等待结果。
      }
    };

    const onAbort = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      reject(new RunAbortedError());
    };

    if (signal.aborted) {
      onAbort();
      void promise.then(settleLate, () => {});
      return;
    }

    signal.addEventListener('abort', onAbort, { once: true });
    void promise.then(
      (value) => {
        if (settled) {
          settleLate(value);
          return;
        }
        settled = true;
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        if (settled) {
          return;
        }
        settled = true;
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}
