import { study, trial, sample, fragment, tailWindow, signals, intactPair } from './lab.mjs'

export const upstream = {
  id: 'opencode-recent',
  surface: 'OpenCode · recent-history fragment, completed tool',
  revision: '70c69f06f9d7ae3103d923898d926d88f3c97f4d',
  matchingRevision: 'a448ad5c1c124f63b3395a2099a9f19269282247',
  file: 'packages/core/src/session/recent-text.ts',
  sha256: '2a5f07f75572641bef8d67feb5a263f0ad44e3c7f919f69f8852413a1b67dea6',
}
export const totalKept = (report) => report.positions.filter((p) => p.status === 'retained').length
export const fails = (report) =>
  report.boundary.counts.retained !== report.boundary.probes ||
  totalKept(report) !== report.positions.length ||
  report.cases.some((c) => c.status !== 'retained')

export function makeReport(observe = fragment) {
  const isDefault = observe === fragment
  const result = study(observe)
  const n = result.boundary.firstCollision
  const input = n === null ? null : sample(n)
  const example = input && trial(input, observe)
  if (example && example.status !== 'collision') throw new Error('First counterexample was not reproducible')
  return {
    schema: 'one-byte-apart/1',
    subject: isDefault ? upstream : { id: 'custom', surface: 'local adapter return value' },
    scope: 'String equality only. Not a full model request, inference test or recovery check.',
    protocol: {
      signals,
      padding: '.',
      counts: 'Unicode code points; ASCII in boundary and position scans',
      positions: '51 placements in 2000 ASCII bytes; start at round(i * 1982 / 50), i=0..50',
      collision: 'equal strings for different inputs',
      retained: 'each complete signal appears only in its own output',
      altered: 'different outputs without two exclusive intact signals',
    },
    ...result,
    counterexample: input ? { padding: n, input, output: example.output } : null,
    comparison: isDefault
      ? {
          id: 'illustrative-split',
          surface: 'first and last 625 code points, excluding marker',
          ...study(tailWindow),
        }
      : null,
  }
}

// Preserve the identity of every challenge; equal totals can hide different losses.
function observations(r) {
  const out = new Map()
  function add(id, status) {
    if (out.has(id) || !['retained', 'collision', 'altered'].includes(status))
      throw new Error('Invalid observation')
    out.set(id, status)
  }
  if (
    r.schema !== 'one-byte-apart/1' ||
    r.protocol?.padding !== '.' ||
    JSON.stringify(r.protocol?.signals) !== JSON.stringify(signals) ||
    r.boundary?.probes !== 1301
  ) {
    throw new Error('Incompatible scan report')
  }
  let cursor = 0,
    first = null
  const totals = { retained: 0, collision: 0, altered: 0 }
  for (const { from, to, status } of r.boundary.spans) {
    if (from !== cursor || !Number.isInteger(to) || to < from || to >= 1301)
      throw new Error('Invalid boundary span')
    for (; cursor <= to; cursor++) add('padding:' + cursor, status)
    totals[status] += to - from + 1
    if (status === 'collision' && first === null) first = from
  }
  if (cursor !== 1301) throw new Error('Incomplete sweep')
  if (
    first !== r.boundary.firstCollision ||
    Object.keys(totals).some((k) => r.boundary.counts?.[k] !== totals[k])
  ) {
    throw new Error('Inconsistent sweep totals or first collision')
  }
  for (const row of r.cases) add('case:' + row.id, row.status)
  for (const row of r.positions) add('position:' + row.prefix, row.status)
  return out
}

export function regressions(before, after) {
  const reference = observations(before),
    candidate = observations(after)
  if (reference.size !== candidate.size || [...candidate.keys()].some((id) => !reference.has(id))) {
    throw new Error('Reports have different challenge sets')
  }
  return [...reference]
    .filter(([id, state]) => state === 'retained' && candidate.get(id) !== 'retained')
    .map(([id]) => id)
}

export function describe(r) {
  const { firstCollision: n, counts, probes } = r.boundary
  const lines = [
    'ONE BYTE APART   /   ' + r.subject.surface,
    '',
    '  Sweep            ' +
      probes +
      ' pairs · ' +
      counts.retained +
      ' retained · ' +
      counts.collision +
      ' identical · ' +
      counts.altered +
      ' altered',
    '  First collision  ' +
      (n === null
        ? 'none in suffix sweep'
        : n + signals[0].length + ' ASCII bytes (' + n + ' padding + 18 diagnostic)'),
  ]
  if (n !== null) {
    lines.push(
      '  Inputs           ' + signals.join('   /   '),
      '  Both end in      ' + JSON.stringify(r.counterexample.output[0].slice(-34)),
    )
  }
  lines.push('', '  Location scan    first byte                             last byte')
  for (const [label, s] of [
    ['Observed', r],
    ['Split control', r.comparison],
  ]) {
    if (!s) continue
    const map = s.positions.map((p) => ({ retained: '+', collision: '.', altered: '?' })[p.status]).join('')
    lines.push('  ' + label.padEnd(17) + map + '   ' + totalKept(s) + '/51')
  }
  lines.push('                   + retained   . identical   ? altered', '', r.scope)
  return lines.join('\n')
}

export function shimStatus(observation) {
  return ['next', 'saved', 'resume'].map((stage) => {
    const record = observation[stage]
    if (
      !record ||
      typeof record.a !== 'string' ||
      typeof record.b !== 'string' ||
      record.equal !== (record.a === record.b) ||
      (stage !== 'saved' && (typeof record.bodyEqual !== 'boolean' || (record.bodyEqual && !record.equal)))
    ) {
      throw new Error('Inconsistent shim observation for ' + stage)
    }
    const intact = intactPair([record.a, record.b])
    return {
      stage,
      status: record.equal ? 'collision' : intact ? 'retained' : 'altered',
      bodyEqual: record.bodyEqual ?? null,
    }
  })
}
