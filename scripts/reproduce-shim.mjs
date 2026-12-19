import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { probeShim } from '../lib/shim.mjs'

const revisions = {
  before: '22b485fe5ac516f8d1ae44de2edeb77e907cfe9e',
  after: '2df6eb550fd80773e8ec1b3ecff1d80f30a84372',
}

function verify(result, before) {
  const error = 'Error: command failed: exit status 1'
  const a = 'expected 42, got 0'
  const b = 'expected 42, got 7'
  assert.deepEqual(result.stdout, { a, b, equal: false })
  assert.equal(result.initial.bodyEqual, true)
  assert.deepEqual(result.systemPresent, { initial: true, next: true, saved: false, resume: false })
  for (const stage of ['next', 'saved', 'resume']) {
    const pair = result[stage]
    assert.equal(pair.a, before ? error : a + '\n' + error, stage)
    assert.equal(pair.b, before ? error : b + '\n' + error, stage)
    assert.equal(pair.equal, before, stage)
    assert.equal(stage === 'saved' ? pair.fileEqual : pair.bodyEqual, before, stage)
    assert.equal(pair.byteDifferences, before ? 0 : 1, stage)
  }
}

async function reproduce(work) {
  const cwd = join(work, 'src')
  await mkdir(cwd)
  // Ignore user git credentials/config, Go settings, parent workspaces and module proxies.
  // These revisions have no dependencies beyond the local Go standard library.
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    HOME: work,
    USERPROFILE: work,
    XDG_CONFIG_HOME: work,
    XDG_CACHE_HOME: work,
    APPDATA: work,
    LOCALAPPDATA: work,
    TMPDIR: work,
    TEMP: work,
    TMP: work,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(work, 'gitconfig'),
    GIT_TERMINAL_PROMPT: '0',
    GIT_ALLOW_PROTOCOL: 'https',
    GOTOOLCHAIN: 'local',
    GOENV: 'off',
    GOWORK: 'off',
    GOPROXY: 'off',
    GOSUMDB: 'off',
    CGO_ENABLED: '0',
    GOPATH: join(work, 'gopath'),
    GOCACHE: join(work, 'cache'),
    GOTMPDIR: work,
    GOTELEMETRY: 'off',
  }
  function run(command, ...args) {
    return execFileSync(command, args, {
      cwd,
      env,
      timeout: 180_000,
      windowsHide: true,
      stdio: 'pipe',
      encoding: 'utf8',
    }).trim()
  }
  run('git', 'init', '--quiet', '--template=')
  run(
    'git',
    '-c',
    'fetch.fsckObjects=true',
    'fetch',
    '--depth=1',
    '--no-tags',
    '--no-recurse-submodules',
    'https://github.com/Balanov/shim.git',
    ...Object.values(revisions),
  )
  const report = {}
  for (const [tag, revision] of Object.entries(revisions)) {
    run('git', 'checkout', '--quiet', '--detach', revision)
    assert.equal(run('git', 'rev-parse', '--verify', 'HEAD^{commit}'), revision)
    assert.equal(run('git', 'status', '--porcelain', '--untracked-files=all'), '', 'dirty shim sources')
    const binary = join(work, tag + (process.platform === 'win32' ? '.exe' : ''))
    run('go', 'build', '-trimpath', '-mod=readonly', '-buildvcs=false', '-o', binary, './cmd/shim')
    const result = await probeShim(binary)
    verify(result, tag === 'before')
    report[tag] = { revision, ...result }
  }
  return report
}

const args = process.argv.slice(2)
if (args.length > 1 || (args.length && args[0] !== '--write')) {
  console.error('Usage: node scripts/reproduce-shim.mjs [--write]')
  process.exitCode = 2
} else {
  process.chdir(resolve(import.meta.dirname, '..'))
  const work = await mkdtemp(join(process.cwd(), '.shim-build-'))
  try {
    const json = JSON.stringify(await reproduce(work), null, 2) + '\n'
    if (args[0] === '--write') {
      await mkdir('results', { recursive: true })
      await writeFile('results/shim.json', json)
    } else {
      process.stdout.write(json)
    }
  } finally {
    await rm(work, { recursive: true, force: true, maxRetries: 3 })
  }
}
