import { dateKeyInTimeZone, type Anchor, type InquiryTree, type LearningNode } from '../../shared/pure';
import { LearningApiError } from '../api';
import type {
  LearningClientState,
  LearningProblem,
  LearningProblemCode,
} from '../contracts';

/**
 * Controller 的无状态 helper。
 *
 * 这里只放与页面状态、订阅和写队列无关的纯逻辑，供 controller.ts 与各子模块共用。
 */

/** 生成 UUID 形式的请求标识，无 Web Crypto 时退化为 Math.random。 */
export function defaultRequestId(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto;
  if (cryptoApi !== undefined && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (cryptoApi !== undefined && typeof cryptoApi.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** 以请求时区计算本地日历日，时区无效时回退 UTC。 */
export function localDayKey(now: Date, timeZone: string): string {
  try {
    return dateKeyInTimeZone(now, timeZone);
  } catch {
    return dateKeyInTimeZone(now, 'UTC');
  }
}

/** 用临时 Blob URL 触发浏览器保存，不向 document.body 追加节点。 */
export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  if (typeof URL.createObjectURL !== 'function') {
    return;
  }
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    anchor.click();
  } finally {
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // 释放失败不影响下载结果。
      }
    }, 1000);
  }
}

/** 复制锚点，仅保留已定义的上下文字段。 */
export function cloneAnchor(anchor: Anchor): Anchor {
  return {
    answerVersionId: anchor.answerVersionId,
    origin: anchor.origin,
    quote: anchor.quote,
    ...(anchor.contextBefore === undefined ? {} : { contextBefore: anchor.contextBefore }),
    ...(anchor.contextAfter === undefined ? {} : { contextAfter: anchor.contextAfter }),
  };
}

/** 锚点全字段比较，包含可选上下文。 */
export function sameAnchor(left: Anchor, right: Anchor): boolean {
  return (
    left.answerVersionId === right.answerVersionId &&
    left.origin === right.origin &&
    left.quote === right.quote &&
    left.contextBefore === right.contextBefore &&
    left.contextAfter === right.contextAfter
  );
}

/** 按 id 读取当前快照中的节点。 */
export function findNodeInState(
  state: LearningClientState,
  nodeId: string | null | undefined,
): LearningNode | null {
  if (nodeId === null || nodeId === undefined) {
    return null;
  }
  return state.snapshot?.data.nodes.find((node) => node.id === nodeId) ?? null;
}

/** 按 id 读取当前快照中的学习脉络。 */
export function findTreeInState(
  state: LearningClientState,
  treeId: string | null | undefined,
): InquiryTree | null {
  if (treeId === null || treeId === undefined) {
    return null;
  }
  return state.snapshot?.data.trees.find((tree) => tree.id === treeId) ?? null;
}

/** 把 API/未知错误归一化成 Client 可读错误，并判断写操作结果是否未知。 */
export function toProblem(
  error: unknown,
  operation: 'read' | 'generate' | 'write' | 'import' | 'export',
): LearningProblem {
  if (error instanceof LearningApiError) {
    let code: LearningProblemCode;
    if (error.code !== null) {
      code = error.code;
    } else if (error.kind === 'network') {
      code = 'NETWORK';
    } else if (error.kind === 'protocol') {
      code = 'INVALID_RESPONSE';
    } else {
      code = 'INTERNAL';
    }
    const unknownOutcome =
      error.unknownOutcome ||
      ((operation === 'write' || operation === 'import') &&
        (error.kind === 'network' || error.kind === 'protocol'));
    const retryable = error.retryable || unknownOutcome;
    const details = error.details;
    const problem: LearningProblem = {
      message: error.message,
      code,
      retryable,
    };
    if (unknownOutcome) {
      problem.unknownOutcome = true;
    }
    if (typeof details?.currentRevision === 'number') {
      problem.currentRevision = details.currentRevision;
    }
    return problem;
  }
  return { message: '操作失败，请重试。', code: 'INTERNAL', retryable: true };
}
