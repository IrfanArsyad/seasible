import { spawn } from 'node:child_process'
import { StringDecoder } from 'node:string_decoder'
import type { WslSettings } from '@shared/types'
import { t } from '../app/locale'
import { ShellExecutor, type ExecOptions, type ExecResult, type ShellSession } from './executor'

/** `WSL_UTF8=1` membuat pesan wsl.exe sendiri keluar sebagai UTF-8, bukan UTF-16. */
const WSL_ENV = { ...process.env, WSL_UTF8: '1' }

/** Menjalankan Ansible di distro WSL pada komputer ini. */
export class WslExecutor extends ShellExecutor {
  readonly kind = 'wsl' as const

  constructor(private readonly config: WslSettings) {
    super()
  }

  protected workRoot(): string {
    return '/tmp/seasible/runs'
  }

  protected async openSession(): Promise<ShellSession> {
    if (process.platform !== 'win32') throw new Error(t('Mode WSL hanya tersedia di Windows.'))
    return new WslSession(this.config.distro)
  }
}

class WslSession implements ShellSession {
  constructor(private readonly distro: string) {}

  exec(script: string, options: ExecOptions = {}): Promise<ExecResult> {
    const { stdin, onOutput, signal } = options
    const args = [...(this.distro ? ['-d', this.distro] : []), '-e', 'sh', '-c', script]

    return new Promise((resolve, reject) => {
      const child = spawn('wsl.exe', args, { windowsHide: true, env: WSL_ENV })
      const decoder = new StringDecoder('utf8')
      let output = ''

      const handleData = (data: Buffer): void => {
        const text = decoder.write(data)
        if (onOutput) onOutput(text)
        else output += text
      }
      const abort = (): void => {
        child.kill()
      }

      child.stdout.on('data', handleData)
      child.stderr.on('data', handleData)
      child.on('error', (error) => {
        signal?.removeEventListener('abort', abort)
        reject(new Error(t('wsl.exe tidak bisa dijalankan: {error}', { error: error.message })))
      })
      child.on('close', (code) => {
        signal?.removeEventListener('abort', abort)
        resolve({ code: code ?? -1, output })
      })

      if (signal) {
        if (signal.aborted) abort()
        else signal.addEventListener('abort', abort, { once: true })
      }

      if (stdin !== undefined) child.stdin.end(stdin)
      else child.stdin.end()
    })
  }

  close(): void {
    // WSL tidak memakai koneksi persisten, tidak ada yang perlu ditutup.
  }
}

/** Daftar distro WSL yang terpasang. Kosong bila WSL tidak tersedia. */
export function listWslDistros(): Promise<string[]> {
  if (process.platform !== 'win32') return Promise.resolve([])

  return new Promise((resolve) => {
    const child = spawn('wsl.exe', ['-l', '-q'], { windowsHide: true, env: WSL_ENV })
    let raw = ''
    child.stdout.on('data', (data: Buffer) => {
      raw += data.toString('utf8')
    })
    child.on('error', () => resolve([]))
    child.on('close', () => {
      const distros = raw
        .replace(/\0/g, '')
        .split(/\r?\n/)
        .map((line) => line.replace(/^\uFEFF/, '').trim())
        .filter(Boolean)
      resolve(distros)
    })
  })
}
