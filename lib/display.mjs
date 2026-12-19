import { sample, trial, fragment } from './lab.mjs'

// Only two synthetic choices can enter a permalink. Never forward the current URL or a user log.
export function experimentState(search) {
  const params = new URLSearchParams(search)
  const value = params.get('p') ?? ''
  const index = /^(?:[0-9]|[1-4][0-9]|50)$/.test(value) ? Number(value) : 25
  return { extra: params.get('byte') === '1', index }
}

export function resultURL(extra, index, section) {
  if (!Number.isInteger(index) || index < 0 || index > 50) throw new RangeError('Unknown position')
  const url = new URL('https://balanov.github.io/one-byte-apart/')
  url.searchParams.set('byte', extra ? '1' : '0')
  url.searchParams.set('p', String(index))
  if (section === 'map') url.hash = 'map'
  return url.href
}

export function readout(extra) {
  const padding = extra ? 1233 : 1232
  const input = sample(padding)
  const { status, output } = trial(input, fragment)
  const digits = output.map((line) => line.match(/expected 42, got ([07])$/)?.[1] ?? '?')
  return {
    size: input[0].length,
    padding,
    input,
    output,
    digits,
    sign: status === 'collision' ? '=' : '≠',
    status,
  }
}

export function atPosition(report, i) {
  const row = report.positions[i]
  if (!row) throw new RangeError('Choose a measured position')
  return {
    start: row.prefix + 1,
    end: row.prefix + 18,
    observed: row.status,
    control: report.comparison.positions[i].status,
  }
}
