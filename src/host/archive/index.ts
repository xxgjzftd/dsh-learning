/**
 * Host 归档服务入口。
 *
 * 导出归档 ZIP 生成、读取校验与 Markdown 投影。归档服务不依赖 DSH、不写磁盘、不修改状态。
 */

export { buildArchive, readArchive } from './archive';
export { buildLearningMarkdown } from './markdown-export';
export {
  ARCHIVE_ENTRY_NAMES,
  ARCHIVE_FORMAT,
  ARCHIVE_FORMAT_VERSION,
  ARCHIVE_LEARNING_ENTRY,
  ARCHIVE_MANIFEST_ENTRY,
  ARCHIVE_MARKDOWN_ENTRY,
  countLearningData,
  type ArchiveCounts,
  type ArchiveManifest,
  type LearningArchiveFile,
} from './archive-format';
