#!/usr/bin/env node
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { readFile as readBaseline } from 'node:fs/promises'
import { describe, fails, makeReport, shimStatus, regressions } from './lib/report.mjs'

const help = `One Byte Apart · local paired-output test for coding agents

  node oba.mjs [scan] [--adapter FILE.mjs] [--json] [--check | --baseline REPORT.json]
  node oba.mjs shim PATH_TO_SHIM [--json] [--check]

scan    Run the vendored OpenCode renderer offline. Optional local adapter:
        default export (text: string) => string. Only run code you trust.
shim    Run a trusted local shim binary in an isolated test directory against
        a loopback fixture; no paid model. Do not supply an untrusted binary.
--json  Write the report to stdout, including synthetic data only by default.
--check Exit 1 on any missing or altered signal. Usage/runtime errors exit 2.
--baseline  Scan only. Exit 1 for previously retained signals that are now lost.
            Use a JSON scan (not a browser export) as the reference.
Without a gate, completed measurements exit 0, even when collisions exist.`

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      check: { type: 'boolean' },
      adapter: { type: 'string' },
      baseline: { type: 'string' },
    },
  })
  if (values.help) {
    console.log(help)
    return
  }
  const [action = 'scan', file] = positionals
  let report, summary, missing
  if (action === 'scan' && positionals.length <= 1) {
    let observe
    if (values.adapter !== undefined) {
      if (!values.adapter) throw new Error('Specify an adapter file')
      const mod = await import(pathToFileURL(resolve(values.adapter)))
      if (typeof mod.default !== 'function') throw new Error('Adapter must export a default function')
      observe = mod.default
    }
    report = makeReport(observe)
    summary = describe(report)
    missing = fails(report)
    if (values.baseline !== undefined) {
      if (values.check) throw new Error('Choose either --baseline or --check')
      const data = await readBaseline(values.baseline)
      const raw = data.toString(data[0] === 255 && data[1] === 254 ? 'utf16le' : 'utf8')
      let reference
      try {
        reference = JSON.parse(raw.replace(/^\uFEFF/, ''))
      } catch {
        throw new Error('Cannot parse baseline JSON')
      }
      const lost = regressions(reference, report)
      report.regressions = lost
      summary +=
        '\nNew losses: ' +
        lost.length +
        (lost.length ? ' · ' + lost.slice(0, 8).join(', ') + (lost.length > 8 ? ' …' : '') : '')
      missing = lost.length > 0
    }
  } else if (
    action === 'shim' &&
    file &&
    positionals.length === 2 &&
    values.adapter === undefined &&
    values.baseline === undefined
  ) {
    const { probeShim } = await import('./lib/shim.mjs')
    const measurement = await probeShim(resolve(file))
    const stages = shimStatus(measurement)
    report = { schema: 'one-byte-apart/shim-1', stages, measurement }
    summary = [
      'ONE BYTE APART   /   shim · local provider',
      '',
      ...stages.map(
        (s) =>
          '  ' +
          s.stage.padEnd(10) +
          s.status.padEnd(12) +
          (s.bodyEqual === null
            ? 'raw JSONL files ' + (measurement.saved.fileEqual ? 'equal' : 'different')
            : 'raw JSON bodies ' + (s.bodyEqual ? 'equal' : 'different')),
      ),
    ].join('\n')
    missing = stages.some((s) => s.status !== 'retained')
  } else throw new Error('Invalid arguments. Try node oba.mjs --help')
  console.log(values.json ? JSON.stringify(report, null, 2) : summary)
  if ((values.check || values.baseline !== undefined) && missing) process.exitCode = 1
}
main().catch((err) => {
  console.error('one-byte-apart: ' + (err instanceof Error ? err.message : 'Probe failed'))
  process.exitCode = 2
})
