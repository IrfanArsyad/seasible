import { tk } from '@shared/i18n'
import type { InspectSection } from '@shared/types'

/** Tab detail server: ringkasan dari polling, sisanya diambil sesuai kebutuhan. */
export type DetailTab = 'overview' | InspectSection

/** Label ditampilkan dengan `t()`. */
export const DETAIL_TABS: { id: DetailTab; label: string }[] = [
  { id: 'overview', label: tk('Ringkasan') },
  { id: 'processes', label: tk('Proses') },
  { id: 'services', label: tk('Service') },
  { id: 'network', label: tk('Jaringan') },
  { id: 'storage', label: tk('Penyimpanan') },
  { id: 'logs', label: tk('Log') },
  { id: 'security', label: tk('Keamanan') },
  { id: 'docker', label: tk('Docker') }
]

/** Urutkan baris berdasarkan kolom; angka dari besar ke kecil, teks A ke Z. */
export function sortBy<T>(rows: T[], key: keyof T, desc: boolean): T[] {
  return [...rows].sort((a, b) => {
    const x = a[key]
    const y = b[key]
    const r =
      typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    return desc ? -r : r
  })
}

export const matches = (query: string, ...values: (string | number)[]): boolean => {
  const q = query.trim().toLowerCase()
  return !q || values.some((v) => String(v).toLowerCase().includes(q))
}
