import type { Group, Host } from './types'

export interface HostScope {
  hosts: Host[]
  groups: Group[]
}

/** Pola untuk semua server. Pola kosong di node Server berarti "belum dipilih". */
export const ALL_HOSTS = 'all'

const isAll = (term: string): boolean => term === ALL_HOSTS || term === '*'

/** Pecah pola Ansible menjadi bagian-bagiannya: dipisah koma atau titik dua. */
export function patternTerms(pattern: string): string[] {
  return pattern
    .split(/[,:]/)
    .map((term) => term.trim())
    .filter(Boolean)
}

/** Ubah pola glob Ansible (`web*`, `db-?`) menjadi regex. */
function globToRegex(glob: string): RegExp {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  return new RegExp(`^${escaped}$`)
}

/** Host yang cocok dengan satu bagian pola: nama host, nama group, `all`, glob, atau regex `~`. */
function matchTerm(term: string, { hosts, groups }: HostScope): Host[] {
  if (isAll(term)) return hosts
  const matches = (name: string): boolean => {
    if (term.startsWith('~')) {
      try {
        return new RegExp(term.slice(1)).test(name)
      } catch {
        return false
      }
    }
    return /[*?]/.test(term) ? globToRegex(term).test(name) : name === term
  }
  const groupIds = new Set(groups.filter((g) => matches(g.name)).map((g) => g.id))
  return hosts.filter((h) => matches(h.name) || h.groupIds.some((id) => groupIds.has(id)))
}

/**
 * Tentukan host target dari pola `--limit`, mengikuti aturan Ansible:
 * dipisah koma atau titik dua, `!pola` mengecualikan, `&pola` mengiris. Kosong berarti semua.
 */
export function resolveLimit(pattern: string, scope: HostScope): Host[] {
  const terms = patternTerms(pattern)
  if (!terms.length) return [...scope.hosts]

  const include = terms.filter((t) => !t.startsWith('!') && !t.startsWith('&'))
  let selected = new Set<Host>(
    (include.length ? include : [ALL_HOSTS]).flatMap((t) => matchTerm(t, scope))
  )
  for (const term of terms.filter((t) => t.startsWith('&'))) {
    const keep = new Set(matchTerm(term.slice(1), scope))
    selected = new Set([...selected].filter((h) => keep.has(h)))
  }
  for (const term of terms.filter((t) => t.startsWith('!'))) {
    const drop = new Set(matchTerm(term.slice(1), scope))
    selected = new Set([...selected].filter((h) => !drop.has(h)))
  }
  return scope.hosts.filter((h) => selected.has(h))
}

/**
 * `--limit` untuk beberapa play sekaligus: tepat server yang dicakup polanya, supaya server lain
 * tidak dihubungi sama sekali. `scope` hanya berisi server aktif, jadi yang nonaktif dilewati.
 * Hasil kosong berarti semua server; `null` berarti tidak ada server yang cocok.
 */
export function limitFor(patterns: readonly string[], scope: HostScope): string | null {
  const unique = [...new Set(patterns.map((p) => p.trim()))]
  // Rentang seperti `web[1:3]` hanya dipahami Ansible; `hosts` tiap play yang menyaringnya.
  if (unique.some((p) => isAll(p) || p.includes('['))) return ''

  const covered = new Set(unique.flatMap((p) => resolveLimit(p, scope)))
  if (!covered.size) return null

  // Satu pola yang semua namanya masih ada dipakai apa adanya, supaya riwayat run menyebut
  // group-nya, bukan daftar host.
  const known = new Set([ALL_HOSTS, ...scope.hosts, ...scope.groups].map(nameOf))
  const usable = (term: string): boolean =>
    /[*?~]/.test(term) || known.has(term.replace(/^[!&]/, ''))
  if (unique.length === 1 && patternTerms(unique[0]).every(usable)) return unique[0]

  return scope.hosts
    .filter((h) => covered.has(h))
    .map((h) => h.name)
    .join(',')
}

const nameOf = (item: string | { name: string }): string =>
  typeof item === 'string' ? item : item.name
