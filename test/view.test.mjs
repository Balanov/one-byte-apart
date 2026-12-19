import test from 'node:test'
import assert from 'node:assert/strict'
import { shimStatus, makeReport } from '../lib/report.mjs'
import { readout, atPosition } from '../lib/display.mjs'

test('live readout shows a disappearing digit but preserves both raw inputs', () => {
  const good = readout(false),
    changed = readout(true)
  assert.equal(good.size, 1250)
  assert.equal(good.sign, '≠')
  assert.deepEqual(good.digits, ['0', '7'])
  assert.equal(changed.size, 1251)
  assert.equal(changed.sign, '=')
  assert.deepEqual(changed.digits, ['?', '?'])
  assert.ok(changed.input[0].endsWith('got 0'))
  assert.ok(changed.input[1].endsWith('got 7'))
  assert.equal(changed.output[0], changed.output[1])
  assert.ok(changed.output[0].endsWith('[truncated]'))
})
test('location markers refer to positions, not percentages or averages', () => {
  const r = makeReport()
  assert.deepEqual(atPosition(r, 25), { start: 992, end: 1009, observed: 'retained', control: 'collision' })
  assert.deepEqual(atPosition(r, 50), { start: 1983, end: 2000, observed: 'collision', control: 'retained' })
  assert.throws(() => atPosition(r, -1), RangeError)
})
test('two identical tool messages need not imply the same full provider body', () => {
  const same = { a: 'exit 1', b: 'exit 1', equal: true }
  const x = { next: { ...same, bodyEqual: false }, saved: same, resume: { ...same, bodyEqual: true } }
  const rows = shimStatus(x)
  assert.deepEqual(
    rows.map((x) => x.bodyEqual),
    [false, null, true],
  )
  assert.equal(rows[0].status, 'collision')
  assert.throws(
    () => shimStatus({ ...x, next: { ...same, b: 'different', bodyEqual: true } }),
    /Inconsistent/,
  )
})
