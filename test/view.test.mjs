import test from 'node:test'
import assert from 'node:assert/strict'
import { shimStatus, makeReport } from '../lib/report.mjs'
import { readout, atPosition } from '../lib/display.mjs'
import * as view from '../lib/display.mjs'
import { readFile } from 'node:fs/promises'

test('permalinks replay both byte states at every measured position, including zero', () => {
  for (const extra of [false, true]) {
    for (let index = 0; index <= 50; index++) {
      const link = new URL(view.resultURL(extra, index, 'map'))
      assert.equal(link.origin + link.pathname, 'https://balanov.github.io/one-byte-apart/')
      assert.equal(link.hash, '#map')
      assert.deepEqual(view.experimentState(link.search), { extra, index })
    }
  }
})
test('shared state ignores untrusted parameters and never includes a local path or log', () => {
  for (const raw of ['?p=-1', '?p=51', '?p=1.5', '?p=1e1', '?p=0x1', '?p=foo', '?p=', '?byte=2']) {
    assert.deepEqual(view.experimentState(raw), { extra: false, index: 25 })
  }
  const value = view.experimentState('?byte=1&p=0&log=PRIVATE&ref=secret')
  assert.equal(view.resultURL(value.extra, value.index, 'top'), 'https://balanov.github.io/one-byte-apart/?byte=1&p=0')
})
test('the static page connects the author, source and one canonical URL without a tracker', async () => {
  const html = await readFile(new URL('../index.html',import.meta.url),'utf8')
  const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(json, 'No SoftwareApplication metadata')
  const info = JSON.parse(json[1])
  assert.equal(info.author.name, 'Anton Balanov')
  assert.equal(info.author.url, 'https://github.com/Balanov/')
  assert.equal(info.url, 'https://balanov.github.io/one-byte-apart/')
  assert.ok(html.includes('<link rel="canonical" href="' + info.url + '">'))
  assert.ok(html.includes('property="og:image" content="https://opengraph.githubassets.com/'))
  assert.ok(html.includes('https://github.com/Balanov/one-byte-apart/issues/new?'))
  assert.ok(html.includes('id="share-result"') && html.includes('id="share-map"'))
})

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
