import { redactSecrets } from './diagnostics'

/** Batas output tool yang dikirim ke AI. Kepala dan ekor disimpan: perintahnya di atas, error di bawah. */
export const MAX_TOOL_OUTPUT = 4_500

// eslint-disable-next-line no-control-regex -- kode warna ANSI dari output Ansible
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g

/** Baris yang sama berturut-turut (progress apt, retry, log berulang) diringkas jadi satu. */
export function collapseRepeats(text: string): string {
  const lines = text.split('\n')
  const out: string[] = []
  for (let i = 0; i < lines.length;) {
    let j = i + 1
    while (j < lines.length && lines[j] === lines[i]) j++
    out.push(lines[i])
    if (j - i > 2) out.push(`...(baris di atas berulang ${j - i - 1}x lagi)`)
    else if (j - i === 2) out.push(lines[i])
    i = j
  }
  return out.join('\n')
}

/** Bersihkan output (warna, rahasia, baris berulang) lalu potong bagian tengah bila terlalu panjang. */
export function clipOutput(text: string, max = MAX_TOOL_OUTPUT): string {
  const clean = collapseRepeats(redactSecrets(text.replace(ANSI, '').replace(/\r/g, '')))
  if (clean.length <= max) return clean
  const head = Math.floor(max * 0.25)
  const end = max - head
  const cut = clean.length - head - end
  return `${clean.slice(0, head)}\n...(${cut} karakter di tengah dipotong; pakai grep/head/tail bila perlu bagian ini)...\n${clean.slice(-end)}`
}
