// Rebuild from a reviewed file, never from executable code fetched at runtime.
import { createHash } from 'node:crypto'
import { stripTypeScriptTypes } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export const revisions = [
  '70c69f06f9d7ae3103d923898d926d88f3c97f4d',
  'a448ad5c1c124f63b3395a2099a9f19269282247',
]
export const checksum = '2a5f07f75572641bef8d67feb5a263f0ad44e3c7f919f69f8852413a1b67dea6'
const path = 'packages/core/src/session/recent-text.ts'
const source = new URL('../vendor/opencode/recent-text.ts', import.meta.url)
const target = new URL('../lib/recent-text.mjs', import.meta.url)
const hash = (data) => createHash('sha256').update(data).digest('hex')

export async function compile() {
  const raw = await readFile(source, 'utf8')
  if (hash(raw) !== checksum)
    throw new Error('Unexpected vendored OpenCode source. Review before rebuilding.')
  // Remove only the barrel re-export of this module under its upstream .js name.
  const stripped = stripTypeScriptTypes(
    raw.replace('export * as SessionRecentText from "./recent-text.js"', ''),
  )
  return (
    '// Generated from vendor/opencode/recent-text.ts. MIT (c) 2025 opencode. See vendor/opencode/LICENSE.\n' +
    stripped
      .trim()
      .split('\n')
      .map((s) => s.trimEnd())
      .join('\n') +
    '\n'
  )
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const js = await compile()
  if (process.argv.includes('--online')) {
    for (const sha of revisions) {
      const r = await fetch('https://raw.githubusercontent.com/anomalyco/opencode/' + sha + '/' + path, {
        signal: AbortSignal.timeout(15000),
      })
      if (!r.ok || hash(Buffer.from(await r.arrayBuffer())) !== checksum)
        throw new Error('Could not verify ' + sha)
      console.log('Source matches · ' + sha)
    }
  }
  if (process.argv.includes('--write')) await writeFile(target, js)
  else if ((await readFile(target, 'utf8')) !== js)
    throw new Error('Generated code differs; inspect node version and rebuild with --write')
  console.log('Checked OpenCode source · ' + checksum)
}
