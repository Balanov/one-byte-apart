'use strict'
const byId = (id) => document.getElementById(id)
const renderNumber = (n) => n.toLocaleString('en-US')
const make = (tag, value, style) => {
  const el = document.createElement(tag)
  if (value !== null) el.textContent = value
  if (style) el.className = style
  return el
}
const report = makeReport()
const glyphs = {
  0: ['01110', '11011', '11011', '11011', '11011', '11011', '01110'],
  7: ['11111', '11111', '00011', '00110', '01100', '01100', '01100'],
  '≠': ['00000', '00010', '11111', '00100', '11111', '01000', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '?': ['01110', '11011', '00011', '00110', '00100', '00000', '00100'],
}
const board = byId('digits')
const leds = []
for (let y = 0; y < 14; y++)
  for (let x = 0; x < 51; x++) {
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    dot.setAttribute('cx', 2.5 + x * 10)
    dot.setAttribute('cy', 14.5 + y * 10)
    board.append(dot)
    leds.push({ dot, x, y })
  }
function display(value) {
  const chars = [value.digits[0], value.sign, value.digits[1]]
  for (const { dot, x, y } of leds) {
    const k = Math.floor((x - 4) / 16),
      dx = (x - 4) % 16
    const lit = k >= 0 && k < 3 && dx < 10 && glyphs[chars[k]][Math.floor(y / 2)][Math.floor(dx / 2)] === '1'
    dot.setAttribute('r', lit ? '4.05' : '1.65')
    dot.setAttribute('fill', lit ? (k === 1 ? '#afc8ff' : '#fff') : '#5273e4')
  }
  board.setAttribute(
    'aria-label',
    value.sign === '=' ? 'Both digits are missing. Fragments identical.' : 'Zero and seven remain distinct.',
  )
}
const initialView = experimentState(window.location.search)
let extra = initialView.extra,
  current
function render() {
  current = readout(extra)
  const hit = current.status === 'collision'
  display(current)
  byId('glyph').textContent = extra ? '−' : '+'
  byId('cta').textContent = extra ? 'Remove one byte' : 'Add one byte'
  byId('label').textContent = hit ? 'Identical' : 'Distinct'
  byId('size').textContent = renderNumber(current.size) + ' B each'
  byId('formula').textContent =
    renderNumber(current.padding) + ' padding + 18 diagnostic = ' + renderNumber(current.size) + ' bytes'
  byId('explain').textContent = hit
    ? 'Both digits fell outside the limit. The fragments are identical.'
    : 'The last digit fits exactly. The two fragments differ.'
  current.output.forEach((s, i) => {
    const tail = s.slice(s.lastIndexOf('expected 42'))
    const [line, cut] = tail.split('\n')
    byId(i === 0 ? 'a' : 'b').replaceChildren(
      document.createTextNode(cut ? line : line.slice(0, -1)),
      make('mark', cut || line.slice(-1), cut ? 'lost' : ''),
    )
  })
}
byId('flip').addEventListener('click', () => {
  extra = !extra
  render()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && board.animate)
    board.animate(
      [
        { opacity: 0.32, transform: 'translateY(3px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 280, easing: 'ease-out' },
    )
})
render()

const position = byId('location')
const tracks = [byId('original'), byId('control')]
function setPosition(index) {
  const n = Math.max(0, Math.min(index, 50))
  position.value = String(n)
  const point = atPosition(report, n)
  for (const track of tracks)
    Array.from(track.children).forEach((cell, i) => cell.classList.toggle('current', i === n))
  const label = 'Bytes ' + renderNumber(point.start) + '–' + renderNumber(point.end)
  byId('offset').textContent = label
  position.setAttribute('aria-valuetext', label)
  const verdict = (status) => (status === 'retained' ? 'keeps the digit' : 'loses the digit')
  byId('outcome').textContent =
    'OpenCode ' + verdict(point.observed) + '. The split control ' + verdict(point.control) + '.'
}
tracks.forEach((track, k) => {
  const data = k === 0 ? report : report.comparison
  byId('score' + (k + 1)).textContent = totalKept(data) + '/51'
  data.positions.forEach((p) => track.append(make('i', null, p.status === 'retained' ? 'solid' : 'hatch')))
  function locate(event) {
    const box = track.getBoundingClientRect()
    setPosition(Math.floor((51 * (event.clientX - box.left)) / box.width))
  }
  track.addEventListener('click', locate)
  track.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') locate(e)
  })
})
position.addEventListener('input', () => setPosition(Number(position.value)))
byId('reset').onclick = () => setPosition(25)
setPosition(initialView.index)

for (const [stage, title] of [
  ['next', 'Next request body'],
  ['saved', 'Saved JSONL file'],
  ['resume', 'Request after resume'],
]) {
  const row = make('tr', null)
  row.append(make('td', title))
  for (const build of [recorded.before, recorded.after]) {
    const n = build[stage].byteDifferences
    row.append(
      make(
        'td',
        n === 0
          ? 'Identical'
          : n === 1
            ? '1 byte differs'
            : n === null
              ? 'Length differs'
              : n + ' bytes differ',
        n === 0 ? '' : 'kept',
      ),
    )
  }
  byId('tbody').append(row)
}
for (const [name, build] of [
  ['Before', recorded.before],
  ['After', recorded.after],
]) {
  const p = build.next
  byId('captures').append(
    make('pre', name + ' · ' + build.revision.slice(0, 7) + '\n\nA  ' + p.a + '\n\nB  ' + p.b),
  )
}
const modal = byId('modal')
function openDialog(title, nodes) {
  byId('dialogtitle').textContent = title
  byId('detail').replaceChildren(...nodes)
  modal.showModal()
  modal.scrollTop = 0
}
byId('close').onclick = () => modal.close()

let hideShareNotice
async function copyExperiment(section) {
  const url = resultURL(extra, Number(position.value), section)
  const status = byId('share-status')
  clearTimeout(hideShareNotice)
  status.textContent = ''
  try {
    await navigator.clipboard.writeText(url)
    status.textContent = 'Copied a link to this experiment. No logs included.'
    hideShareNotice = setTimeout(() => { status.textContent = '' }, 3000)
  } catch {
    const field = make('input', null)
    field.setAttribute('aria-label', 'Shareable experiment URL')
    field.readOnly = true
    field.value = url
    openDialog('Copy experiment link', [make('p', 'Use your copy shortcut. This URL contains only the byte setting and position.'), field])
    field.focus()
    field.select()
  }
}
byId('share-result').onclick = () => copyExperiment('top')
byId('share-map').onclick = () => copyExperiment('map')
byId('inspect').onclick = () => {
  const nodes = [
    make(
      'p',
      renderNumber(current.padding) +
        ' identical dots precede each diagnostic. These are the complete synthetic inputs and the two fragments returned by messageToText.',
    ),
  ]
  for (const [stage, pair] of [
    ['Raw input', current.input],
    ['Recent-history fragment', current.output],
  ]) {
    pair.forEach((s, i) =>
      nodes.push(
        make('h3', stage + ' ' + (i ? 'B' : 'A') + ' · ' + renderNumber(s.length) + ' ASCII bytes'),
        make('pre', s),
      ),
    )
  }
  openDialog('Inspect logs', nodes)
}
byId('licenses').onclick = () =>
  openDialog(
    'Licenses',
    Object.entries(licenses).flatMap(([name, text]) => [make('h3', name), make('pre', text)]),
  )
function download(name, type, content) {
  const a = make('a', null)
  const url = URL.createObjectURL(new Blob([content], { type }))
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
byId('export').onclick = () =>
  download(
    'one-byte-apart.json',
    'application/json',
    JSON.stringify({ schema: 'one-byte-apart/browser-1', current, report, shim: recorded }, null, 2) + '\n',
  )
byId('download-cli').onclick = () => download('oba.mjs', 'text/javascript', cliSource)
byId('copycmd').onclick = async () => {
  try {
    await navigator.clipboard.writeText(byId('cmd').textContent)
    byId('copyinfo').textContent = 'Copied.'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(byId('cmd'))
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    byId('copyinfo').textContent = 'Command selected. Use your copy shortcut.'
  }
}
