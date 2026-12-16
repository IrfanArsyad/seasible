import type { Host } from '@shared/types'
import type { InventorySnapshot } from './inventory-ini'

/** Ubah pola glob Ansible (`web*`, `db-?`) menjadi regex. */
function globToRegex(glob: string): RegExp {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  return new RegExp(`^${escaped}$`)
}

/** Host yang cocok dengan satu bagian pola: nama host, nama group, `all`, glob, atau regex `~`. */
function matchTerm(term: string, { hosts, groups }: InventorySnapshot): Host[] {
  if (term === 'all' || term === '*') return hosts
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
export function resolveLimit(pattern: string, snapshot: InventorySnapshot): Host[] {
  const terms = pattern
    .split(/[,:]/)
    .map((t) => t.trim())
    .filter(Boolean)
  if (!terms.length) return [...snapshot.hosts]

  const include = terms.filter((t) => !t.startsWith('!') && !t.startsWith('&'))
  let selected = new Set<Host>(
    (include.length ? include : ['all']).flatMap((t) => matchTerm(t, snapshot))
  )
  for (const term of terms.filter((t) => t.startsWith('&'))) {
    const keep = new Set(matchTerm(term.slice(1), snapshot))
    selected = new Set([...selected].filter((h) => keep.has(h)))
  }
  for (const term of terms.filter((t) => t.startsWith('!'))) {
    const drop = new Set(matchTerm(term.slice(1), snapshot))
    selected = new Set([...selected].filter((h) => !drop.has(h)))
  }
  return snapshot.hosts.filter((h) => selected.has(h))
}
