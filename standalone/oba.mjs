#!/usr/bin/env node
/*
MIT License

Copyright (c) 2026 Anton Balanov

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

MIT License

Copyright (c) 2025 opencode

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
// Generated from vendor/opencode/recent-text.ts. MIT (c) 2025 opencode. See vendor/opencode/LICENSE.
const TOOL_OUTPUT_MAX_CHARS = 1_250

/**
 * The text of the messages a summary compaction kept verbatim. History rebuilds it from `metadata.keepID`;
 * compactions written before that reference carry the text they stored.
 */
const kept = (message                                    ) =>
  typeof message.metadata?.recent === "string" ? message.metadata.recent : ""

/** One message as the recent, verbatim part of a summary shows it. Empty for messages that part leaves out. */
const messageToText = (message                                          )         => {
  switch (message.type) {
    // Earlier summaries and instruction updates are handled outside the recent part.
    case "compaction":
    case "system":
      return ""

    case "user": {
      const skills =
        message.skills?.flatMap((skill) =>
          skill.text === undefined ? [] : [`[Skill activated: ${skill.name}]\n${skill.text}`],
        ) ?? []
      const files =
        message.files?.map((file) => {
          const name = file.name ?? (file.source.type === "uri" ? file.source.uri : "inline attachment")
          return `[Attached ${file.mime}: ${name}]`
        }) ?? []
      return [...skills, `[User]: ${message.text}`, ...files].join("\n")
    }

    case "location-switched":
      return `[User]: The working directory has been changed to ${message.location.directory}.`

    case "assistant":
      return message.content
        .flatMap((part) => {
          if (part.type === "text") return [`[Assistant]: ${part.text}`]
          // Providers return summaries of the real reasoning, and written out as text it can read like an attempt to
          // extract the model's thinking.
          if (part.type === "reasoning") return []

          const input = typeof part.state.input === "string" ? part.state.input : JSON.stringify(part.state.input)
          const call = `[Assistant tool call]: ${part.name}(${input})`
          if (part.state.status === "completed") {
            return [call, `[Tool result]: ${truncateToolOutput(serializeToolContent(part.state.content))}`]
          }
          if (part.state.status === "error") return [call, `[Tool error]: ${part.state.error.message}`]
          return [call]
        })
        .join("\n")

    case "synthetic":
      return `[Synthetic context]: ${message.text}`

    case "skill":
      return `[Skill activated: ${message.name}]\n${message.text}`

    case "shell":
      if (message.metadata?.background === true) return ""
      return `[Shell]: ${message.command}\n${truncateToolOutput(message.output?.output ?? "")}`

    default:
      return ""
  }
}

const truncateToolOutput = (value        ) => {
  if (value.length <= TOOL_OUTPUT_MAX_CHARS) return value

  // Count code points so a surrogate pair is never split.
  let end = 0
  let kept = 0
  for (const char of value) {
    if (kept === TOOL_OUTPUT_MAX_CHARS) break
    end += char.length
    kept++
  }
  if (end === value.length) return value
  return `${value.slice(0, end)}\n[truncated]`
}

const serializeToolContent = (content                                                                     ) =>
  content
    .map((item) => {
      if (item.type === "text") return item.text
      return `[Attached ${item.mime}${item.name === undefined ? "" : `: ${item.name}`}]`
    })
    .join("\n")


// No randomness, filesystem or browser APIs. The web demo and CLI run this same code.
const signals = ['expected 42, got 0', 'expected 42, got 7']
const points = (text) => Array.from(text).length
const bytes = (text) => new TextEncoder().encode(text).length

function sample(padding, pair = signals, suffix = 0) {
  for (const n of [padding, suffix]) {
    if (!Number.isInteger(n) || n < 0 || n > 100_000) throw new RangeError('Expected 0…100000 characters')
  }
  return pair.map((s) => '.'.repeat(padding) + s + '.'.repeat(suffix))
}

// A completed text tool result. Arguments are identical across both histories.
function fragment(text) {
  return messageToText({
    type: 'assistant',
    content: [
      {
        type: 'tool',
        name: 'check',
        state: { status: 'completed', input: {}, content: [{ type: 'text', text }] },
      },
    ],
  })
}

// A counterfactual, NOT an OpenCode option. Same 1,250 code-point payload budget.
function tailWindow(text) {
  const chars = Array.from(text)
  if (chars.length <= 1250) return text
  return chars.slice(0, 625).join('') + '\n[truncated]\n' + chars.slice(-625).join('')
}

// Compare a complete value, not a substring of a longer number or filename.
function hasSignal(text, needle) {
  let at = text.indexOf(needle)
  while (at !== -1) {
    const rest = text.slice(at + needle.length, at + needle.length + 4)
    const attached = /[\p{L}\p{N}_]/u.test(text[at - 1] ?? '') || /^[\p{L}\p{N}_]/u.test(rest)
    const extended = signals.includes(needle) ? /^[.,]\p{N}/u.test(rest) : /^[-./\\]/.test(rest)
    if (!attached && !extended) return true
    at = text.indexOf(needle, at + 1)
  }
  return false
}
function intactPair(output, needles = signals) {
  return output.every((s, i) => hasSignal(s, needles[i]) && !hasSignal(s, needles[1 - i]))
}

function trial(input, observe, needles = signals) {
  if (input.length !== 2 || input[0] === input[1]) throw new Error('Use two different inputs')
  const output = input.map((s) => observe(s))
  for (let i = 0; i < 2; i++) {
    if (typeof output[i] !== 'string') throw new TypeError('Adapter must return a string synchronously')
    if (observe(input[i]) !== output[i])
      throw new Error('Adapter is unstable: repeated input returned different output')
  }
  // Mere inequality could be caused by IDs or reformatting, not the survival of a diagnostic.
  const intact = intactPair(output, needles)
  const status = output[0] === output[1] ? 'collision' : intact ? 'retained' : 'altered'
  return { status, output }
}

// Exhaustive, not binary search: a policy can lose then recover a signal.
function measure(observe, max = 1300) {
  if (!Number.isInteger(max) || max < 0 || max > 10000) throw new RangeError('Scan limit out of range')
  const counts = { retained: 0, collision: 0, altered: 0 }
  let firstCollision = null
  const spans = []
  for (let n = 0; n <= max; n++) {
    const { status } = trial(sample(n), observe)
    counts[status]++
    if (status === 'collision' && firstCollision === null) firstCollision = n
    if (spans.at(-1)?.status === status) spans.at(-1).to = n
    else spans.push({ from: n, to: n, status })
  }
  return { probes: max + 1, counts, firstCollision, spans }
}

// Inputs are generated from the public definitions, not from anyone's chat history.
function fixtures() {
  const pointer = ['full output saved to trace-A', 'full output saved to trace-B']
  return [
    ['short', sample(0)],
    ['edge', sample(1232)],
    ['one-more', sample(1233)],
    ['emoji', signals.map((t) => '🙂'.repeat(1232) + t)],
    ['pointer', sample(1290, pointer), pointer],
    ['early', sample(0, signals, 1982)],
    ['middle', sample(991, signals, 991)],
    ['late', sample(1982)],
  ]
}
function study(observe) {
  const boundary = measure(observe)
  const cases = fixtures().map(([id, pair, needles]) => {
    const { status, output } = trial(pair, observe, needles)
    return {
      id,
      codePoints: points(pair[0]),
      inputBytes: bytes(pair[0]),
      status,
      outputBytes: output.map(bytes),
      ends: output.map((s) => Array.from(s).slice(-48).join('')),
    }
  })
  const positions = Array.from({ length: 51 }, (_, i) => {
    const prefix = Math.round((1982 * i) / 50)
    const { status } = trial(sample(prefix, signals, 1982 - prefix), observe)
    return { prefix, status }
  })
  return { boundary, cases, positions }
}


const upstream = {
  id: 'opencode-recent',
  surface: 'OpenCode · recent-history fragment, completed tool',
  revision: '70c69f06f9d7ae3103d923898d926d88f3c97f4d',
  matchingRevision: 'a448ad5c1c124f63b3395a2099a9f19269282247',
  file: 'packages/core/src/session/recent-text.ts',
  sha256: '2a5f07f75572641bef8d67feb5a263f0ad44e3c7f919f69f8852413a1b67dea6',
}
const totalKept = (report) => report.positions.filter((p) => p.status === 'retained').length
const fails = (report) =>
  report.boundary.counts.retained !== report.boundary.probes ||
  totalKept(report) !== report.positions.length ||
  report.cases.some((c) => c.status !== 'retained')

function makeReport(observe = fragment) {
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

function regressions(before, after) {
  const reference = observations(before),
    candidate = observations(after)
  if (reference.size !== candidate.size || [...candidate.keys()].some((id) => !reference.has(id))) {
    throw new Error('Reports have different challenge sets')
  }
  return [...reference]
    .filter(([id, state]) => state === 'retained' && candidate.get(id) !== 'retained')
    .map(([id]) => id)
}

function describe(r) {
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

function shimStatus(observation) {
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

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { access, constants, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'

const model = 'local-check'
const prompt = 'Run the check.'
const tool = { name: 'shell', arguments: JSON.stringify({ command: 'node check.cjs' }) }
const call = { id: 'check_1', type: 'function', function: tool }
const done = { role: 'assistant', content: 'done' }
const cleanup = { recursive: true, force: true, maxRetries: 3 }

// Record a successful write to fd 1 and the actual exit code, even when shim drops stdout.
const checkScript = `const fs = require('node:fs')
const text = 'expected 42, got ' + fs.readFileSync('actual', 'utf8')
fs.writeFileSync(1, text)
process.on('exit', code => fs.appendFileSync('ran', code + ':' + text))
process.exitCode = 1
`

function check(ok, message) {
  if (!ok) throw new Error('shim: ' + message)
}

function environment(cwd) {
  const env = {
    PATH: dirname(process.execPath),
    HOME: cwd,
    USERPROFILE: cwd,
    XDG_CONFIG_HOME: cwd,
    APPDATA: cwd,
    LOCALAPPDATA: cwd,
    TMP: cwd,
    TEMP: cwd,
    TMPDIR: cwd,
    NODE_V8_COVERAGE: '',
  }
  if (process.platform === 'win32') {
    env.SystemRoot = process.env.SystemRoot
    env.PATH += ';' + join(env.SystemRoot, 'System32')
    env.PATHEXT = '.EXE'
  }
  return env
}

function parse(text) {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('shim: invalid JSON')
  }
}

// Keep the full bytes and system text in memory only. JSONL uses native tool calls,
// whereas OpenAI nests a stringified argument object under call.function.
function inspect(stage, bytes) {
  const saved = stage === 'saved'
  const body = saved ? null : parse(bytes)
  if (!saved) {
    check(
      body.model === model && body.tools?.some((t) => t.function?.name === 'shell'),
      'unexpected model or tools',
    )
  }
  const messages = saved ? bytes.toString('utf8').trimEnd().split('\n').map(parse) : body.messages
  const system = messages[0]?.role === 'system' ? messages.shift().content : null
  const roles = {
    initial: 'user',
    next: 'user assistant tool',
    saved: 'user assistant tool assistant',
    resume: 'user assistant tool assistant user',
  }
  check(messages.map((m) => m.role).join(' ') === roles[stage], stage + ': wrong message sequence')
  const [user, assistant, result, final, again] = messages
  check(user.content === prompt && (!again || again.content === prompt), stage + ': unexpected prompt')
  if (assistant) {
    const calls = assistant.tool_calls
    const c = calls?.[0]
    const fn = saved ? c : c?.function
    check(
      calls?.length === 1 &&
        c.id === call.id &&
        fn?.name === tool.name &&
        (saved ? JSON.stringify(fn.arguments) : fn.arguments) === tool.arguments,
      stage + ': wrong call',
    )
    check(
      result.tool_call_id === call.id && typeof result.content === 'string',
      stage + ': missing tool result',
    )
    check(!final || final.content === done.content, stage + ': wrong assistant reply')
  }
  return { bytes, system, text: result?.content }
}

function localModel() {
  let receive,
    failure,
    busy = false
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 5000 }, async (req, res) => {
    try {
      check(
        !failure &&
          receive &&
          !busy &&
          req.method === 'POST' &&
          req.url === '/v1/chat/completions' &&
          !req.headers.authorization,
        'unexpected HTTP request',
      )
      busy = true
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        check(size <= 1024 * 1024, 'oversized request')
        chunks.push(chunk)
      }
      const message = receive(Buffer.concat(chunks))
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message }] }))
    } catch (err) {
      failure ??= err
      res.writeHead(400).end()
    } finally {
      busy = false
    }
  })

  async function run(binary, cwd, id) {
    const stages = id ? ['resume'] : ['initial', 'next']
    const records = {}
    receive = (bytes) => {
      const stage = stages.shift()
      check(stage, 'extra completion')
      records[stage] = inspect(stage, bytes)
      return stage === 'initial' ? { role: 'assistant', tool_calls: [call] } : done
    }
    const args = [
      '--config',
      join(cwd, 'config.json'),
      '--workspace',
      cwd,
      'run',
      '--max-steps',
      id ? '1' : '2',
    ]
    if (id) args.push('--resume', id)
    else args.push('--yes')
    const child = spawn(binary, [...args, prompt], {
      cwd,
      env: environment(cwd),
      stdio: 'ignore',
      windowsHide: true,
      timeout: 15_000,
      killSignal: 'SIGKILL',
    })
    const [code, signal] = await once(child, 'close')
    receive = null
    if (failure) throw failure
    check(code === 0, 'CLI failed or timed out (' + (signal ?? code) + ')')
    check(!busy && stages.length === 0, 'incomplete exchange')
    return records
  }
  return { server, run }
}

async function runScenario(binary, cwd, endpoint, digit) {
  await mkdir(cwd)
  const config = {
    version: 1,
    default_model: model,
    mcp_servers: {},
    models: [{ name: model, api: 'openai', model, base_url: endpoint.url }],
  }
  await writeFile(join(cwd, 'config.json'), JSON.stringify(config))
  await writeFile(join(cwd, 'check.cjs'), checkScript)
  await writeFile(join(cwd, 'actual'), digit)
  const { initial, next } = await endpoint.run(binary, cwd)
  const sessions = join(cwd, 'sessions')
  const files = await readdir(sessions)
  check(files.length === 1 && /^[a-zA-Z0-9_-]+\.jsonl$/.test(files[0]), 'expected one saved session')
  const saved = inspect('saved', await readFile(join(sessions, files[0])))
  const { resume } = await endpoint.run(binary, cwd, files[0].slice(0, -6))
  const proof = await readFile(join(cwd, 'ran'), 'utf8').catch(() => '')
  check(proof === '1:expected 42, got ' + digit, 'missing or invalid command execution proof')
  const stdout = proof.slice(2)
  const error = 'Error: command failed: exit status 1'
  for (const record of [next, saved, resume]) {
    check(record.text === error || record.text === stdout + '\n' + error, 'unexpected tool output')
  }
  return { stdout, initial, next, saved, resume }
}

function pair(a, b) {
  return { a, b, equal: a === b }
}

function compare(a, b) {
  const systemPresent = {}
  for (const stage of ['initial', 'next', 'saved', 'resume']) {
    check(a[stage].system === b[stage].system, stage + ': system messages differ across trials')
    systemPresent[stage] = a[stage].system !== null
  }
  const initial = { bodyEqual: a.initial.bytes.equals(b.initial.bytes) }
  check(initial.bodyEqual, 'initial request bodies differ')
  function record(stage) {
    const x = a[stage],
      y = b[stage]
    const key = stage === 'saved' ? 'fileEqual' : 'bodyEqual'
    // Positional differences are meaningful only for equal-length byte strings.
    const byteDifferences =
      x.bytes.length === y.bytes.length
        ? x.bytes.reduce((n, byte, i) => (byte === y.bytes[i] ? n : n + 1), 0)
        : null
    return { ...pair(x.text, y.text), [key]: x.bytes.equals(y.bytes), byteDifferences }
  }
  return {
    stdout: pair(a.stdout, b.stdout),
    initial,
    next: record('next'),
    saved: record('saved'),
    resume: record('resume'),
    systemPresent,
  }
}

// Only pass a trusted local executable. A private work directory is not an OS sandbox.
async function probeShim(binary) {
  const exe = resolve(binary)
  await access(exe, constants.X_OK)
  const endpoint = localModel()
  const { server } = endpoint
  const root = await mkdtemp(join(process.cwd(), '.shim-probe-'))
  const cwd = join(root, 'workspace')
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    endpoint.url = 'http://127.0.0.1:' + server.address().port + '/v1'
    const a = await runScenario(exe, cwd, endpoint, '0')
    await rm(cwd, cleanup) // Fresh config, session and proof; identical absolute workspace path.
    const b = await runScenario(exe, cwd, endpoint, '7')
    return compare(a, b)
  } finally {
    if (server.listening) {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
    await rm(root, cleanup)
  }
}

import { pathToFileURL } from 'node:url'

import { parseArgs } from 'node:util'
import { readFile as readBaseline } from 'node:fs/promises'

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
