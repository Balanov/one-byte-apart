// The README figure is regenerated from measured positions; no hard-coded scores.
import { totalKept } from '../lib/report.mjs'
export function chart(report) {
  const rows = [report, report.comparison]
    .map((data, i) => {
      const y = 143 + 83 * i
      const bars = data.positions
        .map(
          ({ status }, j) =>
            '<rect x="' +
            (246 + j * 15) +
            '" y="' +
            y +
            '" width="12" height="44" rx="2" fill="' +
            (status === 'retained' ? '#fff' : 'url(#hatch)') +
            '"/>',
        )
        .join('')
      return (
        '<text x="52" y="' +
        (y + 30) +
        '" font-size="23" font-weight="500">' +
        (i ? 'Split control' : 'OpenCode') +
        '</text>' +
        bars +
        '<text x="1040" y="' +
        (y + 31) +
        '" font-size="23" font-family="monospace">' +
        totalKept(data) +
        '/51</text>'
      )
    })
    .join('\n')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1180" height="365" viewBox="0 0 1180 365" role="img" aria-labelledby="title">' +
    '<title id="title">Two different retention maps, same score. White blocks retain the digit. Hatched blocks lose it.</title>' +
    '<defs><pattern id="hatch" patternUnits="userSpaceOnUse" width="7" height="7"><rect width="7" height="7" fill="#4265d4"/><path d="M-1 1L1 -1 M0 7L7 0 M6 8L8 6" stroke="#829aef" stroke-width="2"/></pattern></defs>' +
    '<rect width="1180" height="365" rx="22" fill="#254bd6"/><g font-family="sans-serif" fill="white">' +
    '<text x="52" y="69" font-size="45" font-weight="700" letter-spacing="-1.5">Same score. Different blind spots.</text>' +
    '<text x="53" y="107" font-size="21" fill="#e1eaff">Move one error through a 2,000-byte log. Each block is a measured position.</text>' +
    rows +
    '<g font-size="17" fill="#e1eaff"><text x="246" y="309">Start</text><text x="626" y="309" text-anchor="middle">Middle</text><text x="1008" y="309" text-anchor="end">End</text></g>' +
    '<rect x="52" y="328" width="14" height="14" rx="2" fill="white"/><text x="75" y="341" font-size="17">Retained</text><rect x="181" y="328" width="14" height="14" rx="2" fill="url(#hatch)"/><text x="204" y="341" font-size="17">Identical</text>' +
    '<text x="1120" y="341" text-anchor="end" font-family="monospace" font-size="16">ONE BYTE APART / FRAGMENT TEST</text></g></svg>\n'
  )
}
