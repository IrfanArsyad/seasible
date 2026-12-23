import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * Folder pencarian Claude Code dan Codex di macOS/Linux, sekaligus PATH untuk prosesnya.
 * Aplikasi yang dibuka dari Finder hanya mendapat PATH=/usr/bin:/bin:/usr/sbin:/sbin, padahal
 * CLI (dan node untuk versi npm-nya) ada di Homebrew, nvm, Volta, dan semacamnya.
 */

const MARK = '__SEASIBLE_PATH__'
const SHELL_TIMEOUT_MS = 5_000

/** PATH di antara dua penanda; banner atau pesan dari .zshrc di sekitarnya diabaikan. */
export function parseShellPath(output: string): string[] | null {
  const parts = output.split(MARK)
  if (parts.length < 3) return null
  return parts[1]
    .trim()
    .split(':')
    .filter((dir) => dir.startsWith('/'))
}

/** Tanya PATH ke login shell. Gagal atau terlalu lama berarti daftar kosong. */
export function readShellPath(shell: string, timeoutMs = SHELL_TIMEOUT_MS): Promise<string[]> {
  return new Promise<string[]>((resolve, reject) => {
    // printenv, bukan "$PATH": bentuknya sama di semua shell, termasuk fish.
    const command = `printf ${MARK}; /usr/bin/printenv PATH; printf ${MARK}`
    // csh/tcsh menolak -l bersama opsi lain; argv[0] berawalan "-" juga berarti login shell.
    const csh = /\/t?csh$/.test(shell)
    const child = spawn(shell, [csh ? '-ic' : '-ilc', command], {
      ...(csh ? { argv0: '-csh' } : {}),
      // Sesi sendiri: shell interaktif tidak merebut terminal, dan bisa dihentikan sekaligus
      // dengan proses yang dijalankannya.
      detached: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      // Oh My Zsh bisa berhenti menunggu jawaban soal update atau membuka tmux.
      env: { ...process.env, DISABLE_AUTO_UPDATE: 'true', ZSH_TMUX_AUTOSTART: 'false' }
    })
    let output = ''
    const finish = (): void => {
      clearTimeout(timer)
      child.stdout?.destroy()
      resolve(parseShellPath(output) ?? [])
    }
    const timer = setTimeout(() => {
      try {
        if (child.pid) process.kill(-child.pid, 'SIGKILL')
      } catch {
        // Shell sudah selesai lebih dulu.
      }
      finish()
    }, timeoutMs)
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      output += chunk
      // Jangan tunggu 'close': proses latar dari .zshrc bisa menahan stdout tetap terbuka.
      if (parseShellPath(output)) finish()
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', finish)
  }).catch(() => [])
}

let shellDirs: Promise<string[]> | undefined

/** Sekali per sesi aplikasi: .zshrc bisa butuh beberapa detik. */
function loginShellDirs(): Promise<string[]> {
  if (process.platform !== 'darwin') return Promise.resolve([])
  return (shellDirs ??= readShellPath(process.env.SHELL || '/bin/zsh'))
}

/** Tanya lagi saat berikutnya: shell tadi mungkin lambat, atau CLI-nya baru dipasang. */
export function forgetShellPath(): void {
  shellDirs = undefined
}

/** Lokasi pemasangan umum, cadangan bila login shell tidak menjawab. */
export async function commonDirs(home: string): Promise<string[]> {
  const nvm = join(home, '.nvm', 'versions', 'node')
  const versions = (await readdir(nvm).catch(() => [])).sort((a, b) =>
    b.localeCompare(a, 'en', { numeric: true })
  )
  return [
    join(home, '.local', 'bin'),
    join(home, '.claude', 'local'),
    join(home, '.volta', 'bin'),
    join(home, '.bun', 'bin'),
    join(home, 'Library', 'pnpm'),
    join(home, '.npm-global', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/opt/local/bin',
    ...versions.map((version) => join(nvm, version, 'bin'))
  ].filter((dir) => existsSync(dir))
}

export async function unixCliDirs(): Promise<string[]> {
  const inherited = (process.env.PATH ?? '').split(':').filter(Boolean)
  return [...new Set([...inherited, ...(await loginShellDirs()), ...(await commonDirs(homedir()))])]
}
