import { ALL_HOSTS, patternTerms, resolveLimit } from '@shared/host-pattern'
import type { Host } from '@shared/types'
import { t } from '../i18n/index.svelte'
import { inventory } from '../stores/inventory.svelte'

/** Server aktif yang dicakup pola. Pola kosong berarti belum dipilih, jadi tidak ada. */
export function targetHosts(pattern: string): Host[] {
  if (!pattern.trim()) return []
  return resolveLimit(pattern, { hosts: inventory.activeHosts, groups: inventory.groups })
}

/** Teks singkat untuk server pilihan, misalnya `web1, web2 +3`. */
export function targetText(pattern: string): string {
  const terms = patternTerms(pattern)
  if (!terms.length) return t('Dipilih saat dijalankan')
  if (terms.includes(ALL_HOSTS)) return t('Semua server ({n})', { n: inventory.activeHosts.length })
  const shown = terms.slice(0, 2).join(', ')
  return terms.length > 2 ? `${shown} +${terms.length - 2}` : shown
}
