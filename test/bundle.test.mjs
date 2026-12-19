import { createHash } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { makeReport } from '../lib/report.mjs'

const root = new URL('../', import.meta.url)
test('the downloadable CLI can run independently and generates the same counterexample', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8')
  const bundled = await readFile(new URL('standalone/oba.mjs', root), 'utf8')
  const embedded = JSON.parse(html.match(/const cliSource = (.*);\n/)[1])
  assert.equal(embedded, bundled)
  const r = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('standalone/oba.mjs', root)), 'scan', '--json'],
    { encoding: 'utf8', timeout: 15000 },
  )
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(JSON.parse(r.stdout), makeReport())
})
test('saved report includes the exact measured pair, not just a score', async () => {
  const saved = JSON.parse(await readFile(new URL('results/opencode.json', root), 'utf8'))
  assert.deepEqual(saved, makeReport())
})

test('the self-contained demo embeds the original WOFF2 bytes of both licensed fonts', async () => {
  const expected = {
    outfit: '6c18d579fd87c3776be068b762cbc83fde3acb543d49eabd3ade842eb987e887',
    'jetbrains-mono': '18be452724bfdc236c074ca94a249a7f41a86752c7d04ab258ce9ed5651f6a7e',
  }
  const { artifacts } = await import('../scripts/build.mjs')
  const page = (await artifacts())['index.html']
  for (const [font, hash] of Object.entries(expected)) {
    const data = (await readFile(new URL('site/fonts/' + font + '.woff2.b64', root), 'utf8')).trim()
    assert.equal(createHash('sha256').update(Buffer.from(data, 'base64')).digest('hex'), hash)
    assert.ok(page.includes('data:font/woff2;base64,' + data))
  }
})
