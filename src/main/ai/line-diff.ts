/**
 * Diff baris sederhana (LCS) untuk kartu izin: cukup untuk file config ratusan baris.
 * File yang lebih besar diringkas saja supaya tidak berat.
 */

const MAX_CELLS = 400_000
const CONTEXT = 2

export function lineDiff(before: string, after: string, maxLines = 120): string {
  const a = before.replace(/\r/g, '').split('\n')
  const b = after.replace(/\r/g, '').split('\n')
  if (before === after) return '(isi sama, tidak ada perubahan)'
  if (a.length * b.length > MAX_CELLS)
    return `(file besar: ${a.length} baris → ${b.length} baris, diganti seluruhnya)`

  // Tabel LCS dari belakang.
  const n = a.length
  const m = b.length
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])

  const ops: { op: ' ' | '-' | '+'; text: string; line: number }[] = []
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      ops.push({ op: ' ', text: a[i], line: j + 1 })
      i++
      j++
    } else if (i < n && (j >= m || lcs[i + 1][j] >= lcs[i][j + 1])) {
      // Baris lama yang dihapus ditampilkan sebelum penggantinya.
      ops.push({ op: '-', text: a[i], line: j + 1 })
      i++
    } else {
      ops.push({ op: '+', text: b[j], line: j + 1 })
      j++
    }
  }

  // Tampilkan hanya baris yang berubah beserta beberapa baris di sekitarnya.
  const keep = new Set<number>()
  ops.forEach((o, k) => {
    if (o.op === ' ') return
    for (let d = -CONTEXT; d <= CONTEXT; d++) keep.add(k + d)
  })
  const out: string[] = []
  let last = -2
  for (let k = 0; k < ops.length; k++) {
    if (!keep.has(k)) continue
    if (k !== last + 1) out.push(`@@ baris ${ops[k].line}`)
    out.push(`${ops[k].op} ${ops[k].text}`)
    last = k
  }
  const added = ops.filter((o) => o.op === '+').length
  const removed = ops.filter((o) => o.op === '-').length
  const head = `+${added} baris, -${removed} baris`
  return out.length > maxLines
    ? `${head}\n${out.slice(0, maxLines).join('\n')}\n...(${out.length - maxLines} baris diff lagi)`
    : `${head}\n${out.join('\n')}`
}
