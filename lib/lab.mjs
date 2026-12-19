import { messageToText } from './recent-text.mjs'

// No randomness, filesystem or browser APIs. The web demo and CLI run this same code.
export const signals = ['expected 42, got 0', 'expected 42, got 7']
export const points = (text) => Array.from(text).length
const bytes = (text) => new TextEncoder().encode(text).length

export function sample(padding, pair = signals, suffix = 0) {
  for (const n of [padding, suffix]) {
    if (!Number.isInteger(n) || n < 0 || n > 100_000) throw new RangeError('Expected 0…100000 characters')
  }
  return pair.map((s) => '.'.repeat(padding) + s + '.'.repeat(suffix))
}

// A completed text tool result. Arguments are identical across both histories.
export function fragment(text) {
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
export function tailWindow(text) {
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
export function intactPair(output, needles = signals) {
  return output.every((s, i) => hasSignal(s, needles[i]) && !hasSignal(s, needles[1 - i]))
}

export function trial(input, observe, needles = signals) {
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
export function measure(observe, max = 1300) {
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
export function fixtures() {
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
export function study(observe) {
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
