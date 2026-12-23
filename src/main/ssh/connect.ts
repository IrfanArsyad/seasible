import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { Client, createAgent, type ConnectConfig } from 'ssh2'
import type { Host, HostAuthMethod } from '@shared/types'
import { pickDefaultKeys } from '@shared/ssh-keys'
import { listPrivateKeys, PASSPHRASE_FIX_HOST, readPrivateKey } from './key-files'
import { SshIssueError, SshNetworkError } from './issue'
import { t } from '../app/locale'
import type { HostKeyVerifier } from './known-hosts'

const WINDOWS_AGENT_PIPE = '\\\\.\\pipe\\openssh-ssh-agent'

/** ssh-agent di komputer ini: service OpenSSH Agent di Windows, atau SSH_AUTH_SOCK. */
export function defaultAgent(): string | undefined {
  if (process.platform === 'win32') {
    return existsSync(WINDOWS_AGENT_PIPE) ? WINDOWS_AGENT_PIPE : undefined
  }
  return process.env.SSH_AUTH_SOCK || undefined
}

const AGENT_TIMEOUT_MS = 2000
const AGENT_CACHE_MS = 5000
const agentChecks = new Map<string, { at: number; hasKeys: Promise<boolean> }>()

/** Diingat sebentar karena ikut ditanya setiap daftar host dibaca. */
function agentHasKeys(socket: string): Promise<boolean> {
  const now = Date.now()
  const last = agentChecks.get(socket)
  if (last && now - last.at < AGENT_CACHE_MS) return last.hasKeys
  const hasKeys = new Promise<boolean>((resolve) => {
    // Agent yang lambat menjawab mungkin sedang menunggu pengguna, jadi tetap dicoba.
    const timer = setTimeout(() => resolve(true), AGENT_TIMEOUT_MS)
    createAgent(socket).getIdentities((error, keys) => {
      clearTimeout(timer)
      resolve(!error && Boolean(keys?.length))
    })
  })
  agentChecks.set(socket, { at: now, hasKeys })
  return hasKeys
}

/**
 * ssh-agent yang benar-benar memegang key. macOS selalu menjalankan ssh-agent, walau kosong.
 * Agent 1Password di Mac tidak terdaftar di SSH_AUTH_SOCK, jadi dicari di lokasi bakunya.
 */
export async function usableAgent(): Promise<string | undefined> {
  const agent = defaultAgent()
  if (process.platform === 'win32') return agent
  if (agent && (await agentHasKeys(agent))) return agent
  if (process.platform !== 'darwin') return undefined
  const onePassword = join(
    homedir(),
    'Library/Group Containers/2BUA8C4S2C.com.1password/t/agent.sock'
  )
  // File soketnya tertinggal saat 1Password ditutup; agent mati membuat login lain ikut gagal.
  return existsSync(onePassword) && (await agentHasKeys(onePassword)) ? onePassword : undefined
}

/** Kode error jaringan: host mati, tidak terjangkau, atau port tertutup. */
const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN'
])

/** Ubah error ssh2 menjadi pesan yang bisa ditindaklanjuti pengguna. */
export function describeSshError(
  error: unknown,
  target: string,
  auth: HostAuthMethod = 'key'
): Error {
  const err = error as NodeJS.ErrnoException & { level?: string }
  const message = err?.message ?? String(error)
  const code = err?.code ?? ''

  if (NETWORK_CODES.has(code) || /timed out/i.test(message)) {
    const reason =
      code === 'ECONNREFUSED'
        ? t('koneksi ditolak, port SSH tertutup atau salah')
        : code === 'ENOTFOUND' || code === 'EAI_AGAIN'
          ? t('alamat tidak ditemukan')
          : code === 'EHOSTUNREACH' || code === 'ENETUNREACH'
            ? t('host tidak terjangkau dari jaringan ini')
            : t(
                'waktu habis. Biasanya sementara, coba lagi sebentar. Bila sering terjadi, host mati, port SSH diblokir firewall, atau IP Anda dibatasi sementara (ufw limit / fail2ban) karena terlalu banyak koneksi'
              )
    // Sejak macOS 15, server di jaringan lokal baru bisa dihubungi setelah aplikasi diizinkan.
    const hint =
      process.platform === 'darwin' && code === 'EHOSTUNREACH'
        ? ` ${t('Bila server ada di jaringan lokal, izinkan Seasible di System Settings > Privacy & Security > Local Network, lalu coba lagi.')}`
        : ''
    return new SshNetworkError(`${target}: ${reason}.${hint}`, { cause: error })
  }
  if (err?.level === 'client-authentication' || /authentication methods failed/i.test(message)) {
    const advice = {
      key: () => t('Periksa user SSH dan private key.'),
      password: () =>
        t(
          'Periksa user dan password SSH. Bila keduanya benar, server mungkin menolak login password (PasswordAuthentication no di /etc/ssh/sshd_config); pakai SSH key.'
        ),
      both: () =>
        t('Key dan password sama-sama ditolak. Periksa user SSH, private key, dan password.')
    }[auth]()
    return new SshIssueError('auth', `${target}: ${t('login ditolak.')} ${advice}`, {
      cause: error
    })
  }
  return new Error(`${target}: ${message}`, { cause: error })
}

/**
 * Buka koneksi SSH. Host key diperiksa lewat `verifier` bila diberikan;
 * alasan penolakannya diteruskan apa adanya.
 */
export function connectSsh(
  config: ConnectConfig,
  verifier: HostKeyVerifier | null
): Promise<Client> {
  const target = `${config.username}@${config.host}:${config.port ?? 22}`

  return new Promise((resolve, reject) => {
    const client = new Client()
    let verifyError: unknown = null

    const hostVerifier = verifier
      ? (key: Buffer, verify: (valid: boolean) => void): void => {
          verifier.verify(config.host ?? '', config.port ?? 22, key).then(
            () => verify(true),
            (error: unknown) => {
              verifyError = error
              verify(false)
            }
          )
        }
      : undefined

    let settled = false

    client.once('ready', () => {
      settled = true
      resolve(client)
    })
    // Pakai `on`, bukan `once`: ssh2 bisa memancarkan beberapa error (mis. timeout lalu
    // "Connection lost before handshake"), dan error tanpa listener membuat main process crash.
    // Error setelah `ready` cukup diabaikan di sini; koneksi tertutup dan stream yang
    // sedang berjalan menerima `close`.
    client.on('error', (error) => {
      if (settled) return
      settled = true
      client.end()
      reject(verifyError ?? describeSshError(error, target, authKindOf(config)))
    })
    // Server yang menutup koneksi baik-baik sebelum login (misalnya sedang restart) tidak memicu
    // `error`, hanya `close`.
    client.on('close', () => {
      if (settled) return
      settled = true
      reject(
        verifyError ??
          new SshNetworkError(`${target}: ${t('koneksi ditutup server sebelum login selesai')}.`)
      )
    })
    // Banyak server meminta password lewat keyboard-interactive, bukan metode password biasa.
    const password = typeof config.password === 'string' ? config.password : undefined
    if (password !== undefined) {
      client.on('keyboard-interactive', (_name, _instructions, _lang, prompts, finish) =>
        finish(prompts.map(() => password))
      )
    }
    client.connect({ ...config, tryKeyboard: password !== undefined, hostVerifier })
  })
}

/** Jenis login yang dicoba, untuk pesan saat login ditolak. */
function authKindOf(config: ConnectConfig): HostAuthMethod {
  const password = config.password !== undefined
  const key = config.privateKey !== undefined || config.agent !== undefined
  return password ? (key ? 'both' : 'password') : 'key'
}

/**
 * Urutan login: key dulu, lalu password. Tanpa urutan eksplisit ssh2 mencoba password lebih
 * dulu, padahal key lebih aman dan tidak memicu batas percobaan password (fail2ban).
 */
const AUTH_ORDER = ['none', 'publickey', 'agent', 'password', 'keyboard-interactive'] as const

/**
 * Konfigurasi koneksi langsung dari komputer ini ke host inventory, sesuai cara login host:
 * - `key`: private key host; bila kosong, ssh-agent dan key default di folder .ssh.
 * - `password`: hanya password login, tanpa key.
 * - `both`: key bila tersedia, password sebagai cadangan. Key yang terkunci atau tidak ada
 *   tidak menghalangi login selama password tersimpan.
 */
export async function hostConnectConfig(
  host: Host,
  passphrase: string | null,
  password: string | null = null
): Promise<ConnectConfig> {
  const method: HostAuthMethod =
    host.authMethod === 'password' || host.authMethod === 'both' ? host.authMethod : 'key'
  const base: ConnectConfig = {
    host: host.address,
    port: host.port || 22,
    username: host.user || 'root',
    readyTimeout: 10_000,
    keepaliveInterval: 15_000,
    keepaliveCountMax: 2
  }

  if (method === 'password') {
    if (!password) throw missingPassword()
    return { ...base, password, authHandler: [...AUTH_ORDER] }
  }

  const withPassword = method === 'both' && password ? password : undefined
  try {
    const keys = await keyConfig(host, passphrase)
    return withPassword
      ? { ...base, ...keys, password: withPassword, authHandler: [...AUTH_ORDER] }
      : { ...base, ...keys }
  } catch (error) {
    // Key tidak bisa dipakai (terkunci, tidak ada, atau rusak): tetap masuk dengan password.
    if (withPassword) return { ...base, password: withPassword, authHandler: [...AUTH_ORDER] }
    if (method === 'both' && !password) throw missingPassword({ cause: error })
    throw error
  }
}

async function keyConfig(
  host: Host,
  passphrase: string | null
): Promise<Pick<ConnectConfig, 'privateKey' | 'agent'>> {
  if (host.privateKeyPath) {
    return { privateKey: await readPrivateKey(host.privateKeyPath, passphrase) }
  }
  const agent = await usableAgent()
  const { plain: fallback, locked } = pickDefaultKeys(await listPrivateKeys())
  if (!agent && !fallback) {
    if (locked) throw lockedDefaultKey(locked.name)
    throw new Error(
      t(
        'Host ini belum memakai private key, dan tidak ada key default (id_ed25519, id_rsa) atau ssh-agent di komputer ini. Pilih private key, atau login dengan password, lewat Edit host.'
      )
    )
  }
  return { agent, privateKey: fallback ? await readPrivateKey(fallback.path) : undefined }
}

/** Host login password yang password-nya belum tersimpan. */
export function missingPassword(options?: ErrorOptions): SshIssueError {
  return new SshIssueError(
    'auth',
    t('Host ini login dengan password, tetapi password SSH belum diisi. Isi lewat Edit host.'),
    options
  )
}

/** Host tanpa private key jatuh ke key default yang dikunci passphrase. */
export function lockedDefaultKey(name: string, options?: ErrorOptions): SshIssueError {
  return new SshIssueError(
    'passphrase',
    `${t('Host ini belum memilih private key, jadi Seasible memakai key default {name}, yang dikunci passphrase.', { name })} ${t(PASSPHRASE_FIX_HOST)}`,
    options
  )
}

/**
 * ssh2 "Unable to exec": server menolak channel perintah (ForceCommand, akun shell terbatas
 * seperti git-shell/rbash, server khusus SFTP, atau batas MaxSessions).
 */
export function describeExecError(error: Error): Error {
  if (!/unable to exec/i.test(error.message)) return error
  return new Error(
    t(
      'Server menolak menjalankan perintah lewat SSH. Biasanya akun ini dibatasi (ForceCommand, git-shell/rbash, atau khusus SFTP). Pakai user lain yang punya shell biasa, atau cek /etc/ssh/sshd_config di server.'
    ),
    { cause: error }
  )
}

/** Jalankan skrip shell lewat stdin `sh -s`, supaya tidak bergantung pada shell login user. */
export function execScript(client: Client, script: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    client.exec('sh -s', (error, stream) => {
      if (error) return reject(describeExecError(error))

      const decoder = new StringDecoder('utf8')
      let output = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new SshNetworkError(t('Waktu habis menunggu jawaban host.')))
      }, timeoutMs)

      stream.on('data', (data: Buffer) => (output += decoder.write(data)))
      stream.stderr.on('data', () => undefined)
      stream.on('close', () => {
        clearTimeout(timer)
        resolve(output + decoder.end())
      })
      stream.end(script)
    })
  })
}
