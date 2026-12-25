import {
  strFromU8,
  strToU8,
  unzipSync,
  zipSync,
} from 'fflate';
import {
  ARCHIVE_MAX_ENTRIES,
  ARCHIVE_MAX_ENTRY_BYTES,
  ARCHIVE_MAX_UNCOMPRESSED_BYTES,
  ARCHIVE_MAX_ZIP_BYTES,
  LearningDomainError,
  learningDataSchema,
  toValidationIssues,
} from '../../shared';
import type { LearningData, ValidationIssue } from '../../shared';
import {
  ARCHIVE_ENTRY_NAMES,
  ARCHIVE_FORMAT,
  ARCHIVE_FORMAT_VERSION,
  ARCHIVE_LEARNING_ENTRY,
  ARCHIVE_MANIFEST_ENTRY,
  ARCHIVE_MARKDOWN_ENTRY,
  archiveCountsEqual,
  archiveManifestSchema,
  countLearningData,
  learningArchiveEnvelopeSchema,
  normalizeExportedAt,
  type ArchiveCounts,
  type ArchiveManifest,
  type LearningArchiveFile,
} from './archive-format';
import { buildLearningMarkdown } from './markdown-export';

/**
 * 学习归档的生成与读取。
 *
 * ZIP 固定包含 `manifest.json`、`learning.json` 与 `learning.md`。`learning.json` 是唯一
 * 恢复源。`learning.md` 是按分类与学习脉络阅读的完整投影。导出与导入使用同一组归档预算：
 * ZIP 32 MiB、解压总量 64 MiB、条目 500、单条目 32 MiB。读取只做 ZIP 结构、预算、版本、
 * manifest、JSON 与学习数据 schema 校验，不校验跨实体不变量（由 `LearningStore` 导入前
 * 完成）。不写磁盘、不修改输入、不调用模型。
 */

const ENTRY_NAMES: readonly string[] = ARCHIVE_ENTRY_NAMES;

interface ArchiveEntryMeta {
  name: string;
  originalSize: number;
}

interface ArchiveContent {
  manifest: ArchiveManifest;
  data: LearningData;
}

function invalidArchive(message?: string, issues?: ValidationIssue[]): LearningDomainError {
  return new LearningDomainError(
    'IMPORT_INVALID',
    message,
    issues === undefined ? undefined : { issues },
  );
}

function exportTooLarge(message: string): LearningDomainError {
  return new LearningDomainError('EXPORT_TOO_LARGE', message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 校验归档条目名并拒绝重复、绝对路径、路径穿越与未知顶层条目。 */
function registerEntry(name: string, seen: Set<string>): void {
  if (name.length === 0 || name.includes('\0')) {
    throw invalidArchive('归档包含无效条目名。');
  }
  const normalized = name.replace(/\\/g, '/');
  const segments = normalized.split('/');
  const absolute =
    normalized.startsWith('/') ||
    /^[A-Za-z]:/.test(normalized) ||
    name.includes('\\');
  const traversing = segments.some((segment) => segment === '..' || segment === '.');
  if (absolute || traversing) {
    throw invalidArchive('归档条目路径无效，不允许绝对路径或路径穿越。');
  }
  if (seen.has(name)) {
    throw invalidArchive(`归档包含重复条目「${name}」。`);
  }
  seen.add(name);
  if (!ENTRY_NAMES.includes(name)) {
    throw invalidArchive(`归档包含未知顶层条目「${name}」。`);
  }
}

/**
 * 第一遍只读取 ZIP 中央目录元数据，不进行解压。
 *
 * @returns 条目元数据与条目名集合。
 */
function readEntryMetadata(bytes: Uint8Array): {
  entries: ArchiveEntryMeta[];
  names: Set<string>;
} {
  const entries: ArchiveEntryMeta[] = [];
  const names = new Set<string>();
  let uncompressedTotal = 0;
  try {
    unzipSync(bytes, {
      filter: (file) => {
        if (entries.length >= ARCHIVE_MAX_ENTRIES) {
          throw invalidArchive(`归档条目数超过 ${ARCHIVE_MAX_ENTRIES} 上限。`);
        }
        registerEntry(file.name, names);
        if (
          !Number.isSafeInteger(file.originalSize) ||
          file.originalSize < 0 ||
          !Number.isSafeInteger(file.size) ||
          file.size < 0
        ) {
          throw invalidArchive(`归档条目「${file.name}」的大小无效。`);
        }
        if (file.originalSize > ARCHIVE_MAX_ENTRY_BYTES) {
          throw invalidArchive(
            `归档条目「${file.name}」解压后超过 ${ARCHIVE_MAX_ENTRY_BYTES} 字节上限。`,
          );
        }
        uncompressedTotal += file.originalSize;
        if (uncompressedTotal > ARCHIVE_MAX_UNCOMPRESSED_BYTES) {
          throw invalidArchive(
            `归档解压后总大小超过 ${ARCHIVE_MAX_UNCOMPRESSED_BYTES} 字节上限。`,
          );
        }
        if (file.compression !== 0 && file.compression !== 8) {
          throw invalidArchive(`归档条目「${file.name}」使用了不支持的压缩方式。`);
        }
        entries.push({ name: file.name, originalSize: file.originalSize });
        return false;
      },
    });
  } catch (error) {
    if (error instanceof LearningDomainError) {
      throw error;
    }
    throw invalidArchive('导入内容不是有效的 ZIP 归档。');
  }

  for (const name of ENTRY_NAMES) {
    if (!names.has(name)) {
      throw invalidArchive(`归档缺少条目「${name}」。`);
    }
  }
  if (entries.length !== ENTRY_NAMES.length) {
    throw invalidArchive('归档顶层条目与格式不符。');
  }
  return { entries, names };
}

/** 第二遍实际解压，并在返回前按实际字节数再次核对单条目与总量预算。 */
function extractEntries(
  bytes: Uint8Array,
  meta: readonly ArchiveEntryMeta[],
): Map<string, Uint8Array> {
  let files: Record<string, Uint8Array>;
  let actualTotal = 0;
  const extracted = new Map<string, Uint8Array>();
  try {
    files = unzipSync(bytes, {
      filter: (file) => ENTRY_NAMES.includes(file.name),
    });
    for (const name of ENTRY_NAMES) {
      const content = files[name];
      if (!(content instanceof Uint8Array)) {
        throw invalidArchive(`归档缺少条目「${name}」。`);
      }
      const declared = meta.find((entry) => entry.name === name);
      if (declared === undefined || content.byteLength !== declared.originalSize) {
        throw invalidArchive(`归档条目「${name}」的实际大小与目录声明不一致。`);
      }
      if (content.byteLength > ARCHIVE_MAX_ENTRY_BYTES) {
        throw invalidArchive(`归档条目「${name}」解压后超过 ${ARCHIVE_MAX_ENTRY_BYTES} 字节上限。`);
      }
      actualTotal += content.byteLength;
      if (actualTotal > ARCHIVE_MAX_UNCOMPRESSED_BYTES) {
        throw invalidArchive(
          `归档解压后总大小超过 ${ARCHIVE_MAX_UNCOMPRESSED_BYTES} 字节上限。`,
        );
      }
      extracted.set(name, content);
    }
  } catch (error) {
    if (error instanceof LearningDomainError) {
      throw error;
    }
    throw invalidArchive('归档解压失败，文件已损坏或不受支持。');
  }
  return extracted;
}

function decodeJson(bytes: Uint8Array, entryName: string): unknown {
  let text: string;
  try {
    text = strFromU8(bytes);
  } catch {
    throw invalidArchive(`归档条目「${entryName}」不是有效的 UTF-8 文本。`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw invalidArchive(`归档条目「${entryName}」不是有效的 JSON。`);
  }
}

/** 校验 manifest 并读取 `learning.json` 的学习数据。版本不支持时给出可读原因。 */
function parseArchiveContent(entries: Map<string, Uint8Array>): ArchiveContent {
  const manifestBytes = entries.get(ARCHIVE_MANIFEST_ENTRY);
  const learningBytes = entries.get(ARCHIVE_LEARNING_ENTRY);
  if (manifestBytes === undefined || learningBytes === undefined) {
    throw invalidArchive('归档缺少 manifest.json 或 learning.json。');
  }

  const rawManifest = decodeJson(manifestBytes, ARCHIVE_MANIFEST_ENTRY);
  if (isRecord(rawManifest) && rawManifest.formatVersion !== ARCHIVE_FORMAT_VERSION) {
    throw invalidArchive(
      `不支持的归档格式版本：${String(rawManifest.formatVersion)}，仅支持版本 ${ARCHIVE_FORMAT_VERSION}。`,
    );
  }
  const manifestParsed = archiveManifestSchema.safeParse(rawManifest);
  if (!manifestParsed.success) {
    throw invalidArchive(
      '归档 manifest.json 内容无效。',
      toValidationIssues(manifestParsed.error, 'manifest'),
    );
  }
  const manifest = manifestParsed.data;

  const rawLearning = decodeJson(learningBytes, ARCHIVE_LEARNING_ENTRY);
  if (isRecord(rawLearning) && rawLearning.formatVersion !== ARCHIVE_FORMAT_VERSION) {
    throw invalidArchive(
      `不支持的归档格式版本：${String(rawLearning.formatVersion)}，仅支持版本 ${ARCHIVE_FORMAT_VERSION}。`,
    );
  }
  const envelopeParsed = learningArchiveEnvelopeSchema.safeParse(rawLearning);
  if (!envelopeParsed.success) {
    throw invalidArchive(
      '归档 learning.json 的外层结构无效。',
      toValidationIssues(envelopeParsed.error, 'learning'),
    );
  }

  const dataParsed = learningDataSchema.safeParse(envelopeParsed.data.data);
  if (!dataParsed.success) {
    throw invalidArchive(
      '归档中的学习数据未通过 schema 校验。',
      toValidationIssues(dataParsed.error, 'data'),
    );
  }
  const data = dataParsed.data;
  const actualCounts: ArchiveCounts = countLearningData(data);
  if (!archiveCountsEqual(manifest.counts, actualCounts)) {
    throw invalidArchive('归档 manifest 的条目计数与实际学习数据不一致。');
  }
  return { manifest, data };
}

/**
 * 生成学习归档 ZIP 字节。
 *
 * 条目固定为 `manifest.json`、`learning.json` 与 `learning.md`。`learning.json` 是唯一恢复源，
 * `learning.md` 按分类与学习脉络呈现全部问题、回答版本、理解状态、锚点、摘要、复述、图示、
 * 复习问题与记录、盲测。导出前按导入同一组归档预算检查，超限抛出 `EXPORT_TOO_LARGE`，
 * 不生成不可回导的文件。导出不修改状态、不写磁盘、不调用模型。
 *
 * @param data 已确认的学习数据，不被修改。
 * @param exportedAt 导出时刻，写入 manifest 与 Markdown 头部。
 * @returns ZIP 字节。
 * @throws {LearningDomainError} 时间无效为 `BAD_REQUEST`。超过 ZIP、单条目或解压总量预算为
 *   `EXPORT_TOO_LARGE`。
 */
export function buildArchive(data: LearningData, exportedAt: Date | string): Uint8Array {
  const instant = normalizeExportedAt(exportedAt);
  const counts = countLearningData(data);
  const manifest: ArchiveManifest = {
    format: ARCHIVE_FORMAT,
    formatVersion: ARCHIVE_FORMAT_VERSION,
    exportedAt: instant,
    entryCount: ARCHIVE_ENTRY_NAMES.length,
    counts,
  };
  const learningFile: LearningArchiveFile = {
    format: ARCHIVE_FORMAT,
    formatVersion: ARCHIVE_FORMAT_VERSION,
    data,
  };

  // `strToU8` may return a Uint8Array from fflate's module realm (notably under jsdom).
  // Copy each entry into the caller's realm so fflate treats every value as one file rather
  // than walking its numeric indices as nested ZIP entries.
  const entries: [name: string, bytes: Uint8Array][] = [
    [ARCHIVE_MANIFEST_ENTRY, Uint8Array.from(strToU8(JSON.stringify(manifest)))],
    [ARCHIVE_LEARNING_ENTRY, Uint8Array.from(strToU8(JSON.stringify(learningFile)))],
    [ARCHIVE_MARKDOWN_ENTRY, Uint8Array.from(strToU8(buildLearningMarkdown(data, instant)))],
  ];

  let uncompressedTotal = 0;
  for (const [name, bytes] of entries) {
    if (bytes.byteLength > ARCHIVE_MAX_ENTRY_BYTES) {
      throw exportTooLarge(
        `归档条目「${name}」超过 ${ARCHIVE_MAX_ENTRY_BYTES} 字节上限，无法生成归档。`,
      );
    }
    uncompressedTotal += bytes.byteLength;
    if (uncompressedTotal > ARCHIVE_MAX_UNCOMPRESSED_BYTES) {
      throw exportTooLarge(
        `归档解压后总大小超过 ${ARCHIVE_MAX_UNCOMPRESSED_BYTES} 字节上限，无法生成归档。`,
      );
    }
  }

  const zippable: Record<string, Uint8Array> = {};
  for (const [name, bytes] of entries) {
    zippable[name] = bytes;
  }
  let zip: Uint8Array;
  try {
    zip = Uint8Array.from(
      zipSync(zippable, {
        level: 6,
        mtime: new Date(instant),
      }),
    );
  } catch {
    throw new LearningDomainError('EXPORT_TOO_LARGE', '学习数据无法生成归档，请检查数据大小后重试。');
  }
  if (zip.byteLength > ARCHIVE_MAX_ZIP_BYTES) {
    throw exportTooLarge(
      `归档 ZIP 超过 ${ARCHIVE_MAX_ZIP_BYTES} 字节上限，无法生成归档。`,
    );
  }
  return zip;
}

/**
 * 读取并校验学习归档 ZIP，成功时只返回学习数据。
 *
 * 只接受格式版本 1 与固定三个顶层条目。拒绝重复条目、绝对路径、路径穿越、未知顶层条目、
 * 缺少条目、manifest 计数不一致、非法 JSON、schema 不合法与超过归档预算的文件。解压使用
 * 先读中央目录核对、再按声明大小有界解压的两遍流程，不写磁盘。失败不产生部分结果。
 * 跨实体不变量由 `LearningStore.importData` 在替换前校验。
 *
 * @param bytes ZIP 原始字节，不超过 32 MiB。
 * @returns 已通过 schema 与 manifest 计数核对的学习数据。
 * @throws {LearningDomainError} 任何读取失败均为 `IMPORT_INVALID`，`details.issues` 可带校验
 *   问题列表。
 */
export function readArchive(bytes: Uint8Array): LearningData {
  if (!(bytes instanceof Uint8Array)) {
    throw invalidArchive('导入内容必须为 ZIP 字节。');
  }
  if (bytes.byteLength === 0) {
    throw invalidArchive('导入内容为空，无法读取归档。');
  }
  if (bytes.byteLength > ARCHIVE_MAX_ZIP_BYTES) {
    throw invalidArchive(`归档 ZIP 超过 ${ARCHIVE_MAX_ZIP_BYTES} 字节上限。`);
  }

  const { entries } = readEntryMetadata(bytes);
  const extracted = extractEntries(bytes, entries);
  const content = parseArchiveContent(extracted);
  return content.data;
}
