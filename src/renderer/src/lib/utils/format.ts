const dateTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTime.format(new Date(iso)) : '-'
}

export function formatDuration(startIso: string, endIso: string | null): string {
  const end = endIso ? new Date(endIso).getTime() : Date.now()
  const seconds = Math.max(0, Math.round((end - new Date(startIso).getTime()) / 1000))
  if (seconds < 60) return `${seconds} dtk`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} mnt ${seconds % 60} dtk`
  return `${Math.floor(minutes / 60)} jam ${minutes % 60} mnt`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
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
  return `${value.toLocaleString('id-ID', { maximumFractionDigits: value < 10 ? 1 : 0 })} ${units[unit]}`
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
  if (days) return `${days} hari ${hours} jam`
  if (hours) return `${hours} jam ${minutes} mnt`
  return `${minutes} mnt`
}

/** Waktu relatif singkat, misalnya "5 menit lalu" atau "3 jam lalu". */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '-'
  const seconds = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (seconds < 60) return 'baru saja'
  if (seconds < 3600) return `${Math.round(seconds / 60)} menit lalu`
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} jam lalu`
  return `${Math.round(seconds / 86_400)} hari lalu`
}
