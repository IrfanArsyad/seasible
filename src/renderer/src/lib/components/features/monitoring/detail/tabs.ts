import type { InspectSection } from '@shared/types'

/** Tab detail server: ringkasan dari polling, sisanya diambil sesuai kebutuhan. */
export type DetailTab = 'overview' | InspectSection

export const DETAIL_TABS: { id: DetailTab; label: string }[] = [
  { id: 'overview', label: 'Ringkasan' },
  { id: 'processes', label: 'Proses' },
  { id: 'services', label: 'Service' },
  { id: 'network', label: 'Jaringan' },
  { id: 'storage', label: 'Penyimpanan' },
  { id: 'logs', label: 'Log' },
  { id: 'security', label: 'Keamanan' },
  { id: 'docker', label: 'Docker' }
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
