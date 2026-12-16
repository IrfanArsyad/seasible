/** Utilitas untuk menyusun perintah shell POSIX dengan aman. */

/** Kutip satu argumen dengan petik tunggal sehingga tidak ada ekspansi sama sekali. */
export function shQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

/** Kutip dengan petik ganda: `$HOME` tetap diekspansi, karakter berbahaya lain di-escape. */
export function shQuoteExpandable(value: string): string {
  return `"${value.replace(/(["\\`])/g, '\\$1')}"`
}

/** Ubah `~` di awal path menjadi `$HOME` agar bisa dipakai di dalam petik ganda. */
export function expandTilde(path: string): string {
  if (path === '~') return '$HOME'
  if (path.startsWith('~/')) return `$HOME/${path.slice(2)}`
  return path
}

/** Jalankan skrip di login shell supaya PATH dari profile (misalnya pipx) ikut terbaca. */
export function loginShell(script: string): string {
  return `bash -lc ${shQuote(script)}`
}

export function joinArgs(args: string[]): string {
  return args.map(shQuote).join(' ')
}

export function envAssignments(env: Record<string, string>): string {
  return Object.entries(env)
    .map(([key, value]) => `${key}=${shQuote(value)}`)
    .join(' ')
}
