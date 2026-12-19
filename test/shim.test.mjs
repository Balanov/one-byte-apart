import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { probeShim } from '../lib/shim.mjs'

const error = 'Error: command failed: exit status 1'
const stdout = { a: 'expected 42, got 0', b: 'expected 42, got 7', equal: false }

function checkPair(result, before) {
  assert.deepEqual(result.stdout, stdout)
  assert.equal(result.initial.bodyEqual, true)
  assert.deepEqual(result.systemPresent, { initial: true, next: true, saved: false, resume: false })
  for (const stage of ['next', 'saved', 'resume']) {
    const pair = result[stage]
    assert.equal(pair.a, before ? error : stdout.a + '\n' + error, stage)
    assert.equal(pair.b, before ? error : stdout.b + '\n' + error, stage)
    assert.equal(pair.equal, before, stage)
    assert.equal(stage === 'saved' ? pair.fileEqual : pair.bodyEqual, before, stage)
    assert.equal(pair.byteDifferences, before ? 0 : 1, stage)
  }
}

test('the recorded CLI runs distinguish stdout, tool text, full requests and JSONL', async () => {
  const report = JSON.parse(await readFile(new URL('../results/shim.json', import.meta.url), 'utf8'))
  assert.equal(report.before.revision, '22b485fe5ac516f8d1ae44de2edeb77e907cfe9e')
  assert.equal(report.after.revision, '2df6eb550fd80773e8ec1b3ecff1d80f30a84372')
  checkPair(report.before, true)
  checkPair(report.after, false)
  assert.doesNotMatch(
    JSON.stringify(report),
    /127\.0\.0\.1|You are Shim|[A-Z]:\\|\/Users\/|\/home\/|api_key/i,
  )
})

test('a missing local executable cannot count as an equal pair', async () => {
  await assert.rejects(probeShim('./no-such-shim-binary'), /ENOENT|not found/)
})

test('the build script refuses unknown options before using git', () => {
  assert.throws(
    () =>
      execFileSync(process.execPath, ['scripts/reproduce-shim.mjs', '--unknown'], {
        cwd: new URL('..', import.meta.url),
        env: { PATH: '' },
        stdio: 'pipe',
        timeout: 5000,
      }),
    /Usage:/,
  )
})

// Opt in with paths to trusted, locally built binaries. No fetch/build during tests.
test(
  'a shell unable to run Node must not produce a false collision',
  { skip: !process.env.SHIM_BEFORE },
  async (t) => {
    const original = process.execPath
    t.after(() => {
      process.execPath = original
    })
    // Only the injected PATH for shim changes; the already-running test process is unaffected.
    process.execPath = original + '.missing/node'
    await assert.rejects(probeShim(process.env.SHIM_BEFORE), /command execution proof/)
  },
)

for (const tag of ['before', 'after']) {
  const binary = process.env['SHIM_' + tag.toUpperCase()]
  test('real shim: ' + tag, { skip: !binary }, async () => {
    checkPair(await probeShim(binary), tag === 'before')
  })
}
