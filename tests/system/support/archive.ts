import { strFromU8, unzipSync } from 'fflate'
import {
  buildArchive,
  countLearningData,
  type ArchiveManifest,
} from '../../../src/host/archive'
import type { LearningData } from '../../../src/shared'
import { craftStoredZip } from '../../unit/support/zip'

/** 归档测试夹具默认导出时刻。 */
export const EXPORTED_AT = '2026-01-10T04:00:00.000Z'

/** 读取 ZIP 后的归档内容。 */
export interface ArchiveContents {
  names: string[]
  raw: {
    manifest: string
    learning: string
    markdown: string
  }
  manifest: ArchiveManifest
  learning: {
    format: string
    formatVersion: number
    data: LearningData
  }
  markdown: string
  counts: ReturnType<typeof countLearningData>
}

/** 用真实归档服务生成 ZIP 字节。 */
export function buildArchiveBytes(
  data: LearningData,
  exportedAt = EXPORTED_AT,
): Uint8Array {
  return buildArchive(data, exportedAt)
}

/** 解压并解析归档，供正向内容断言与坏包构造使用。 */
export function readArchiveEntries(bytes: Uint8Array): ArchiveContents {
  const files = unzipSync(bytes)
  const names = Object.keys(files).sort()
  const manifestText = strFromU8(files['manifest.json'] ?? new Uint8Array())
  const learningText = strFromU8(files['learning.json'] ?? new Uint8Array())
  const markdown = strFromU8(files['learning.md'] ?? new Uint8Array())
  const manifest = JSON.parse(manifestText) as ArchiveManifest
  const learning = JSON.parse(learningText) as ArchiveContents['learning']
  return {
    names,
    raw: { manifest: manifestText, learning: learningText, markdown },
    manifest,
    learning,
    markdown,
    counts: countLearningData(learning.data),
  }
}

/** 用 STORE ZIP 重新打包三个文本条目，可替换条目名或省略条目以构造坏包。 */
export function packArchiveTexts(entries: {
  manifest?: string
  learning?: string
  markdown?: string
  extra?: { name: string; data: string }[]
}): Uint8Array {
  const list: { name: string; data: string }[] = []
  if (entries.manifest !== undefined) {
    list.push({ name: 'manifest.json', data: entries.manifest })
  }
  if (entries.learning !== undefined) {
    list.push({ name: 'learning.json', data: entries.learning })
  }
  if (entries.markdown !== undefined) {
    list.push({ name: 'learning.md', data: entries.markdown })
  }
  for (const extra of entries.extra ?? []) {
    list.push(extra)
  }
  return craftStoredZip(list)
}

/** 读取浏览器下载的 Blob 字节。 */
export async function blobBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer())
}
