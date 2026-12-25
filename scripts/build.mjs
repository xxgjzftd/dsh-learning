import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(root, 'dist')
const require = createRequire(import.meta.url)
await mkdir(distDir, { recursive: true })

// 样式源码是真实 .css 文件，构建时通过 ?raw 作为文本模块读取并随 Client 打包。
const rawCssPlugin = {
  name: 'raw-css',
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /\.css\?raw$/ }, (args) => {
      const relativePath = args.path.slice(0, -'?raw'.length)
      const absolutePath = path.resolve(args.resolveDir, relativePath)
      return {
        path: path.relative(root, absolutePath).split(path.sep).join('/'),
        namespace: 'raw-css',
      }
    })
    pluginBuild.onLoad({ filter: /.*/, namespace: 'raw-css' }, async (args) => {
      const absolutePath = path.resolve(root, args.path)
      const css = await readFile(absolutePath, 'utf8')
      return {
        contents: `export default ${JSON.stringify(css)}`,
        loader: 'js',
        watchFiles: [absolutePath],
      }
    })
  },
}

await build({
  absWorkingDir: root,
  entryPoints: ['src/host/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: true,
  external: ['@deepseek-ai/*', 'zod'],
  logLevel: 'info',
})

const clientResult = await build({
  absWorkingDir: root,
  entryPoints: ['src/client/index.tsx'],
  outfile: 'dist/client.js',
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  jsx: 'automatic',
  plugins: [rawCssPlugin],
  write: false,
  external: ['react', 'react/jsx-runtime'],
  sourcemap: 'external',
  banner: {
    js: [
      'window.__ModuleLoader__.load({',
      "  id: '@local/dsh-learning',",
      '  factory(require) {',
      '    var module = { exports: {} };',
      '    var exports = module.exports;',
    ].join('\n'),
  },
  footer: {
    js: [
      '    return module.exports;',
      '  },',
      '});',
      '//# sourceMappingURL=client.js.map',
    ].join('\n'),
  },
  logLevel: 'info',
})

const clientCode = clientResult.outputFiles.find(file => file.path.endsWith('client.js'))?.text
if (clientCode === undefined) throw new Error('client build produced no output')
const clientMap = clientResult.outputFiles.find(file => file.path.endsWith('client.js.map'))
if (clientMap === undefined) throw new Error('client build produced no source map')
// esbuild includes the banner and footer lines in the generated map, so the
// written client.js and client.js.map share the same line/column coordinates.
await writeFile(path.join(distDir, 'client.js'), clientCode, 'utf8')
await writeFile(path.join(distDir, 'client.js.map'), clientMap.text, 'utf8')

const packageJson = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
if (packageJson.dsh?.client === undefined) throw new Error('package.json is missing dsh.client')
console.log(`Built @local/dsh-learning (react ${require('react/package.json').version})`)
