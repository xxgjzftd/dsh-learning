import { lstat, mkdir, readdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ANSWER_SANDBOX_DIRECTORY_NAME,
  STALE_ANSWER_SANDBOX_AGE_MS,
} from './constants';
import type { GenerationLogger } from './types';

/**
 * 回答实验目录管理。
 *
 * 每次回答使用 `$DSH_HOME/cache/dsh-learning/answer-sandboxes/<runId>` 作为独立工作目录。
 * 目录只承担 DSH workspace-write 的工作区根，不是读取或网络隔离边界。创建、删除与启动
 * 清理均为可注入的窄接口，便于测试阻塞、失败与清理行为。
 */

/** 本进程仍在使用中的实验目录。启动清理跳过这些目录。 */
const activeSandboxDirectories = new Set<string>();

/**
 * 登记一个本进程活动回答正在使用的实验目录。
 *
 * 默认目录管理器自行登记。使用自注入目录管理器时，回答运行时也会调用本函数，使启动清理
 * 仍能避开本进程的活动回答。
 */
export function markActiveAnswerSandbox(directory: string): void {
  activeSandboxDirectories.add(resolve(directory));
}

/** 注销一个不再使用的实验目录，使后续启动清理可以删除它。 */
export function unmarkActiveAnswerSandbox(directory: string): void {
  activeSandboxDirectories.delete(resolve(directory));
}

function expandHomePath(path: string): string {
  if (path === '~') {
    return homedir();
  }
  if (path.startsWith('~/') || path.startsWith('~\\')) {
    return join(homedir(), path.slice(2));
  }
  return path;
}

/**
 * 解析 DSH Home。
 *
 * 优先级为显式 `dshHome`、非空白 `$DSH_HOME`、`~/.dsh`，与 DSH 的路径解析一致。
 */
export function resolveDshHome(dshHome?: string): string {
  const configured = dshHome ?? process.env.DSH_HOME;
  const selected = configured !== undefined && configured.trim().length > 0
    ? configured
    : join(homedir(), '.dsh');
  return resolve(expandHomePath(selected));
}

/**
 * 解析回答实验目录的根目录。
 *
 * 省略 `sandboxRoot` 时为 `$DSH_HOME/cache/dsh-learning/answer-sandboxes`。测试可显式
 * 提供 `sandboxRoot` 覆盖。
 */
export function resolveAnswerSandboxRoot(options: {
  dshHome?: string;
  sandboxRoot?: string;
} = {}): string {
  if (options.sandboxRoot !== undefined && options.sandboxRoot.trim().length > 0) {
    return resolve(expandHomePath(options.sandboxRoot));
  }
  return join(resolveDshHome(options.dshHome), 'cache', 'dsh-learning', ANSWER_SANDBOX_DIRECTORY_NAME);
}

/** 回答实验目录的创建与删除入口。 */
export interface AnswerSandboxManager {
  /** 实验目录根目录。 */
  readonly root: string;
  /** 创建并返回本次回答的独立实验目录。 */
  create(runId: string): Promise<string>;
  /** 递归删除一个实验目录。 */
  remove(directory: string): Promise<void>;
}

/** 默认实验目录管理器的构造选项。 */
export interface AnswerSandboxManagerOptions {
  dshHome?: string;
  sandboxRoot?: string;
}

/** 创建默认的本地实验目录管理器。 */
export function createAnswerSandboxManager(
  options: AnswerSandboxManagerOptions = {},
): AnswerSandboxManager {
  const root = resolveAnswerSandboxRoot(options);
  return {
    root,
    async create(runId: string): Promise<string> {
      if (runId.trim().length === 0 || runId.includes('/') || runId.includes('\\') || runId.includes('..')) {
        throw new Error('回答实验目录的 runId 无效。');
      }
      const directory = join(root, runId);
      markActiveAnswerSandbox(directory);
      try {
        await mkdir(directory, { recursive: true });
      } catch (error) {
        unmarkActiveAnswerSandbox(directory);
        throw error;
      }
      return directory;
    },
    async remove(directory: string): Promise<void> {
      unmarkActiveAnswerSandbox(directory);
      await rm(directory, { recursive: true, force: true });
    },
  };
}

/** 启动清理选项。 */
export interface CleanupStaleAnswerSandboxesOptions {
  dshHome?: string;
  sandboxRoot?: string;
  /** 当前时刻，可为毫秒数或返回毫秒数的函数。默认使用系统时钟。 */
  now?: number | (() => number);
  logger?: GenerationLogger;
  /** 额外的本进程活动目录集合。省略时使用本模块记录的活动回答目录。 */
  activeDirectories?: ReadonlySet<string>;
}

/** 启动清理结果，均为绝对目录路径。 */
export interface CleanupStaleAnswerSandboxesResult {
  removed: string[];
  kept: string[];
  failed: string[];
}

function warnCleanupFailure(logger: GenerationLogger | undefined): void {
  try {
    logger?.warn('学习回答遗留实验目录清理失败。');
  } catch {
    // 诊断日志失败不改变启动清理结果。
  }
}

/**
 * 删除最后修改早于 24 小时且不属于本进程活动回答的实验目录。
 *
 * 只处理根目录下的直接子目录，不跟随符号链接，不触碰 `$DSH_HOME` 的其他缓存或 DSH
 * 管理的私有临时目录。单个目录读取或删除失败只记诊断日志并继续。函数不抛错。
 * @returns 删除、保留与处理失败的绝对目录路径。
 */
export async function cleanupStaleAnswerSandboxes(
  options: CleanupStaleAnswerSandboxesOptions = {},
): Promise<CleanupStaleAnswerSandboxesResult> {
  const result: CleanupStaleAnswerSandboxesResult = { removed: [], kept: [], failed: [] };
  const root = resolveAnswerSandboxRoot(options);
  const now = typeof options.now === 'function' ? options.now() : (options.now ?? Date.now());
  const active = new Set<string>();
  for (const directory of options.activeDirectories ?? activeSandboxDirectories) {
    active.add(resolve(directory));
  }

  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return result;
    }
    warnCleanupFailure(options.logger);
    result.failed.push(root);
    return result;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const directory = join(root, entry.name);
    try {
      if (active.has(resolve(directory))) {
        result.kept.push(directory);
        continue;
      }
      const info = await lstat(directory);
      if (!info.isDirectory() || info.mtimeMs >= now - STALE_ANSWER_SANDBOX_AGE_MS) {
        result.kept.push(directory);
        continue;
      }
      await rm(directory, { recursive: true, force: true });
      result.removed.push(directory);
    } catch {
      warnCleanupFailure(options.logger);
      result.failed.push(directory);
    }
  }
  return result;
}
