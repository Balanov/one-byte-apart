import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const cwd = fileURLToPath(new URL('../', import.meta.url))
function run(...args) {
  const r = spawnSync(process.execPath, ['oba.mjs', ...args], { cwd, encoding: 'utf8', timeout: 15000 })
  assert.ifError(r.error)
  return r
}

test('default command gives the first counterexample and distinguishes the observation surface', () => {
  const r = run()
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /1,?251/)
  assert.match(r.stdout, /32\/51/)
  assert.match(r.stdout, /fragment/i)
  assert.match(r.stdout, /not a full/i)
})
test('JSON is one machine-readable report, not mixed with presentation', () => {
  const r = run('scan', '--json')
  assert.equal(r.status, 0, r.stderr)
  const j = JSON.parse(r.stdout)
  assert.equal(j.schema, 'one-byte-apart/1')
  assert.equal(j.subject.id, 'opencode-recent')
  assert.equal(j.boundary.firstCollision, 1233)
  assert.equal(j.positions.length, 51)
  assert.equal(j.counterexample.input[0].length, 1251)
  assert.equal(j.counterexample.output[0], j.counterexample.output[1])
  assert.ok(j.counterexample.input[0] !== j.counterexample.input[1])
  assert.equal(j.comparison.positions.filter((x) => x.status === 'retained').length, 32)
  assert.equal(run('scan', '--check').status, 1)
})
test('CI fails on lost middle even when suffix scan is green; lossless adapter passes', () => {
  const r = run('scan', '--adapter', 'examples/ends.mjs', '--check', '--json')
  assert.equal(r.status, 1, r.stderr)
  const j = JSON.parse(r.stdout)
  assert.equal(j.boundary.firstCollision, null)
  assert.equal(j.subject.id, 'custom')
  assert.equal(j.counterexample, null)
  assert.equal(run('scan', '--adapter', 'examples/identity.mjs', '--check').status, 0)
})
test('a baseline gates individual regressions, not aggregate scores or improvements', () => {
  const ref = ['--baseline', 'results/opencode.json']
  const same = run(...ref, '--json')
  assert.equal(same.status, 0, same.stderr)
  assert.deepEqual(JSON.parse(same.stdout).regressions, [])
  assert.equal(run('scan', ...ref, '--adapter', 'examples/identity.mjs').status, 0)
  const switched = run('scan', ...ref, '--json', '--adapter', 'examples/ends.mjs')
  assert.equal(switched.status, 1)
  const failures = JSON.parse(switched.stdout).regressions
  assert.ok(failures.includes('case:middle'))
  assert.ok(failures.includes('position:991'))
  assert.equal(failures.filter((s) => s.startsWith('position:')).length, 16)
  assert.equal(run('scan', '--baseline', 'results/shim.json').status, 2)
  assert.equal(run('scan', ...ref, '--check').status, 2)
})

test('usage and adapter errors are not findings', () => {
  for (const args of [
    ['oops'],
    ['--nope'],
    ['scan', '--adapter'],
    ['scan', '--adapter', 'lib/lab.mjs'],
    ['shim'],
    ['shim', '--json'],
    ['scan', '--adapter', 'no-file.mjs'],
  ]) {
    const r = run(...args)
    assert.equal(r.status, 2, args.join(' '))
    assert.ok(r.stderr)
    assert.equal(r.stdout, '')
  }
  assert.equal(run('--help').status, 0)
})
