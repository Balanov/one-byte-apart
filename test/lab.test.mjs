import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fragment, sample, measure, study, trial, points, tailWindow } from '../lib/lab.mjs'

test('pinned TypeScript has the expected bytes', async () => {
  const file = await readFile(new URL('../vendor/opencode/recent-text.ts', import.meta.url))
  assert.equal(
    createHash('sha256').update(file).digest('hex'),
    '2a5f07f75572641bef8d67feb5a263f0ad44e3c7f919f69f8852413a1b67dea6',
  )
})
test('1250 and 1251 are adjacent and send different inputs in both cases', () => {
  const a = sample(1232),
    b = sample(1233)
  assert.equal(Buffer.byteLength(a[0]), 1250)
  assert.equal(b[0].slice(1), a[0])
  assert.equal(b[1].slice(1), a[1])
  assert.equal(a[0].slice(-18), 'expected 42, got 0')
  assert.equal(b[1].slice(-18), 'expected 42, got 7')
  assert.equal(trial(a, fragment).status, 'retained')
  const hit = trial(b, fragment)
  assert.equal(hit.status, 'collision')
  assert.equal(hit.output[0], hit.output[1])
  assert.ok(hit.output[0].endsWith('expected 42, got \n[truncated]'))
  assert.ok(hit.output[0].includes('[Tool result]: '))
})
test('Unicode counts code points, not bytes or UTF-16 units', () => {
  const line = '🙂'.repeat(1249) + 'Z'
  assert.equal(points(line), 1250)
  assert.equal(Buffer.byteLength(line), 4997)
  assert.ok(fragment(line).endsWith('🙂Z'))
  assert.ok(!fragment(line + 'X').includes('ZX'))
  assert.equal(
    fragment('x'.repeat(1249) + '🙂Y')
      .split('x')
      .at(-1),
    '🙂\n[truncated]',
  )
})
test('an adapter that invents distinct outputs does not count as retention', () => {
  const pair = sample(0)
  assert.equal(trial(pair, (s) => (s.at(-1) === '0' ? 'left' : 'right')).status, 'altered')
  assert.equal(trial(pair, (s) => s.replace(/got [07]/, 'got 3')).status, 'collision')
  assert.throws(() => trial(['same', 'same'], fragment), /different/)
  assert.throws(() => trial(pair, () => undefined), /string/)
  assert.throws(() => trial(pair, async (text) => text), /string/)
  let n = 0
  assert.throws(() => trial(pair, () => String(n++)), /unstable/)
  for (const value of [-1, 1.25, 100001, NaN]) assert.throws(() => sample(value), RangeError)
})
test('scan finds the first collision even if a filter recovers at larger sizes', () => {
  const scan = measure((s) => (s.length === 22 ? 'lost' : s), 9)
  assert.equal(scan.firstCollision, 4)
  assert.equal(scan.counts.collision, 1)
  assert.equal(scan.counts.retained, 9)
  assert.equal(scan.probes, 10)
  assert.equal(measure((s) => s, 5).firstCollision, null)
  assert.equal(measure(() => '', 5).firstCollision, 0)
})
test('the first hidden byte and the recoverable region are separate questions', () => {
  const report = study(fragment)
  assert.equal(report.boundary.firstCollision, 1233)
  assert.equal(report.boundary.probes, 1301)
  assert.equal(report.boundary.counts.retained, 1233)
  assert.equal(report.boundary.counts.collision, 68)
  assert.equal(report.positions.length, 51)
  assert.equal(report.positions.at(-1).status, 'collision')
  assert.equal(report.positions[25].status, 'retained')
  const alternative = study(tailWindow)
  assert.equal(alternative.positions[25].status, 'collision')
  assert.equal(alternative.positions.at(-1).status, 'retained')
  assert.equal(alternative.boundary.firstCollision, null)
  assert.equal(alternative.cases.find((c) => c.id === 'pointer').status, 'retained')
  assert.equal(report.cases.find((c) => c.id === 'pointer').status, 'collision')
})
