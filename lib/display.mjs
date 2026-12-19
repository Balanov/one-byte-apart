import { sample, trial, fragment } from './lab.mjs'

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
