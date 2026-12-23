import { StringDecoder } from 'node:string_decoder'
import type { Client } from 'ssh2'
import type { Host, HostAuthMethod, HostInput, HostTestResult, SudoAccess } from '@shared/types'
import { sq } from '../clone/remote'
import { connectSsh, hostConnectConfig } from './connect'
import { issueOf } from './issue'
import type { HostKeyVerifier } from './known-hosts'
import { t } from '../app/locale'

/** Rahasia yang dipakai uji koneksi: isian form, atau yang tersimpan untuk host yang diedit. */
export interface HostTestSecrets {
  passphrase: string | null
  password: string | null
  sudoPassword: string | null
}

/**
 * Skrip baca-saja setelah login: nama host, OS, user, dan cara menjadi root. Baris pertama
 * stdin adalah password sudo (boleh kosong) supaya tidak pernah muncul di argumen proses.
 * Password hanya diuji bila sudo memang memintanya; `-k` memastikan cache sudo lama tidak
 * membuat password salah terlihat benar.
 */
const PROBE = [
  'IFS= read -r PW',
  'LC_ALL=C; export LC_ALL',
  'echo "@@hostname $(hostname 2>/dev/null || cat /proc/sys/kernel/hostname 2>/dev/null)"',
  'echo "@@os $(. /etc/os-release 2>/dev/null; echo "${PRETTY_NAME:-$(uname -sr)}")"',
  'echo "@@user $(id -un 2>/dev/null)"',
  'if [ "$(id -u)" = 0 ]; then S=root',
  'elif ! command -v sudo >/dev/null 2>&1; then S=none',
  'elif sudo -n true </dev/null >/dev/null 2>&1; then S=nopasswd',
  'else S=password; fi',
  'echo "@@sudo $S"',
  'if [ "$S" = password ] && [ -n "$PW" ]; then',
  `  if printf '%s\\n' "$PW" | sudo -S -k -p '' true >/dev/null 2>&1; then echo "@@sudopw ok"; else echo "@@sudopw bad"; fi`,
  'fi'
].join('\n')

const SUDO: SudoAccess[] = ['root', 'nopasswd', 'password', 'none']

export function parseProbe(output: string): Omit<HostTestResult, 'ok' | 'message'> {
  const fields = new Map<string, string>()
  for (const line of output.split('\n')) {
    const match = /^@@(\w+) ?(.*)$/.exec(line.trim())
    if (match) fields.set(match[1], match[2].trim())
  }
  const sudo = fields.get('sudo') as SudoAccess | undefined
  const sudoPw = fields.get('sudopw')
  return {
    hostname: fields.get('hostname') || undefined,
    os: fields.get('os') || undefined,
    user: fields.get('user') || undefined,
    sudo: sudo && SUDO.includes(sudo) ? sudo : undefined,
    sudoPasswordOk: sudoPw === 'ok' ? true : sudoPw === 'bad' ? false : undefined
  }
}

function probe(client: Client, sudoPassword: string | null): Promise<string> {
  return new Promise((resolve, reject) => {
    client.exec(`sh -c ${sq(PROBE)}`, (error, stream) => {
      if (error) return reject(error)
      const decoder = new StringDecoder('utf8')
      let output = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(t('Server tidak menjawab perintah pemeriksaan.')))
      }, 20_000)
      stream.on('data', (chunk: Buffer) => (output += decoder.write(chunk)))
      stream.stderr.on('data', () => undefined)
      stream.on('close', () => {
        clearTimeout(timer)
        resolve(output + decoder.end())
      })
      stream.end(`${sudoPassword ?? ''}\n`)
    })
  })
}

/** Kalimat hasil uji yang berhasil, termasuk peringatan akses root yang perlu dibereskan. */
function successMessage(
  result: Omit<HostTestResult, 'ok' | 'message'>,
  become: 'sudo' | 'su',
  sudoPassword: string | null
): string {
  const base = result.user
    ? t('Login berhasil sebagai {user}.', { user: result.user })
    : t('Login berhasil.')
  if (become === 'su') {
    return sudoPassword
      ? `${base} ${t('Password root untuk su tidak diuji di sini; dipakai saat perintah root dijalankan.')}`
      : `${base} ${t('Isi password root supaya Seasible bisa menjadi root lewat su.')}`
  }
  switch (result.sudo) {
    case 'root':
    case 'nopasswd':
      return `${base} ${t('Akses root siap.')}`
    case 'none':
      return `${base} ${t('User ini tidak punya sudo; pilih "su ke root" dan isi password root bila butuh akses root.')}`
    case 'password':
      if (result.sudoPasswordOk === true)
        return `${base} ${t('Password sudo cocok, akses root siap.')}`
      if (result.sudoPasswordOk === false)
        return `${base} ${t('Tetapi sudo menolak password yang diisi: password salah, atau user ini tidak punya hak sudo.')}`
      return `${base} ${t('Sudo meminta password; isi password sudo supaya perintah root bisa jalan.')}`
    default:
      return base
  }
}

/**
 * Uji login SSH dari komputer ini dengan isian form host (belum disimpan). Host key diperiksa
 * sama seperti koneksi biasa, jadi host baru diingat fingerprint-nya (trust on first use).
 */
export async function testHostInput(
  input: HostInput,
  secrets: HostTestSecrets,
  verifier: HostKeyVerifier | null
): Promise<HostTestResult> {
  const address = input.address?.trim() ?? ''
  const port = Number(input.port) || 22
  if (!address) return { ok: false, issue: 'network', message: t('Isi alamat host dulu.') }
  if (/\s/.test(address))
    return { ok: false, issue: 'network', message: t('Alamat host tidak boleh mengandung spasi.') }
  if (port < 1 || port > 65535)
    return { ok: false, issue: 'network', message: t('Port harus di antara 1 dan 65535.') }

  const authMethod: HostAuthMethod =
    input.authMethod === 'password' || input.authMethod === 'both' ? input.authMethod : 'key'
  const host = {
    address,
    port,
    user: input.user?.trim() ?? '',
    authMethod,
    privateKeyPath: authMethod === 'password' ? '' : (input.privateKeyPath?.trim() ?? '')
  } as Host

  let client: Client | undefined
  try {
    const config = await hostConnectConfig(host, secrets.passphrase, secrets.password)
    const started = Date.now()
    client = await connectSsh({ ...config, readyTimeout: 12_000 }, verifier)
    const latencyMs = Date.now() - started
    client.on('error', () => undefined)
    const become = input.becomeMethod === 'su' ? 'su' : 'sudo'
    const info = parseProbe(await probe(client, become === 'sudo' ? secrets.sudoPassword : null))
    return {
      ok: true,
      latencyMs,
      ...info,
      message: successMessage(info, become, secrets.sudoPassword)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, issue: issueOf(error), message }
  } finally {
    client?.end()
  }
}
