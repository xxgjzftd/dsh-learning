import { readFile, stat } from 'node:fs/promises'
import { createRequire, isBuiltin, SourceMap } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'
import { parse as parseYaml } from 'yaml'
import {
  ANSWER_TOOL_NAMES,
  LEARNING_ANSWER_PRESET,
  TERMINAL_TOOL_NAME,
} from '../src/host/generation/constants.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
const require = createRequire(import.meta.url)

function check(condition, message) {
  if (!condition) failures.push(message)
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readText(relativePath) {
  try {
    return await readFile(path.join(root, relativePath), 'utf8')
  } catch {
    failures.push(`${relativePath} is missing or unreadable`)
    return undefined
  }
}

const manifestText = await readText('package.json')
let manifest = {}
if (manifestText !== undefined) {
  try {
    manifest = JSON.parse(manifestText)
  } catch (error) {
    failures.push(`package.json is not valid JSON: ${errorMessage(error)}`)
  }
}
if (!isRecord(manifest)) manifest = {}

const host = (await readText('dist/index.js')) ?? ''
const client = (await readText('dist/client.js')) ?? ''
const clientMapText = (await readText('dist/client.js.map')) ?? ''
const hostMapText = (await readText('dist/index.js.map')) ?? ''
const patchText = (await readText('cordis.patch.yml')) ?? ''
const enLocaleText = (await readText('locale/en.json')) ?? ''
const zhLocaleText = (await readText('locale/zh.json')) ?? ''
const icon = (await readText('icon.svg')) ?? ''

const peer = isRecord(manifest.peerDependencies) ? manifest.peerDependencies : {}
const dev = isRecord(manifest.devDependencies) ? manifest.devDependencies : {}
const runtimeDeps = isRecord(manifest.dependencies) ? manifest.dependencies : {}

check(manifest.name === '@local/dsh-learning', 'package name must be @local/dsh-learning')
check(manifest.type === 'module', 'package type must be module')
check(manifest.engines?.node === '>=24.22.3', 'engines.node must be >=24.22.3')
check(
  typeof manifest.engines?.dsh === 'string' && manifest.engines.dsh.includes('0.3'),
  'engines.dsh must target DSH 0.3.x',
)
check(manifest.exports?.['.'] === './index.js', 'exports "." must point to ./index.js')
check(manifest.exports?.['./client'] === './dist/client.js', 'exports "./client" must point to ./dist/client.js')
check(manifest.exports?.['./icon'] === './icon.svg', 'exports "./icon" must point to ./icon.svg')
check(
  manifest.exports?.['./locale/*.json'] === './locale/*.json',
  'exports "./locale/*.json" must point to ./locale/*.json',
)
check(manifest.exports?.['./package.json'] === './package.json', 'exports "./package.json" must point to ./package.json')

const packageFiles = new Set(Array.isArray(manifest.files) ? manifest.files : [])
for (const file of [
  'index.js',
  'dist/index.js',
  'dist/index.js.map',
  'dist/client.js',
  'dist/client.js.map',
  'cordis.patch.yml',
  'locale/*.json',
  'icon.svg',
  'README.md',
]) {
  check(packageFiles.has(file), `package.json files must include ${file}`)
}

check(
  typeof manifest.scripts?.build === 'string' && manifest.scripts.build.includes('scripts/build.mjs'),
  'package script build must run scripts/build.mjs',
)
check(
  typeof manifest.scripts?.check === 'string' && manifest.scripts.check.includes('scripts/check.mjs'),
  'package script check must run scripts/check.mjs',
)
check(
  typeof manifest.scripts?.verify === 'string' &&
    manifest.scripts.verify.includes('build') &&
    manifest.scripts.verify.includes('check'),
  'package script verify must run build and check',
)

check(manifest.dsh?.bundle?.patch === './cordis.patch.yml', 'bundle patch is not declared')
check(manifest.dsh?.client?.platform === 'web', 'client platform must be web')
const clientInject = manifest.dsh?.client?.inject
check(
  Array.isArray(clientInject) &&
    [
      '@deepseek-ai/dsh-client-ui-layout',
      '@deepseek-ai/dsh-client-ui-sidebar',
      '@deepseek-ai/dsh-client-locale',
    ].every((name) => clientInject.includes(name)),
  'dsh.client.inject must include the layout, sidebar and locale Client packages',
)
check(manifest.dsh?.client?.immediately === undefined, 'dsh.client must not set immediately')

check(peer.zod !== undefined && dev.zod !== undefined, 'zod must be declared in peerDependencies and devDependencies')
check(
  runtimeDeps.zod === undefined,
  'zod must not be a runtime dependency; the DSH host provides the peer dependency',
)
check(
  peer['@deepseek-ai/dsh-brand'] === undefined,
  '@deepseek-ai/dsh-brand is test-only and must not be a peerDependency',
)
check(
  dev['@deepseek-ai/dsh-brand'] !== undefined,
  '@deepseek-ai/dsh-brand must stay in devDependencies for contract tests',
)
check(dev['playwright-core'] === undefined, 'playwright-core is unused and must not be a devDependency')
check(dev.yaml !== undefined, 'yaml must be a devDependency for preset and build-check parsing')

const hostImports = new Set()
for (const match of host.matchAll(/^(?:import|export)\s+(?:[^'"]*?\sfrom\s+)?["']([^"']+)["']/gm)) {
  const specifier = match[1]
  if (specifier !== undefined && !isBuiltin(specifier)) hostImports.add(specifier)
}
for (const name of hostImports) {
  check(
    typeof peer[name] === 'string',
    `host imports ${name} but package.json has no matching peerDependency`,
  )
  check(
    typeof dev[name] === 'string',
    `host imports ${name} but package.json has no matching devDependency`,
  )
}
for (const name of Object.keys(peer)) {
  check(hostImports.has(name), `peerDependency ${name} is not imported by the host bundle`)
}

try {
  const hostModule = await import(pathToFileURL(path.join(root, 'index.js')).href)
  check(hostModule.name === 'dsh-learning', 'host must export name dsh-learning')
  check(Array.isArray(hostModule.inject), 'host must export an inject array')
  for (const service of [
    'llm',
    'agentDefaultModel',
    'agents',
    'agentPresets',
    'sessionData',
    'tools',
    'web',
    'fs',
    'shell',
    'sandboxPolicy',
    'permissionPresets',
    'approval',
    'connection',
    'storageDomain',
  ]) {
    check(
      Array.isArray(hostModule.inject) && hostModule.inject.includes(service),
      `host inject must include ${service}`,
    )
  }
  check(typeof hostModule.Config === 'function', 'host must export Config')
  check(typeof hostModule.apply === 'function', 'host must export apply')
} catch (error) {
  failures.push(`host entry failed to import: ${errorMessage(error)}`)
}

check(!host.includes('createRoot('), 'host bundle unexpectedly contains client code')
check(!client.includes("require('@deepseek-ai/dsh-client"), 'client imports a DSH Client package at runtime')
check(!client.includes('require("@deepseek-ai/dsh-client'), 'client imports a DSH Client package at runtime')
check(!client.includes('@deepseek-ai/dsh-client-'), 'client bundle contains a DSH Client package reference')
check(!client.includes('dangerouslySetInnerHTML'), 'client uses dangerouslySetInnerHTML')
check(!client.includes('document.body.appendChild'), 'client appends to document.body')

check(client.startsWith('window.__ModuleLoader__.load({\n'), 'client loader wrapper must start client.js')
check(client.includes("id: '@local/dsh-learning'"), 'client loader id is missing')
check(client.includes('factory(require)'), 'client factory is missing')
check(client.includes('var module = { exports: {} };'), 'client loader must define module.exports')
check(client.includes('return module.exports;'), 'client loader must return module.exports')

const mapComment = '//# sourceMappingURL=client.js.map'
check(client.trimEnd().endsWith(mapComment), 'client sourceMappingURL must be the last line')
check(client.split(mapComment).length === 2, 'client must contain exactly one sourceMappingURL comment')

const clientRequires = new Set(
  [...client.matchAll(/\brequire\((['"])([^'"]+)\1\)/g)].map((match) => match[2]),
)
const expectedClientRequires = ['react', 'react/jsx-runtime']
check(
  clientRequires.size === expectedClientRequires.length &&
    expectedClientRequires.every((name) => clientRequires.has(name)),
  `client runtime requires must be exactly react and react/jsx-runtime, found ${[...clientRequires].join(', ')}`,
)

function checkClientLoader(contents) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' })
  try {
    let registration
    dom.window.__ModuleLoader__ = {
      load(entry) {
        registration = entry
      },
    }
    dom.window.eval(contents)
    check(registration?.id === '@local/dsh-learning', 'client loader must register @local/dsh-learning')
    check(typeof registration?.factory === 'function', 'client loader must expose a factory function')
    if (typeof registration?.factory !== 'function') return
    const moduleExports = registration.factory((specifier) => {
      if (specifier === 'react' || specifier === 'react/jsx-runtime') return require(specifier)
      throw new Error(`unexpected client runtime require: ${specifier}`)
    })
    check(typeof moduleExports?.apply === 'function', 'client loader factory must return apply')
    check(
      Array.isArray(moduleExports?.inject) &&
        moduleExports.inject.includes('slots') &&
        moduleExports.inject.includes('locale'),
      'client loader factory must return inject slots and locale',
    )
  } catch (error) {
    failures.push(`client loader smoke failed: ${errorMessage(error)}`)
  } finally {
    dom.window.close()
  }
}

checkClientLoader(client)

const clientMapProbes = [
  { token: 'sidebar.panellist', source: 'src/client/index.tsx' },
  { token: 'api/dsh-learning', source: 'src/client/api.ts' },
  { token: 'createLearningController', source: 'src/client/controller.ts' },
  { token: 'LearningPage', source: 'src/client/views/learning-page.tsx' },
  { token: 'OverviewView', source: 'src/client/views/overview-view.tsx' },
]

/**
 * Verify a generated map against its artifact. Client probes require the mapped
 * token, source file and original column to agree, so a shifted wrapper map fails.
 */
function checkSourceMap(label, mapText, code, { source, probes }) {
  let map
  try {
    map = JSON.parse(mapText)
  } catch (error) {
    failures.push(`${label} is not valid JSON: ${errorMessage(error)}`)
    return
  }
  check(map?.version === 3, `${label} must be a version 3 source map`)
  const sources = Array.isArray(map?.sources) ? map.sources : []
  const sourcesContent = Array.isArray(map?.sourcesContent) ? map.sourcesContent : []
  check(sources.length > 0, `${label} must list sources`)
  check(typeof map?.mappings === 'string' && map.mappings.length > 0, `${label} must contain mappings`)
  check(
    sourcesContent.length === sources.length,
    `${label} must include sourcesContent for every source`,
  )
  check(
    sources.some((entry) => String(entry).replace(/\\/g, '/').endsWith(source)),
    `${label} must reference ${source}`,
  )
  if (
    !Array.isArray(map?.sources) ||
    typeof map.mappings !== 'string' ||
    map.mappings.length === 0 ||
    sourcesContent.length !== sources.length
  ) {
    return
  }

  let lookup
  try {
    lookup = new SourceMap(map)
  } catch (error) {
    failures.push(`${label} cannot be decoded: ${errorMessage(error)}`)
    return
  }

  for (const probe of probes ?? []) {
    let offset = -1
    let matched = false
    while ((offset = code.indexOf(probe.token, offset + 1)) !== -1) {
      const before = code.slice(0, offset)
      const generatedLine = before.split('\n').length - 1
      const generatedColumn = offset - before.lastIndexOf('\n') - 1
      const entry = lookup.findEntry(generatedLine, generatedColumn)
      if (entry?.originalSource === undefined) continue
      if (entry.generatedLine !== generatedLine) continue
      if (!entry.originalSource.replace(/\\/g, '/').endsWith(probe.source)) continue
      const sourceIndex = map.sources.indexOf(entry.originalSource)
      if (sourceIndex === -1) continue
      const originalText = map.sourcesContent[sourceIndex]
      if (typeof originalText !== 'string') continue
      const originalLine = originalText.split('\n')[entry.originalLine] ?? ''
      const originalColumn = originalLine.indexOf(probe.token)
      if (originalColumn === -1) continue
      if (
        entry.originalColumn < originalColumn - 1 ||
        entry.originalColumn > originalColumn + 1
      ) {
        continue
      }
      matched = true
      break
    }
    check(
      matched,
      `${label} does not align ${JSON.stringify(probe.token)} with ${probe.source}`,
    )
  }
}

checkSourceMap('dist/client.js.map', clientMapText, client, {
  source: 'src/client/index.tsx',
  probes: clientMapProbes,
})
checkSourceMap('dist/index.js.map', hostMapText, host, { source: 'src/host/index.ts' })

// Both shipped locale files keep Chinese metadata because the product UI is Chinese only.
function checkLocale(file, text) {
  if (text === '') return
  let locale
  try {
    locale = JSON.parse(text)
  } catch (error) {
    failures.push(`${file} is not valid JSON: ${errorMessage(error)}`)
    return
  }
  check(locale?.meta?.title === '学习', `${file} must use the Chinese UI title 学习`)
  check(
    typeof locale?.meta?.description === 'string' && /[\u4e00-\u9fff]/.test(locale.meta.description),
    `${file} must use a Chinese UI description`,
  )
}

checkLocale('locale/en.json', enLocaleText)
checkLocale('locale/zh.json', zhLocaleText)

check(/^<svg\b/.test(icon.trimStart()), 'icon.svg must be an SVG document')
check(!icon.includes('currentColor'), 'icon.svg must not depend on inherited currentColor')
check(
  !/<(?:script|style|image|foreignObject)\b/i.test(icon),
  'icon.svg must be self-contained without script, style, image or foreignObject',
)
check(!icon.includes('var(--'), 'icon.svg must not depend on CSS custom properties')
check(
  /fill="#[0-9a-fA-F]{3,8}"/.test(icon) && /stroke="#[0-9a-fA-F]{3,8}"/.test(icon),
  'icon.svg must declare its own fill and stroke colors',
)
try {
  const iconStat = await stat(path.join(root, 'icon.svg'))
  check(iconStat.size <= 256 * 1024, 'icon.svg must be at most 256 KiB')
} catch {
  // readText already reported the missing file.
}

class PatchJsExpression {
  constructor(source) {
    this.source = source
  }
}

// DSH evaluates `!!js` scalars while mounting the patch, so materialize them here
// before comparing the preset with the build-time constants.
function materializePatchValue(value) {
  if (value instanceof PatchJsExpression) {
    const evaluate = new Function('process', `'use strict'; return (${value.source});`)
    return evaluate(process)
  }
  if (Array.isArray(value)) return value.map(materializePatchValue)
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, materializePatchValue(entry)]),
    )
  }
  return value
}

const EXPECTED_PRESET_PLUGIN_IDS = [
  'persona',
  'working-directory-context',
  'time-context',
  'latest-reminder',
  'tool-registry-native',
  'tool-fs',
  'tool-fs-search',
  'tool-pwsh',
  'tool-bash',
  'tool-web',
  'compaction',
]

function checkShippedPreset(text) {
  let patch
  try {
    patch = materializePatchValue(
      parseYaml(text, {
        customTags: [
          {
            tag: 'tag:yaml.org,2002:js',
            resolve: (source) => new PatchJsExpression(source),
          },
        ],
      }),
    )
  } catch (error) {
    failures.push(`cordis.patch.yml cannot be parsed: ${errorMessage(error)}`)
    return
  }
  if (!Array.isArray(patch)) {
    failures.push('cordis.patch.yml must be a YAML list')
    return
  }

  const rows = []
  for (const entry of patch) {
    if (isRecord(entry) && Array.isArray(entry.insert)) rows.push(...entry.insert)
  }

  const hostRows = rows.filter((row) => isRecord(row) && row.name === '@local/dsh-learning')
  check(hostRows.length === 1, 'cordis.patch.yml must insert exactly one @local/dsh-learning row')

  const presetRows = rows.filter(
    (row) => isRecord(row) && row.name === '@deepseek-ai/dsh-agent-preset',
  )
  check(
    presetRows.length === 1,
    'cordis.patch.yml must declare exactly one learning-answer preset row',
  )
  if (presetRows.length !== 1) return

  const presetRow = presetRows[0]
  const config = isRecord(presetRow) ? presetRow.config : undefined
  if (!isRecord(config)) {
    failures.push('cordis.patch.yml learning-answer preset needs a config object')
    return
  }
  check(
    config.id === LEARNING_ANSWER_PRESET,
    `cordis.patch.yml preset id must be ${LEARNING_ANSWER_PRESET}`,
  )

  const plugins = Array.isArray(config.plugins) ? config.plugins.filter(isRecord) : []
  const pluginIds = plugins.map((plugin) => plugin.id)
  check(
    pluginIds.length === EXPECTED_PRESET_PLUGIN_IDS.length &&
      EXPECTED_PRESET_PLUGIN_IDS.every((id, index) => pluginIds[index] === id),
    `cordis.patch.yml preset plugin rows must be exactly ${EXPECTED_PRESET_PLUGIN_IDS.join(', ')}`,
  )

  const registry = plugins.find((plugin) => plugin.id === 'tool-registry-native')
  const allow = isRecord(registry?.config) ? registry.config.allow : undefined
  check(
    Array.isArray(allow) &&
      allow.length === ANSWER_TOOL_NAMES.length &&
      ANSWER_TOOL_NAMES.every((name, index) => allow[index] === name),
    `cordis.patch.yml tool-registry-native allow must equal ANSWER_TOOL_NAMES (${ANSWER_TOOL_NAMES.join(', ')})`,
  )

  for (const id of ['tool-pwsh', 'tool-bash']) {
    const row = plugins.find((plugin) => plugin.id === id)
    const terminalConfig = isRecord(row?.config) ? row.config : undefined
    check(
      terminalConfig?.enableRunInBackground === false &&
        terminalConfig?.promoteOnTimeout === false,
      `cordis.patch.yml ${id} must disable enableRunInBackground and promoteOnTimeout`,
    )
    const disabledOnThisPlatform =
      id === 'tool-pwsh' ? process.platform !== 'win32' : process.platform === 'win32'
    check(
      row?.disabled === disabledOnThisPlatform,
      `cordis.patch.yml ${id} disabled flag must match the current platform`,
    )
  }
  const activeTerminal = plugins.find((plugin) => plugin.id === `tool-${TERMINAL_TOOL_NAME}`)
  check(
    activeTerminal?.disabled === false,
    `cordis.patch.yml must enable tool-${TERMINAL_TOOL_NAME} on this platform`,
  )

  const persona = plugins.find((plugin) => plugin.id === 'persona')
  const prefix = isRecord(persona?.config) ? persona.config.prefix : undefined
  check(
    typeof prefix === 'string' &&
      prefix.includes('workspace-write') &&
      prefix.includes('不由此隔离') &&
      prefix.includes('优先在实验目录内工作') &&
      !prefix.includes('只在当前工作目录内进行') &&
      !prefix.includes('不修改工作目录之外的内容'),
    'cordis.patch.yml persona prefix must state the DSH workspace-write boundary accurately',
  )

  const toolFs = plugins.find((plugin) => plugin.id === 'tool-fs')
  check(
    isRecord(toolFs?.config) && toolFs.config.readImage === false,
    'cordis.patch.yml tool-fs must keep readImage disabled',
  )
  const toolFsSearch = plugins.find((plugin) => plugin.id === 'tool-fs-search')
  check(
    isRecord(toolFsSearch?.config) && toolFsSearch.config.sampleOverCapGlobResults === false,
    'cordis.patch.yml tool-fs-search must keep sampleOverCapGlobResults disabled',
  )
  const toolWeb = plugins.find((plugin) => plugin.id === 'tool-web')
  check(
    isRecord(toolWeb?.config) && toolWeb.config.fetch === true,
    'cordis.patch.yml tool-web must keep fetch enabled',
  )
}

if (patchText !== '') checkShippedPreset(patchText)

if (failures.length > 0) {
  console.error(`Build checks failed:\n${failures.map((failure) => `- ${failure}`).join('\n')}`)
  process.exitCode = 1
} else {
  console.log('Build checks passed')
}
