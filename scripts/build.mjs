import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chart } from './figure.mjs'
import { makeReport, shimStatus } from '../lib/report.mjs'

const root = new URL('../', import.meta.url)
const text = (path) => readFile(new URL(path, root), 'utf8')
// These two OFL fonts are stored as text and embedded unchanged in the offline page.
async function readFont(path) {
  const data = (await text(path)).trim()
  const raw = Buffer.from(data, 'base64')
  if (raw.toString('base64') !== data || raw.toString('ascii', 0, 4) !== 'wOF2') {
    throw new Error('Invalid WOFF2 asset: ' + path)
  }
  return data
}
// All internal imports are one-line named imports. Abort rather than publish a partial bundle.
function flatten(s) {
  const code = s.replace(/^import .+ from '[.][^']+'\n/gm, '').replace(/^export /gm, '')
  if (/^export |^import .* from '[.]/m.test(code)) throw new Error('Unexpected module form')
  return code
}
const embedded = (value) => JSON.stringify(value).replaceAll('<', '\\u003c')
export async function artifacts() {
  const [
    recent,
    lab,
    report,
    display,
    shim,
    cli,
    template,
    style,
    ui,
    json,
    ours,
    theirs,
    outfitOfl,
    monoOfl,
    outfit,
    mono,
  ] = await Promise.all([
    ...[
      'lib/recent-text.mjs',
      'lib/lab.mjs',
      'lib/report.mjs',
      'lib/display.mjs',
      'lib/shim.mjs',
      'oba.mjs',
      'site/page.html',
      'site/style.css',
      'site/ui.js',
      'results/shim.json',
      'LICENSE',
      'vendor/opencode/LICENSE',
      'site/fonts/outfit.OFL',
      'site/fonts/jetbrains-mono.OFL',
    ].map(text),
    readFont('site/fonts/outfit.woff2.b64'),
    readFont('site/fonts/jetbrains-mono.woff2.b64'),
  ])
  const captured = JSON.parse(json)
  shimStatus(captured.before)
  shimStatus(captured.after)
  const core = [recent, lab, report].map(flatten).join('\n')
  // The shim module already provides node:path.resolve in the single-file edition.
  const entry = flatten(cli)
    .replace(/^#!.*\n/, '')
    .replace("import { resolve } from 'node:path'", '')
    .replace(/const \{\s*probeShim\s*\}\s*=\s*await import\(['"]\.\/lib\/shim\.mjs['"]\)/, '')
  if (entry.includes("import('./lib/")) throw new Error('Unbundled dynamic import')
  const portable = ['#!/usr/bin/env node', '/*', ours, theirs, '*/', core, flatten(shim), entry].join('\n')
  const licenses = { 'One Byte Apart': ours, OpenCode: theirs, Outfit: outfitOfl, 'JetBrains Mono': monoOfl }
  const js = [
    "'use strict';",
    'const cliSource = ' + embedded(portable) + ';',
    'const recorded = ' + embedded(captured) + ';',
    'const licenses = ' + embedded(licenses) + ';',
    core,
    flatten(display),
    ui,
  ].join('\n')
  if (/<\/script/i.test(js)) throw new Error('Unsafe inline script content')
  const css = style.replace('__OUTFIT__', outfit).replace('__MONO__', mono)
  const html = template.replace('/*STYLE*/', () => css).replace('/*SCRIPT*/', () => js)
  const scan = makeReport()
  return {
    'standalone/oba.mjs': portable,
    'index.html': html,
    'results/opencode.json': JSON.stringify(scan, null, 2) + '\n',
    'site/blind-spots.svg': chart(scan),
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const outputs = await artifacts()
  for (const dir of ['standalone', 'results']) await mkdir(new URL(dir + '/', root), { recursive: true })
  for (const [name, source] of Object.entries(outputs)) {
    await writeFile(new URL(name, root), source, { mode: name.endsWith('.mjs') ? 0o755 : 0o644 })
    console.log('Built ' + name + ' · ' + Buffer.byteLength(source) + ' bytes')
  }
}
