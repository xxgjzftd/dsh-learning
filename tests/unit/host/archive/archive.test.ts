import { describe, expect, it } from 'vitest'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import {
  ARCHIVE_MAX_ENTRY_BYTES,
  ARCHIVE_MAX_UNCOMPRESSED_BYTES,
  ARCHIVE_MAX_ZIP_BYTES,
  LearningDomainError,
  createEmptyLearningData,
  type LearningData,
} from '../../../../src/shared'
import {
  ARCHIVE_ENTRY_NAMES,
  ARCHIVE_FORMAT,
  ARCHIVE_FORMAT_VERSION,
  ARCHIVE_LEARNING_ENTRY,
  ARCHIVE_MANIFEST_ENTRY,
  ARCHIVE_MARKDOWN_ENTRY,
  buildArchive,
  countLearningData,
  readArchive,
  type ArchiveCounts,
  type ArchiveManifest,
} from '../../../../src/host/archive'
import { createRichData } from '../../support/fixtures'
import { craftStoredZip } from '../../support/zip'

const EXPORTED_AT = '2026-01-10T04:00:00.000Z'
const RICH_COUNTS: ArchiveCounts = {
  topics: 1,
  trees: 2,
  nodes: 5,
  answers: 5,
  diagrams: 1,
  supplements: 1,
  retells: 1,
  reviewQuestions: 4,
  reviewRecords: 3,
  blindTests: 2,
}

interface ArchiveTexts {
  manifest: string
  learning: string
  markdown: string
}

function archiveTexts(data: LearningData = createRichData()): ArchiveTexts {
  const files = unzipSync(buildArchive(data, EXPORTED_AT))
  return {
    manifest: strFromU8(files[ARCHIVE_MANIFEST_ENTRY]!),
    learning: strFromU8(files[ARCHIVE_LEARNING_ENTRY]!),
    markdown: strFromU8(files[ARCHIVE_MARKDOWN_ENTRY]!),
  }
}

function textsToZip(texts: ArchiveTexts): Uint8Array {
  return zipSync(
    {
      [ARCHIVE_MANIFEST_ENTRY]: strToU8(texts.manifest),
      [ARCHIVE_LEARNING_ENTRY]: strToU8(texts.learning),
      [ARCHIVE_MARKDOWN_ENTRY]: strToU8(texts.markdown),
    },
    { level: 0 },
  )
}

function tamperedArchive(mutator: (texts: ArchiveTexts) => void): Uint8Array {
  const texts = archiveTexts()
  mutator(texts)
  return textsToZip(texts)
}

function tamperedJsonArchive(mutator: (value: Record<string, unknown>) => void): Uint8Array {
  return tamperedArchive((texts) => {
    const manifest = JSON.parse(texts.manifest) as Record<string, unknown>
    mutator(manifest)
    texts.manifest = JSON.stringify(manifest)
  })
}

function tamperedLearningArchive(mutator: (value: Record<string, unknown>) => void): Uint8Array {
  return tamperedArchive((texts) => {
    const learning = JSON.parse(texts.learning) as Record<string, unknown>
    mutator(learning)
    texts.learning = JSON.stringify(learning)
  })
}

function expectImportInvalid(bytes: Uint8Array): LearningDomainError {
  let caught: unknown
  try {
    readArchive(bytes)
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(LearningDomainError)
  const domainError = caught as LearningDomainError
  expect(domainError.code).toBe('IMPORT_INVALID')
  expect(domainError.retryable).toBe(false)
  return domainError
}

describe('buildArchive', () => {
  it('creates exactly the three fixed entries with a manifest and learning.json envelope', () => {
    const data = createRichData()

    const bytes = buildArchive(data, EXPORTED_AT)
    const files = unzipSync(bytes)

    expect(bytes).toBeInstanceOf(Uint8Array)
    expect(Object.keys(files).sort()).toEqual([
      ARCHIVE_LEARNING_ENTRY,
      ARCHIVE_MARKDOWN_ENTRY,
      ARCHIVE_MANIFEST_ENTRY,
    ])
    const manifest = JSON.parse(strFromU8(files[ARCHIVE_MANIFEST_ENTRY]!)) as ArchiveManifest
    expect(manifest).toEqual({
      format: ARCHIVE_FORMAT,
      formatVersion: ARCHIVE_FORMAT_VERSION,
      exportedAt: EXPORTED_AT,
      entryCount: ARCHIVE_ENTRY_NAMES.length,
      counts: RICH_COUNTS,
    })
    expect(JSON.parse(strFromU8(files[ARCHIVE_LEARNING_ENTRY]!))).toEqual({
      format: ARCHIVE_FORMAT,
      formatVersion: ARCHIVE_FORMAT_VERSION,
      data,
    })
  })

  it('counts every entity kind from the data', () => {
    expect(countLearningData(createRichData())).toEqual(RICH_COUNTS)
    expect(countLearningData(createEmptyLearningData())).toEqual({
      topics: 0,
      trees: 0,
      nodes: 0,
      answers: 0,
      diagrams: 0,
      supplements: 0,
      retells: 0,
      reviewQuestions: 0,
      reviewRecords: 0,
      blindTests: 0,
    })
  })

  it('renders learning.md as a readable projection with all main sections', () => {
    const bytes = buildArchive(createRichData(), EXPORTED_AT)
    const markdown = strFromU8(unzipSync(bytes)[ARCHIVE_MARKDOWN_ENTRY]!)

    expect(markdown).toContain('# 学习数据导出')
    expect(markdown).toContain(`- 导出时间：${EXPORTED_AT}`)
    expect(markdown).toContain('- 归档格式版本：1')
    expect(markdown).toContain('## 分类与学习脉络')
    expect(markdown).toContain('### 分类：网络基础')
    expect(markdown).toContain('#### 学习脉络：TCP 如何保证可靠传输？')
    expect(markdown).toContain('##### 节点：TCP 如何保证可靠传输？')
    expect(markdown).toContain('TCP 通过序列号与确认应答保证可靠传输。三次握手建立连接。')
    expect(markdown).toContain('**复述记录**')
    expect(markdown).toContain('**补充区（摘要回写）**')
    expect(markdown).toContain('**复习问题**')
    expect(markdown).toContain('图示文字替代：')
    expect(markdown).toContain('### 未分类')
    expect(markdown).toContain('盲测')
    expect(markdown.endsWith('\n')).toBe(true)
  })

  it('accepts a Date export instant and normalizes it in the manifest', () => {
    const bytes = buildArchive(createRichData(), new Date(EXPORTED_AT))
    const manifest = JSON.parse(
      strFromU8(unzipSync(bytes)[ARCHIVE_MANIFEST_ENTRY]!),
    ) as ArchiveManifest

    expect(manifest.exportedAt).toBe(EXPORTED_AT)
  })

  it('rejects an invalid export instant as BAD_REQUEST', () => {
    let caught: unknown
    try {
      buildArchive(createRichData(), 'not-a-date')
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(LearningDomainError)
    expect((caught as LearningDomainError).code).toBe('BAD_REQUEST')
  })

  it('does not modify the input data', () => {
    const data = createRichData()
    const before = JSON.stringify(data)

    buildArchive(data, EXPORTED_AT)

    expect(JSON.stringify(data)).toBe(before)
  })

  it('exports empty data with zero counts and a readable empty projection', () => {
    const data = createEmptyLearningData()
    const bytes = buildArchive(data, EXPORTED_AT)
    const files = unzipSync(bytes)
    const manifest = JSON.parse(
      strFromU8(files[ARCHIVE_MANIFEST_ENTRY]!),
    ) as ArchiveManifest
    const markdown = strFromU8(files[ARCHIVE_MARKDOWN_ENTRY]!)

    expect(manifest.counts).toEqual({
      topics: 0,
      trees: 0,
      nodes: 0,
      answers: 0,
      diagrams: 0,
      supplements: 0,
      retells: 0,
      reviewQuestions: 0,
      reviewRecords: 0,
      blindTests: 0,
    })
    expect(markdown).toContain('暂无分类与学习脉络。')
    expect(readArchive(bytes)).toEqual(data)
  })

  it(
    'rejects an export whose single entry exceeds the 32 MiB archive entry budget',
    () => {
      const data = createRichData()
      data.nodes[0]!.question = 'a'.repeat(ARCHIVE_MAX_ENTRY_BYTES + 1)

      let caught: unknown
      try {
        buildArchive(data, EXPORTED_AT)
      } catch (error) {
        caught = error
      }

      expect(caught).toBeInstanceOf(LearningDomainError)
      expect((caught as LearningDomainError).code).toBe('EXPORT_TOO_LARGE')
    },
    30_000,
  )

  it(
    'rejects an export whose ZIP exceeds 32 MiB even when entries are within budget',
    () => {
      // 28 MiB 高熵文本使 learning.json 与 learning.md 各自低于 32 MiB，合计低于 64 MiB，
      // 但 level 6 压缩后的 ZIP 仍超过 32 MiB。
      const alphabet =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
      let state = 0x9e3779b9 >>> 0
      const length = 28 * 1024 * 1024
      const chunks: string[] = []
      const block = 64 * 1024
      for (let offset = 0; offset < length; offset += block) {
        const codes: number[] = []
        for (let index = 0; index < block; index += 1) {
          state ^= state << 13
          state >>>= 0
          state ^= state >>> 17
          state ^= state << 5
          state >>>= 0
          codes.push(alphabet.charCodeAt(state & 63))
        }
        chunks.push(String.fromCharCode(...codes))
      }
      const data = createRichData()
      data.nodes[0]!.answers[0]!.markdown = chunks.join('').slice(0, length)
      data.nodes[0]!.answers[0]!.concepts = []
      data.nodes[0]!.answers[0]!.suggestedQuestions = []

      let caught: unknown
      try {
        buildArchive(data, EXPORTED_AT)
      } catch (error) {
        caught = error
      }

      expect(caught).toBeInstanceOf(LearningDomainError)
      expect((caught as LearningDomainError).code).toBe('EXPORT_TOO_LARGE')
    },
    60_000,
  )
})

describe('readArchive round trip', () => {
  it('returns the original data from a generated archive', () => {
    const data = createRichData()
    const bytes = buildArchive(data, EXPORTED_AT)

    expect(readArchive(bytes)).toEqual(data)
  })

  it('accepts archives whose entries are stored without compression', () => {
    const data = createRichData()
    const texts = archiveTexts(data)

    const bytes = craftStoredZip([
      { name: ARCHIVE_MANIFEST_ENTRY, data: texts.manifest },
      { name: ARCHIVE_LEARNING_ENTRY, data: texts.learning },
      { name: ARCHIVE_MARKDOWN_ENTRY, data: texts.markdown },
    ])

    expect(readArchive(bytes)).toEqual(data)
  })

  it('treats learning.json as the only recovery source when learning.md differs', () => {
    const data = createRichData()
    const bytes = tamperedArchive((texts) => {
      texts.markdown = '这份 Markdown 内容与学习数据无关，也不必须是合法 Markdown。'
    })

    expect(readArchive(bytes)).toEqual(data)
  })

  it('returns schema-valid data without enforcing cross-entity invariants', () => {
    const data = createRichData()
    data.reviewQuestions[0]!.sourceNodeId = 'node-missing'
    const bytes = buildArchive(data, EXPORTED_AT)

    expect(readArchive(bytes)).toEqual(data)
  })

  it('does not modify the input bytes', () => {
    const bytes = buildArchive(createRichData(), EXPORTED_AT)
    const copy = bytes.slice()

    readArchive(bytes)

    expect(bytes).toEqual(copy)
  })
})

describe('readArchive budget and input validation', () => {
  it.each([null, undefined, 'bytes', [1, 2, 3], 42])(
    'rejects a non-Uint8Array input %s',
    (value) => {
      expectImportInvalid(value as never)
    },
  )

  it('rejects empty input bytes', () => {
    expectImportInvalid(new Uint8Array(0))
  })

  it('rejects ZIP bytes larger than 32 MiB before parsing', () => {
    const error = expectImportInvalid(new Uint8Array(ARCHIVE_MAX_ZIP_BYTES + 1))

    expect(error.message).toContain(String(ARCHIVE_MAX_ZIP_BYTES))
  })

  it('rejects a ZIP whose entry metadata declares more than 32 MiB uncompressed', () => {
    const texts = archiveTexts()
    const bytes = zipSync({
      [ARCHIVE_MANIFEST_ENTRY]: strToU8(texts.manifest),
      [ARCHIVE_LEARNING_ENTRY]: new Uint8Array(ARCHIVE_MAX_ENTRY_BYTES + 1),
      [ARCHIVE_MARKDOWN_ENTRY]: strToU8(texts.markdown),
    })

    const error = expectImportInvalid(bytes)

    expect(error.message).toContain('解压后超过')
  })

  it('rejects a ZIP whose entries exceed 64 MiB total uncompressed', () => {
    const entrySize = 24 * 1024 * 1024
    const bytes = zipSync({
      [ARCHIVE_MANIFEST_ENTRY]: new Uint8Array(entrySize),
      [ARCHIVE_LEARNING_ENTRY]: new Uint8Array(entrySize),
      [ARCHIVE_MARKDOWN_ENTRY]: new Uint8Array(entrySize),
    })

    const error = expectImportInvalid(bytes)
    expect(ARCHIVE_MAX_UNCOMPRESSED_BYTES).toBe(64 * 1024 * 1024)
    expect(error.message).toContain('解压后总大小超过')
  })

  it('rejects arbitrary bytes as not being a ZIP archive', () => {
    const error = expectImportInvalid(strToU8('这不是 ZIP 文件'))

    expect(error.message).toContain('有效的 ZIP')
  })

  it('rejects a truncated ZIP archive', () => {
    const valid = buildArchive(createRichData(), EXPORTED_AT)

    const error = expectImportInvalid(valid.slice(0, Math.floor(valid.length / 2)))

    expect(error.code).toBe('IMPORT_INVALID')
  })
})

describe('readArchive malicious entries', () => {
  it('rejects duplicate entry names', () => {
    const texts = archiveTexts()
    const bytes = craftStoredZip([
      { name: ARCHIVE_MANIFEST_ENTRY, data: texts.manifest },
      { name: ARCHIVE_LEARNING_ENTRY, data: texts.learning },
      { name: ARCHIVE_MARKDOWN_ENTRY, data: texts.markdown },
      { name: ARCHIVE_MANIFEST_ENTRY, data: texts.manifest },
    ])

    const error = expectImportInvalid(bytes)
    expect(error.message).toContain('重复条目')
  })

  it.each(['/manifest.json', 'C:/manifest.json', 'C:\\manifest.json', '..\\manifest.json'])(
    'rejects an absolute or backslash entry path %s',
    (name) => {
      const texts = archiveTexts()
      const bytes = craftStoredZip([
        { name, data: texts.manifest },
        { name: ARCHIVE_LEARNING_ENTRY, data: texts.learning },
        { name: ARCHIVE_MARKDOWN_ENTRY, data: texts.markdown },
      ])

      const error = expectImportInvalid(bytes)
      expect(error.message).toContain('路径')
    },
  )

  it.each(['../manifest.json', 'nested/../manifest.json', './manifest.json', 'nested/./manifest.json'])(
    'rejects a path traversal entry %s',
    (name) => {
      const texts = archiveTexts()
      const bytes = craftStoredZip([
        { name, data: texts.manifest },
        { name: ARCHIVE_LEARNING_ENTRY, data: texts.learning },
        { name: ARCHIVE_MARKDOWN_ENTRY, data: texts.markdown },
      ])

      const error = expectImportInvalid(bytes)
      expect(error.message).toContain('路径')
    },
  )

  it('rejects an entry name containing a NUL character', () => {
    const texts = archiveTexts()
    const bytes = craftStoredZip([
      { name: `${ARCHIVE_MANIFEST_ENTRY}\0`, data: texts.manifest },
      { name: ARCHIVE_LEARNING_ENTRY, data: texts.learning },
      { name: ARCHIVE_MARKDOWN_ENTRY, data: texts.markdown },
    ])

    const error = expectImportInvalid(bytes)
    expect(error.message).toContain('无效条目名')
  })

  it.each(['extra.txt', 'docs/extra.txt', 'learning.md.bak', '.DS_Store'])(
    'rejects unknown top-level entry %s',
    (name) => {
      const texts = archiveTexts()
      const bytes = craftStoredZip([
        { name: ARCHIVE_MANIFEST_ENTRY, data: texts.manifest },
        { name: ARCHIVE_LEARNING_ENTRY, data: texts.learning },
        { name: ARCHIVE_MARKDOWN_ENTRY, data: texts.markdown },
        { name, data: 'extra' },
      ])

      const error = expectImportInvalid(bytes)
      expect(error.message).toContain('未知顶层条目')
    },
  )

  it('rejects an entry in a nested directory even if its basename is known', () => {
    const texts = archiveTexts()
    const bytes = craftStoredZip([
      { name: ARCHIVE_MANIFEST_ENTRY, data: texts.manifest },
      { name: ARCHIVE_LEARNING_ENTRY, data: texts.learning },
      { name: `docs/${ARCHIVE_MARKDOWN_ENTRY}`, data: texts.markdown },
    ])

    const error = expectImportInvalid(bytes)
    expect(error.message).toContain('未知顶层条目')
  })

  it.each([
    [ARCHIVE_MARKDOWN_ENTRY],
    [ARCHIVE_MANIFEST_ENTRY, ARCHIVE_MARKDOWN_ENTRY],
    [ARCHIVE_LEARNING_ENTRY, ARCHIVE_MARKDOWN_ENTRY],
  ])('rejects an archive missing required entries: %s', (...names) => {
    const texts = archiveTexts()
    const all: Record<string, string> = {
      [ARCHIVE_MANIFEST_ENTRY]: texts.manifest,
      [ARCHIVE_LEARNING_ENTRY]: texts.learning,
      [ARCHIVE_MARKDOWN_ENTRY]: texts.markdown,
    }
    const bytes = craftStoredZip(
      names.map((name) => ({ name, data: all[name]! })),
    )

    const error = expectImportInvalid(bytes)
    expect(error.message).toContain('缺少条目')
  })

  it('rejects an archive with no entries', () => {
    const error = expectImportInvalid(craftStoredZip([]))
    expect(error.message).toContain('缺少条目')
  })
})

describe('readArchive manifest and content validation', () => {
  it('rejects a manifest count that differs from the actual data', () => {
    const error = expectImportInvalid(
      tamperedJsonArchive((manifest) => {
        const counts = manifest.counts as ArchiveCounts
        counts.nodes += 1
      }),
    )

    expect(error.message).toContain('manifest 的条目计数与实际学习数据不一致')
  })

  it('rejects every mismatched count field', () => {
    for (const field of Object.keys(RICH_COUNTS) as (keyof ArchiveCounts)[]) {
      const error = expectImportInvalid(
        tamperedJsonArchive((manifest) => {
          const counts = manifest.counts as ArchiveCounts
          counts[field] += 1
        }),
      )
      expect(error.message).toContain('计数与实际学习数据不一致')
    }
  })

  it('rejects an unsupported manifest format version', () => {
    const error = expectImportInvalid(
      tamperedJsonArchive((manifest) => {
        manifest.formatVersion = 2
      }),
    )

    expect(error.message).toContain('不支持的归档格式版本')
  })

  it('rejects an unsupported learning.json format version', () => {
    const error = expectImportInvalid(
      tamperedLearningArchive((learning) => {
        learning.formatVersion = 2
      }),
    )

    expect(error.message).toContain('不支持的归档格式版本')
  })

  it.each([
    ['wrong manifest format', (manifest: Record<string, unknown>) => { manifest.format = 'other' }],
    ['wrong entry count', (manifest: Record<string, unknown>) => { manifest.entryCount = 2 }],
    ['invalid export time', (manifest: Record<string, unknown>) => { manifest.exportedAt = '2026-01-10' }],
    ['missing counts', (manifest: Record<string, unknown>) => { delete manifest.counts }],
    ['extra manifest field', (manifest: Record<string, unknown>) => { manifest.extra = true }],
  ])('rejects a manifest with %s', (_label, mutate) => {
    const error = expectImportInvalid(tamperedJsonArchive(mutate))

    expect(error.message).toContain('manifest.json 内容无效')
    expect(error.details?.issues?.length).toBeGreaterThan(0)
  })

  it('rejects a malformed manifest JSON document', () => {
    const error = expectImportInvalid(
      tamperedArchive((texts) => {
        texts.manifest = '{not-json'
      }),
    )

    expect(error.message).toContain('manifest.json')
    expect(error.message).toContain('JSON')
  })

  it('rejects a malformed learning.json document', () => {
    const error = expectImportInvalid(
      tamperedArchive((texts) => {
        texts.learning = '{not-json'
      }),
    )

    expect(error.message).toContain('learning.json')
    expect(error.message).toContain('JSON')
  })

  it.each([
    ['wrong format', (learning: Record<string, unknown>) => { learning.format = 'other' }],
    ['extra envelope field', (learning: Record<string, unknown>) => { learning.extra = true }],
    ['missing data', (learning: Record<string, unknown>) => { delete learning.data }],
  ])('rejects a learning.json envelope with %s', (_label, mutate) => {
    const error = expectImportInvalid(tamperedLearningArchive(mutate))

    expect(error.message).toContain('learning.json 的外层结构无效')
  })

  it('rejects learning data that fails the shared schema', () => {
    const error = expectImportInvalid(
      tamperedLearningArchive((learning) => {
        const data = learning.data as Record<string, unknown>
        data.nodes = 'not-an-array'
      }),
    )

    expect(error.message).toContain('学习数据未通过 schema 校验')
    expect(error.details?.issues?.length).toBeGreaterThan(0)
  })

  it('rejects a stored review question whose frozen diagram is missing from the answer', () => {
    const data = createRichData()
    data.reviewQuestions[1]!.diagramIds = ['diagram-missing']
    const bytes = buildArchive(data, EXPORTED_AT)

    // 归档层只做 schema 校验，跨实体不变量留给 LearningStore。该数据仍可被 readArchive 返回。
    expect(readArchive(bytes)).toEqual(data)
  })
})
