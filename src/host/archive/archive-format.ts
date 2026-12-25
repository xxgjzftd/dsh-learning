import { z } from 'zod';
import {
  LearningDomainError,
  toUtcInstant,
  utcInstantSchema,
} from '../../shared';
import type { LearningData } from '../../shared';

/**
 * 学习归档的格式标识、manifest 结构、条目名与计数口径。
 *
 * 归档为 ZIP，固定三个顶层条目：`manifest.json`、`learning.json` 与 `learning.md`。
 * `learning.json` 是唯一恢复源。manifest 记录导出时间与条目计数，供导入核对。
 */

/** 归档格式标识，manifest 与 learning.json 的 `format` 均取此值。 */
export const ARCHIVE_FORMAT = 'dsh-learning';
/** 当前支持的归档格式版本。 */
export const ARCHIVE_FORMAT_VERSION = 1;

/** manifest 条目名。 */
export const ARCHIVE_MANIFEST_ENTRY = 'manifest.json';
/** 学习数据条目名，唯一恢复源。 */
export const ARCHIVE_LEARNING_ENTRY = 'learning.json';
/** 可读 Markdown 条目名。 */
export const ARCHIVE_MARKDOWN_ENTRY = 'learning.md';

/** 归档必须且仅包含的顶层条目，顺序与生成顺序一致。 */
export const ARCHIVE_ENTRY_NAMES = [
  ARCHIVE_MANIFEST_ENTRY,
  ARCHIVE_LEARNING_ENTRY,
  ARCHIVE_MARKDOWN_ENTRY,
] as const;

/** 归档 manifest 的实体计数。 */
export interface ArchiveCounts {
  topics: number;
  trees: number;
  nodes: number;
  answers: number;
  diagrams: number;
  supplements: number;
  retells: number;
  reviewQuestions: number;
  reviewRecords: number;
  blindTests: number;
}

/** 归档 manifest。 */
export interface ArchiveManifest {
  format: typeof ARCHIVE_FORMAT;
  formatVersion: typeof ARCHIVE_FORMAT_VERSION;
  /** 导出时刻，UTC ISO 8601。 */
  exportedAt: string;
  /** ZIP 顶层条目数，固定为 3。 */
  entryCount: number;
  counts: ArchiveCounts;
}

/** `learning.json` 的内容。 */
export interface LearningArchiveFile {
  format: typeof ARCHIVE_FORMAT;
  formatVersion: typeof ARCHIVE_FORMAT_VERSION;
  data: LearningData;
}

/** manifest 实体计数 schema。 */
export const archiveCountsSchema = z.strictObject({
  topics: z.number().int().nonnegative(),
  trees: z.number().int().nonnegative(),
  nodes: z.number().int().nonnegative(),
  answers: z.number().int().nonnegative(),
  diagrams: z.number().int().nonnegative(),
  supplements: z.number().int().nonnegative(),
  retells: z.number().int().nonnegative(),
  reviewQuestions: z.number().int().nonnegative(),
  reviewRecords: z.number().int().nonnegative(),
  blindTests: z.number().int().nonnegative(),
});

/** manifest schema。 */
export const archiveManifestSchema = z.strictObject({
  format: z.literal(ARCHIVE_FORMAT),
  formatVersion: z.literal(ARCHIVE_FORMAT_VERSION),
  exportedAt: utcInstantSchema,
  entryCount: z.literal(ARCHIVE_ENTRY_NAMES.length),
  counts: archiveCountsSchema,
});

/** `learning.json` 外层结构 schema。`data` 由共享 `learningDataSchema` 另行校验。 */
export const learningArchiveEnvelopeSchema = z.strictObject({
  format: z.literal(ARCHIVE_FORMAT),
  formatVersion: z.literal(ARCHIVE_FORMAT_VERSION),
  data: z.unknown(),
});

/**
 * 统计学习数据中的实体数量，作为 manifest 的计数来源。
 *
 * `answers` 为全部节点的回答版本总数。`diagrams` 为全部回答版本内图示总数。
 * `retells` 为节点最近一次复述记录数（每节点至多一条）。不修改输入。
 */
export function countLearningData(data: LearningData): ArchiveCounts {
  let answers = 0;
  let diagrams = 0;
  let supplements = 0;
  let retells = 0;
  for (const node of data.nodes) {
    answers += node.answers.length;
    for (const answer of node.answers) {
      diagrams += answer.diagrams.length;
    }
    supplements += node.supplements.length;
    retells += node.retell === null ? 0 : 1;
  }
  return {
    topics: data.topics.length,
    trees: data.trees.length,
    nodes: data.nodes.length,
    answers,
    diagrams,
    supplements,
    retells,
    reviewQuestions: data.reviewQuestions.length,
    reviewRecords: data.reviewRecords.length,
    blindTests: data.blindTests.length,
  };
}

/** 判断两份计数是否逐字段相等。 */
export function archiveCountsEqual(left: ArchiveCounts, right: ArchiveCounts): boolean {
  return (
    left.topics === right.topics &&
    left.trees === right.trees &&
    left.nodes === right.nodes &&
    left.answers === right.answers &&
    left.diagrams === right.diagrams &&
    left.supplements === right.supplements &&
    left.retells === right.retells &&
    left.reviewQuestions === right.reviewQuestions &&
    left.reviewRecords === right.reviewRecords &&
    left.blindTests === right.blindTests
  );
}

/**
 * 将导出时刻规范化为 UTC ISO 8601。
 *
 * @throws {LearningDomainError} 时刻无效时为 `BAD_REQUEST`。
 */
export function normalizeExportedAt(exportedAt: Date | string): string {
  try {
    return toUtcInstant(exportedAt);
  } catch {
    throw new LearningDomainError('BAD_REQUEST', '导出时间必须为有效时刻。');
  }
}
