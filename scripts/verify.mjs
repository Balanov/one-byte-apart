import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Script } from 'node:vm'
import { artifacts } from './build.mjs'
import { upstream } from '../lib/report.mjs'
import { compile, checksum } from './upstream.mjs'
const root = new URL('../', import.meta.url)
const text = (path) => readFile(new URL(path, root), 'utf8')
assert.equal(upstream.sha256, checksum)
assert.equal((await compile()) === (await text('lib/recent-text.mjs')), true, 'Rebuild the compiled renderer')
const outputs = await artifacts()
for (const [name, source] of Object.entries(outputs)) {
  const saved = await text(name)
  assert.equal(saved === source, true, 'Stale output: ' + name + '; run npm run build')
  console.log(createHash('sha256').update(source).digest('hex'), name)
}
const html = outputs['index.html']
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
assert.equal(scripts.length, 1)
new Script(scripts[0][1])
const metadata = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
assert.equal(metadata.length, 1)
const info = JSON.parse(metadata[0][1])
assert.equal(info.url, 'https://balanov.github.io/one-byte-apart/')
assert.equal(info.author.name, 'Anton Balanov')
assert.doesNotMatch(
  html,
  /<script [^>]*src|<link [^>]*stylesheet|url\(https?:|__OUTFIT__|__MONO__|\/\*SCRIPT\*\//i,
)
console.log('Renderer, data, standalone CLI and offline page match the source.')
