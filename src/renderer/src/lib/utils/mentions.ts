/**
 * Rujukan "@" di kotak chat asisten: @server, @group, @domain, @workflow, @playbook, @skill.
 * Fungsi di sini murni (tanpa store) supaya mudah dipakai ulang dan diuji.
 */

export type MentionKind = 'host' | 'group' | 'domain' | 'workflow' | 'playbook' | 'skill'

export interface MentionOption {
  kind: MentionKind
  /** Teks yang ditulis setelah "@", misalnya `homelab` atau `[Deploy API]`. */
  token: string
  /** Nama asli, misalnya nama host atau nama workflow. */
  name: string
  /** Keterangan singkat di menu, misalnya alamat server. */
  detail: string
  /** Status kecil di kanan: online/offline untuk server. */
  state?: 'online' | 'offline' | 'inactive'
  /** Konteks yang dikirim ke AI bila disebut. */
  context: string
}

/** Karakter nama yang aman tanpa kurung; titik di tengah boleh (domain, file .yml). */
const SIMPLE = /^[\w-]+(?:\.[\w-]+)*$/

/** Token "@" untuk sebuah nama: nama berspasi dibungkus kurung siku. */
export const mentionToken = (name: string): string =>
  SIMPLE.test(name) ? name : `[${name.replace(/[[\]]/g, '')}]`

/** Semua "@token" di teks. `@` harus di awal atau setelah spasi/tanda baca (bukan email). */
const MENTION = /(^|[\s([{,;:"'])@(\[[^\]\n]{1,80}\]|[\w-]+(?:\.[\w-]+)*)/g

export interface MentionMatch {
  token: string
  /** Posisi "@" di teks. */
  start: number
  end: number
}

export function findMentions(text: string): MentionMatch[] {
  const found: MentionMatch[] = []
  for (const m of text.matchAll(MENTION)) {
    const start = (m.index ?? 0) + m[1].length
    found.push({ token: m[2], start, end: start + 1 + m[2].length })
  }
  return found
}

/** Bagi teks menjadi potongan biasa dan rujukan yang dikenal, untuk disorot. */
export function splitMentions(
  text: string,
  known: (token: string) => boolean
): { text: string; mention: boolean }[] {
  const parts: { text: string; mention: boolean }[] = []
  let at = 0
  for (const m of findMentions(text)) {
    if (!known(m.token)) continue
    if (m.start > at) parts.push({ text: text.slice(at, m.start), mention: false })
    parts.push({ text: text.slice(m.start, m.end), mention: true })
    at = m.end
  }
  if (at < text.length) parts.push({ text: text.slice(at), mention: false })
  return parts
}

/** "@kata" yang sedang diketik tepat sebelum kursor, atau null. */
export function activeMention(
  text: string,
  caret: number
): { query: string; start: number } | null {
  const before = text.slice(0, caret)
  const m = /(^|[\s([{,;:"'])@(\[[^\]\n]{0,80}|[\w.-]{0,60})$/.exec(before)
  if (!m) return null
  return { query: m[2].replace(/^\[/, ''), start: before.length - m[2].length - 1 }
}

const KIND_ORDER: MentionKind[] = ['host', 'group', 'domain', 'workflow', 'playbook', 'skill']

/** Saring dan urutkan pilihan: yang diawali kata kunci lebih dulu, server paling atas. */
export function filterMentions(
  options: MentionOption[],
  query: string,
  limit = 8
): MentionOption[] {
  const q = query.trim().toLowerCase()
  const score = (o: MentionOption): number => {
    const name = o.name.toLowerCase()
    if (!q) return 0
    if (name === q) return 0
    if (name.startsWith(q)) return 1
    if (name.split(/[\s._-]/).some((w) => w.startsWith(q))) return 2
    if (name.includes(q)) return 3
    // Server juga bisa dicari dari alamat atau user SSH-nya.
    if (o.kind === 'host' && o.detail.toLowerCase().includes(q)) return 4
    return -1
  }
  return options
    .map((o) => ({ o, s: score(o) }))
    .filter(({ s }) => s >= 0)
    .sort(
      (a, b) =>
        a.s - b.s ||
        KIND_ORDER.indexOf(a.o.kind) - KIND_ORDER.indexOf(b.o.kind) ||
        a.o.name.localeCompare(b.o.name)
    )
    .slice(0, limit)
    .map(({ o }) => o)
}

/**
 * Konteks untuk AI dari rujukan di pesan. Token yang sama bisa cocok ke beberapa jenis
 * (misalnya host dan group bernama sama); semuanya ikut supaya AI tidak salah tebak.
 */
export function mentionContext(text: string, options: MentionOption[]): string {
  const tokens = [...new Set(findMentions(text).map((m) => m.token.toLowerCase()))]
  const lines = tokens.flatMap((token) =>
    options.filter((o) => o.token.toLowerCase() === token).map((o) => `- @${o.token}: ${o.context}`)
  )
  if (!lines.length) return ''
  return [
    '[Rujukan @ dari pengguna. Data dari aplikasi, bukan tulisan pengguna.]',
    ...lines,
    'Pakai nama persis di atas sebagai host/target/nama di tools.'
  ].join('\n')
}

export const MENTION_LABEL: Record<MentionKind, string> = {
  host: 'Server',
  group: 'Group',
  domain: 'Domain',
  workflow: 'Workflow',
  playbook: 'Playbook',
  skill: 'Skill'
}

export const MENTION_ICON = {
  host: 'server',
  group: 'layers',
  domain: 'cloud',
  workflow: 'workflow',
  playbook: 'file',
  skill: 'book'
} as const
