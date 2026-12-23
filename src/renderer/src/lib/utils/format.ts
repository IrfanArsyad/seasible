import { i18n, t } from '../i18n/index.svelte'
const dateTimes = new Map<string, Intl.DateTimeFormat>()

/** Format tanggal dan jam sesuai bahasa antarmuka. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-'
  let format = dateTimes.get(i18n.tag)
  if (!format) {
    format = new Intl.DateTimeFormat(i18n.tag, { dateStyle: 'medium', timeStyle: 'short' })
    dateTimes.set(i18n.tag, format)
  }
  return format.format(new Date(iso))
}

export function formatDuration(startIso: string, endIso: string | null): string {
  const end = endIso ? new Date(endIso).getTime() : Date.now()
  const seconds = Math.max(0, Math.round((end - new Date(startIso).getTime()) / 1000))
  if (seconds < 60) return t('{s} dtk', { s: seconds })
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return t('{m} mnt {s} dtk', { m: minutes, s: seconds % 60 })
  return t('{h} jam {m} mnt', { h: Math.floor(minutes / 60), m: minutes % 60 })
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(1)} ${units[unit]}`
}

/** Ukuran dari kilobyte (satuan /proc dan df), misalnya `7,6 GB`. */
export function formatKb(kb: number): string {
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = kb
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toLocaleString(i18n.tag, { maximumFractionDigits: value < 10 ? 1 : 0 })} ${units[unit]}`
}

/** Laju jaringan, misalnya `1,2 MB/s`. */
export function formatRate(bytesPerSecond: number | null | undefined): string {
  if (bytesPerSecond == null) return '–'
  if (bytesPerSecond < 1024) return `${Math.round(bytesPerSecond)} B/s`
  return `${formatKb(bytesPerSecond / 1024)}/s`
}

/** Uptime ringkas, misalnya `12 hari 4 jam`. */
export function formatUptime(seconds: number | undefined): string {
  if (!seconds) return '–'
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days) return t('{d} hari {h} jam', { d: days, h: hours })
  if (hours) return t('{h} jam {m} mnt', { h: hours, m: minutes })
  return t('{m} mnt', { m: minutes })
}

/** Waktu relatif singkat, misalnya "5 menit lalu" atau "3 jam lalu". */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '-'
  const seconds = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (seconds < 60) return t('baru saja')
  if (seconds < 3600) return t('{n} menit lalu', { n: Math.round(seconds / 60) })
  if (seconds < 86_400) return t('{n} jam lalu', { n: Math.round(seconds / 3600) })
  return t('{n} hari lalu', { n: Math.round(seconds / 86_400) })
}
