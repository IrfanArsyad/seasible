import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

/** Folder .ssh milik user di komputer ini. */
export function localSshDir(): string {
  return join(homedir(), '.ssh')
}

/** Ubah `~` menjadi folder home lalu jadikan path absolut. */
export function expandLocalPath(path: string): string {
  const trimmed = path.trim()
  if (trimmed === '~') return homedir()
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\'))
    return join(homedir(), trimmed.slice(2))
  // Setelan yang diimpor dari Windows menyimpan C:\Users\nama\.ssh\key: pakai .ssh di sini.
  const windows =
    process.platform !== 'win32' &&
    /^[a-z]:[\\/]Users[\\/][^\\/]+[\\/]\.ssh[\\/](.+)$/i.exec(trimmed)
  if (windows) return join(localSshDir(), ...windows[1].split(/[\\/]/))
  return resolve(trimmed)
}
