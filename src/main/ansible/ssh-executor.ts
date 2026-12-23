import { StringDecoder } from 'node:string_decoder'
import type { Client, ConnectConfig } from 'ssh2'
import { toMessage } from '@shared/errors'
import type { SshSettings } from '@shared/types'
import { t } from '../app/locale'
import { connectSsh, defaultAgent, describeExecError, usableAgent } from '../ssh/connect'
import { SshIssueError } from '../ssh/issue'
import { PASSPHRASE_FIX_CONTROL_NODE, readPrivateKey } from '../ssh/key-files'
import type { HostKeyVerifier } from '../ssh/known-hosts'
import { ShellExecutor, type ExecOptions, type ExecResult, type ShellSession } from './executor'
import { expandTilde } from './shell'

export interface SshExecutorConfig extends SshSettings {
  /** Password atau passphrase key, sesuai `authMethod`. */
  secret: string | null
}

/** Menjalankan Ansible di control node Linux lewat SSH. */
export class SshExecutor extends ShellExecutor {
  readonly kind = 'ssh' as const

  constructor(
    private readonly config: SshExecutorConfig,
    /** Null bila host key checking dimatikan di Settings. */
    private readonly verifier: HostKeyVerifier | null
  ) {
    super()
  }

  protected workRoot(): string {
    return expandTilde(this.config.workDir || '~/.seasible/runs')
  }

  protected async openSession(): Promise<ShellSession> {
    const config = await this.buildConnectConfig()
    try {
      return new SshSession(await connectSsh(config, this.verifier))
    } catch (error) {
      throw controlNodeError(error)
    }
  }

  private async buildConnectConfig(): Promise<ConnectConfig> {
    const { host, port, username, authMethod, privateKeyPath, secret } = this.config
    if (!host || !username) {
      throw new Error(t('Host dan username control node belum diisi di Settings.'))
    }

    const base: ConnectConfig = {
      host,
      port: port || 22,
      username,
      readyTimeout: 15_000,
      keepaliveInterval: 15_000
    }

    switch (authMethod) {
      case 'password':
        if (!secret) throw new Error(t('Password SSH belum disimpan di Settings.'))
        return { ...base, password: secret }

      case 'agent': {
        const agent = (await usableAgent()) ?? defaultAgent()
        if (!agent) {
          throw new Error(
            t(
              'SSH agent tidak ditemukan. Di Windows, nyalakan service "OpenSSH Authentication Agent".'
            )
          )
        }
        return { ...base, agent }
      }

      case 'key':
        // Key berpassphrase dibuka di sini, sehingga semua format yang didukung Seasible bisa dipakai.
        return {
          ...base,
          privateKey: await readPrivateKey(privateKeyPath, secret, PASSPHRASE_FIX_CONTROL_NODE)
        }
    }
  }
}

/**
 * Tegaskan bahwa yang gagal adalah control node, bukan host target playbook:
 * Ansible dijalankan dari control node, jadi target belum sempat dihubungi.
 * Jenis error (network, auth, ...) dipertahankan supaya UI tetap bisa menawarkan perbaikan.
 */
function controlNodeError(error: unknown): Error {
  const message = `Control node ${toMessage(error)} ${t(
    'Playbook belum dijalankan dan host target belum dihubungi. Perbaiki atau ganti "Host control node" di Settings, atau ubah Mode ke "Langsung ke server".'
  )}`
  return error instanceof SshIssueError
    ? new SshIssueError(error.issue, message, { cause: error })
    : new Error(message, { cause: error })
}

export class SshSession implements ShellSession {
  constructor(private readonly client: Client) {}

  exec(script: string, options: ExecOptions = {}): Promise<ExecResult> {
    const { stdin, onOutput, signal, pty } = options

    return new Promise((resolve, reject) => {
      const execOptions = pty ? { pty: { term: 'xterm-256color', cols: 160, rows: 48 } } : {}

      this.client.exec(script, execOptions, (error, stream) => {
        if (error) return reject(describeExecError(error))

        let output = ''
        let code = -1
        const decoder = new StringDecoder('utf8')
        const handleData = (data: Buffer): void => {
          const text = decoder.write(data)
          if (onOutput) onOutput(text)
          else output += text
        }

        const abort = (): void => {
          stream.signal('INT')
          stream.close()
        }

        stream.on('data', handleData)
        stream.stderr.on('data', handleData)
        stream.on('exit', (exitCode: number | null) => {
          code = exitCode ?? -1
        })
        stream.on('close', () => {
          signal?.removeEventListener('abort', abort)
          resolve({ code, output })
        })

        if (signal) {
          if (signal.aborted) abort()
          else signal.addEventListener('abort', abort, { once: true })
        }

        if (stdin !== undefined) stream.end(stdin)
      })
    })
  }

  execWithPassword(command: string, password: string): Promise<ExecResult> {
    return new Promise((resolve, reject) => {
      this.client.exec(command, { pty: { term: 'dumb', cols: 200, rows: 50 } }, (error, stream) => {
        if (error) return reject(describeExecError(error))
        const decoder = new StringDecoder('utf8')
        let output = ''
        let sent = false
        let code = -1
        stream.on('data', (data: Buffer) => {
          output += decoder.write(data)
          if (!sent && /(password|kata sandi)[^\n:]*:\s*$/i.test(output)) {
            sent = true
            stream.write(`${password}\n`)
          }
        })
        stream.stderr.on('data', (data: Buffer) => (output += decoder.write(data)))
        stream.on('exit', (exitCode: number | null) => (code = exitCode ?? -1))
        stream.on('close', () => resolve({ code, output }))
      })
    })
  }

  close(): void {
    this.client.end()
  }
}
