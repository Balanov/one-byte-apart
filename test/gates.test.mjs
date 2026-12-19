import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { makeReport, regressions, shimStatus } from '../lib/report.mjs'
import { sample, trial } from '../lib/lab.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
function fixture(t, filename, bytes) {
  const dir = mkdtempSync(join(root, '.oba-gate-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, filename)
  writeFileSync(path, bytes)
  return path
}
function invoke(...args) {
  const result = spawnSync(process.execPath, ['oba.mjs', 'scan', ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 15000,
  })
  assert.ifError(result.error)
  return result
}

test('a surviving prefix is not an intact number or a file reference', (t) => {
  const source = fixture(t, 'changed.mjs', "export default s => s.replace('got 7', 'got 70')")
  assert.equal(invoke('--adapter', source, '--check').status, 1)
  assert.equal(invoke('--adapter', source, '--baseline', 'results/opencode.json').status, 1)
  for (const suffix of ['0', '.5', 'e2']) assert.equal(trial(sample(0), (s) => s + suffix).status, 'altered')
  const paths = ['full output saved to trace-A', 'full output saved to trace-B']
  assert.equal(trial(paths, (s) => s + '.bak', paths).status, 'altered')
  const pair = { a: 'expected 42, got 0', b: 'expected 42, got 70', equal: false, bodyEqual: false }
  assert.equal(shimStatus({ next: pair, saved: pair, resume: pair })[0].status, 'altered')
})

test('reject contradictory baselines instead of masking missing signals', () => {
  const reference = makeReport(),
    other = makeReport((s) => (s.length === 19 ? '' : s))
  const corrupt = structuredClone(reference)
  corrupt.boundary.spans[0].status = 'collision'
  assert.throws(() => regressions(corrupt, other), /Inconsistent/)
  corrupt.boundary = structuredClone(reference.boundary)
  corrupt.boundary.firstCollision = 0
  assert.throws(() => regressions(corrupt, other), /Inconsistent/)
})

test('a Windows PowerShell 5.1 redirected report works without re-encoding', (t) => {
  const raw = Buffer.from('\uFEFF' + JSON.stringify(makeReport()), 'utf16le')
  const ref = fixture(t, 'previous.json', raw)
  assert.equal(invoke('--baseline', ref).status, 0)
})

test('a non-Error thrown by a custom adapter is a probe error, not a lost signal', (t) => {
  const adapter = fixture(t, 'throws.mjs', 'export default () => { throw null }')
  assert.equal(invoke('--adapter', adapter, '--check').status, 2)
})
