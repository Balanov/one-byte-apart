# One Byte Apart · Tool output truncation in AI coding agents

**By [Anton Balanov](https://github.com/Balanov).** [See the one-byte boundary](https://balanov.github.io/one-byte-apart/?byte=1&p=25) · [Compare the two blind spots](https://balanov.github.io/one-byte-apart/?byte=0&p=50#map)

**Two different test failures. One identical request body.**

A tiny regression test for the code between a tool and a model. Feed the same command two different outcomes, then compare what the agent actually sends or saves. No LLM judge. No API key. No npm dependencies.

[**Try the interactive demo**](https://balanov.github.io/one-byte-apart/) · [Offline HTML](index.html) · [Single-file CLI](standalone/oba.mjs) · [OpenCode data](results/opencode.json) · [shim data](results/shim.json) · [Citation](CITATION.cff)

```sh
node oba.mjs
```

Use Node.js 22.18+ at the project root, or download just **[standalone/oba.mjs](standalone/oba.mjs)**. The default command works offline. Open [index.html](index.html) in a browser and press **Add one byte** for the visual version. The page runs the same renderer locally. It also contains a downloadable CLI.

![The same score hides different failures: OpenCode retains the prefix, while an illustrative split keeps the beginning and the end.](site/blind-spots.svg)

In this 51-position diagnostic sweep both renderers preserve **32/51** signals. Switching from the upper row to the lower one fixes 16 positions and breaks 16 others. A CI check based on the total would miss every regression.

**Reproduced it locally?** [Report your run](https://github.com/Balanov/one-byte-apart/issues/new?title=Reproduction%20report%3A%20&body=Please%20describe%20a%20real%20local%20run.%20Do%20not%20post%20private%20logs%2C%20paths%20or%20tokens.%0A%0A-%20OS%20and%20Node.js%20version%3A%0A-%20CLI%20version%20or%20commit%3A%0A-%20Command%20or%20adapter%3A%0A-%20First%20collision%20and%20positions%20retained%3A%0A-%20Unexpected%20result%20or%20public%20CI%20link%20%28optional%29%3A%0A-%20Where%20you%20found%20this%20%28optional%29%3A) with the OS, Node version, command and observed outcome. Submissions are public and voluntary. Do not attach private logs, paths or credentials. If this caught a regression in your project, a public test or CI link is especially useful.

## Two experiments, different claims

### 1 · A real CLI round trip

We ran two pinned builds of [Balanov/shim](https://github.com/Balanov/shim/pull/1) on either side of an existing fix. A local HTTP fixture asks the CLI to run `node check.cjs`. The command exits 1 after writing either `expected 42, got 0` or `expected 42, got 7`. Same prompt, command, tool-call ID and absolute workspace path. A side file confirms that the command really wrote its diagnostic and exited 1. The initial request bodies must be identical or the probe refuses the run.

| Compared bytes, A vs B | [Before · 22b485f](https://github.com/Balanov/shim/commit/22b485fe5ac516f8d1ae44de2edeb77e907cfe9e) | [After · 2df6eb5](https://github.com/Balanov/shim/commit/2df6eb550fd80773e8ec1b3ecff1d80f30a84372) |
| --- | ---: | ---: |
| Next request JSON body | identical | 1 byte differs |
| Saved JSONL file, before resume | identical | 1 byte differs |
| First JSON body after resume | identical | 1 byte differs |

Before the fix, both tool messages contained only `Error: command failed: exit status 1`. After it, each included the original diagnostic. We compare bytes **within** each build, not across builds. HTTP headers are not part of this comparison. No provider-side processing or model behavior is measured. This is a regression fixture for [a fix contributed by Zenty-Me](https://github.com/Balanov/shim/pull/1), not a claim about current shim.

```sh
# Optional, online: Git + Go 1.25+ + Node. Fetch and build both pinned revisions.
node scripts/reproduce-shim.mjs

# Optional: probe a trusted, compatible local shim executable instead.
node oba.mjs shim ./path/to/shim --check
```

The recorded run used Windows x64, Node 26.15.1 and Go 1.27.5. The [report](results/shim.json) stores synthetic messages, equality flags and differing-byte counts, not system prompts, paths or request bodies. The system prompt was absent on resume in **both** historical builds, separately addressed in [PR #5](https://github.com/Balanov/shim/pull/5). That is not counted as a digit loss. The probe starts an isolated working directory and a local server on 127.0.0.1; this is not an OS sandbox. Supply only binaries and adapters you trust.

### 2 · A one-byte boundary in OpenCode

The offline test runs the actual [OpenCode recent-history renderer](https://github.com/anomalyco/opencode/blob/70c69f06f9d7ae3103d923898d926d88f3c97f4d/packages/core/src/session/recent-text.ts#L72-L85). It feeds a completed text result into `messageToText`, not a recreation of its truncation rule. The [vendored TypeScript](vendor/opencode/recent-text.ts) is identical in the pinned [second revision](https://github.com/anomalyco/opencode/blob/a448ad5c1c124f63b3395a2099a9f19269282247/packages/core/src/session/recent-text.ts). Only type syntax and the module's self re-export are removed for the [runtime copy](lib/recent-text.mjs).

| Common ASCII prefix | Input size | Retained A | Retained B |
| ---: | ---: | --- | --- |
| 1,232 dots | 1,250 B | `expected 42, got 0` | `expected 42, got 7` |
| 1,233 dots | 1,251 B | `expected 42, got ⏎[truncated]` | `expected 42, got ⏎[truncated]` |

The first collision **in this family** occurs at 1,251 ASCII bytes. We tried every prefix from 0 to 1,300: 1,233 retained pairs and 68 collisions. The renderer counts Unicode code points, not bytes. The emoji control keeps the last digit at 4,946 UTF-8 bytes. These are constructed cases, not a real-world prevalence estimate.

**Scope:** this is a fragment of recent history after compaction, not an end-to-end OpenCode request. A summary, another message, a file or a later tool call could still supply the lost fact. We do not test recovery or model accuracy. The observed boundary is not proof of a product bug. See also [OpenCode #69519](https://github.com/anomalyco/opencode/issues/69519).

## Test your own renderer

Supply a trusted local ESM file whose default export is a deterministic, synchronous function from string to string. For example, [examples/identity.mjs](examples/identity.mjs):

```js
export default function observe(text) { return text }
```

```sh
node oba.mjs scan --adapter examples/identity.mjs --check
node oba.mjs scan --json
node oba.mjs scan --baseline results/opencode.json
# This intentionally exits 1 even though the aggregate stays at 32/51:
node oba.mjs scan --adapter examples/ends.mjs --baseline results/opencode.json
```

Use a prior CLI JSON report as a baseline, not the demo export. Keep the reference from the base branch in CI. The control in [examples/ends.mjs](examples/ends.mjs) is an illustrative first-625/last-625 policy, **not** an OpenCode setting. The budget excludes markers and wrappers. The comparison flags 16 position probes and one separately named middle fixture. They are 17 checks, not 17 independent experiments.

- **Descriptive mode** exits 0 when measurement completes. **--check** exits 1 for any collision or altered signal. **--baseline** exits 1 only for previously retained probes that no longer retain the signal. Use one gate at a time. Invalid inputs and probe errors exit 2.
- **Collision** means equal strings for different inputs. **Retained** means each full diagnostic appears only in its corresponding output. **Altered** means the strings differ, but the exact evidence does not survive exclusively. This is intentionally stricter than semantic equivalence.
- **Location sweep:** 51 offsets, `round(i × 1982 / 50)` for `i = 0…50`, inside a 2,000-byte ASCII input. Reports use zero-based prefix lengths; the demo labels one-based byte spans. Each input is observed twice. Obvious instability is rejected, not scored.
- **Fixtures:** short, boundary, one extra byte, Unicode, a synthetic file pointer and three fixed positions. The pointer case tests the text, not the existence or readability of any file. The CLI writes the first colliding suffix pair into the report. Treat custom adapter output as potentially private.

## Reproduce and contribute

```sh
npm test                     # offline, plus optional local binary tests
npm run verify               # check built artifacts and source digest
npm run build                # regenerate HTML, single-file CLI, chart and scan
node scripts/upstream.mjs --online   # optional: compare both GitHub sources
```

Set `SHIM_BEFORE` and `SHIM_AFTER` to trusted local builds of the exact commits above for the three opt-in integration checks. Use `node scripts/reproduce-shim.mjs --write` only to refresh the historical recording, then rebuild. The compiler check uses Node’s built-in type stripper, which may emit an experimental warning.

**Bring a counterexample.** The most useful contribution is a pair of synthetic outputs, the named observation surface, exact revision and a failing-before/passing-after command. Include how the distinction could be recovered. No private traces or credentials. A new adapter is welcome; a leaderboard without an observation boundary is not.

Related work: [Context Is a Pipeline, Not a Window](https://arxiv.org/abs/2610.36114), [Compact-Bench](https://arxiv.org/abs/2610.31710), [Chaos Monkey for Coding Agents](https://github.com/davila7/chaos-monkey-coding-agents). This tool isolates paired string preservation, rather than measuring downstream task performance.

[Anton Balanov](https://github.com/Balanov/) · [MIT](LICENSE). OpenCode [MIT](vendor/opencode/LICENSE). Outfit and JetBrains Mono, Latin variable fonts from Fontsource 5.3.1, under [OFL](site/fonts/outfit.OFL) [1.1](site/fonts/jetbrains-mono.OFL). For research, cite [the software](CITATION.cff), the source revision, observation surface and tested input family.
