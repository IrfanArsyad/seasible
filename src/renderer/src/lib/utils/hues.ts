/**
 * Warna ikon. Satu warna solid per jenis (tanpa gradasi), dengan versi mode terang yang sudah
 * digelapkan di app.css. Kelas ditulis lengkap supaya terbaca oleh Tailwind.
 */
export type Hue =
  | 'mint'
  | 'sky'
  | 'blue'
  | 'indigo'
  | 'violet'
  | 'fuchsia'
  | 'rose'
  | 'orange'
  | 'amber'
  | 'lime'
  | 'emerald'
  | 'teal'
  | 'cyan'

/** Warna ikon saja (sidebar, daftar). */
export const HUE_TEXT: Record<Hue, string> = {
  mint: 'text-primary-400',
  sky: 'text-sky-400',
  blue: 'text-blue-400',
  indigo: 'text-indigo-400',
  violet: 'text-violet-400',
  fuchsia: 'text-fuchsia-400',
  rose: 'text-rose-400',
  orange: 'text-orange-400',
  amber: 'text-amber-400',
  lime: 'text-lime-400',
  emerald: 'text-emerald-400',
  teal: 'text-teal-400',
  cyan: 'text-cyan-400'
}

/** Kotak ikon berwarna lembut. */
export const HUE_TILE: Record<Hue, string> = {
  mint: 'bg-primary-500/15 text-primary-400 ring-1 ring-inset ring-primary-500/25',
  sky: 'bg-sky-500/15 text-sky-400 ring-1 ring-inset ring-sky-500/25',
  blue: 'bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25',
  indigo: 'bg-indigo-500/15 text-indigo-400 ring-1 ring-inset ring-indigo-500/25',
  violet: 'bg-violet-500/15 text-violet-400 ring-1 ring-inset ring-violet-500/25',
  fuchsia: 'bg-fuchsia-500/15 text-fuchsia-400 ring-1 ring-inset ring-fuchsia-500/25',
  rose: 'bg-rose-500/15 text-rose-400 ring-1 ring-inset ring-rose-500/25',
  orange: 'bg-orange-500/15 text-orange-400 ring-1 ring-inset ring-orange-500/25',
  amber: 'bg-amber-500/15 text-amber-400 ring-1 ring-inset ring-amber-500/25',
  lime: 'bg-lime-500/15 text-lime-400 ring-1 ring-inset ring-lime-500/25',
  emerald: 'bg-emerald-500/15 text-emerald-400 ring-1 ring-inset ring-emerald-500/25',
  teal: 'bg-teal-500/15 text-teal-400 ring-1 ring-inset ring-teal-500/25',
  cyan: 'bg-cyan-500/15 text-cyan-400 ring-1 ring-inset ring-cyan-500/25'
}
