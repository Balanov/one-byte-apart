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
export async function probeShim(binary) {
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
