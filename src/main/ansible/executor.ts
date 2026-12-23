import { toMessage } from '@shared/errors'
import { tk } from '@shared/i18n'
import { t } from '../app/locale'
import type { InventorySnapshot } from './inventory-ini'
import type {
  AnsibleSettings,
  ConnectionTestResult,
  ExecutorKind,
  InstallAnsibleResult,
  PlaybookFile,
  RunRequest
} from '@shared/types'
import { ansibleEnv, buildPlaybookArgs } from './command'
import { envAssignments, joinArgs, loginShell, shQuote, shQuoteExpandable } from './shell'

/** File tambahan yang diunggah ke folder run, misalnya private key. Path relatif terhadap folder run. */
export interface JobFile {
  path: string
  content: string
}

export interface PlaybookJob {
  runId: string
  /** Dipanggil setelah path absolut folder run diketahui. */
  inventory: (workDir: string) => string
  files: JobFile[]
  playbook: PlaybookFile
  request: RunRequest
  ansible: AnsibleSettings
  /** Inventory saat run dimulai. Dipakai mode langsung untuk menentukan host target. */
  snapshot: InventorySnapshot
  /** Ada host yang login dengan password, sehingga Ansible di control node butuh sshpass. */
  needsSshpass?: boolean
}

export type OutputListener = (chunk: string) => void
/**
 * Skrip pemasangan Ansible yang tidak interaktif.
 * Baris pertama stdin berisi password sudo (boleh kosong). Password dibaca dengan `read` dan
 * diteruskan lewat `printf`, keduanya builtin shell, sehingga tidak pernah muncul di daftar proses.
 * Exit 10: sudo butuh password. Exit 11: package manager tidak dikenali. Exit 12: password sudo salah.
 */
export const INSTALL_ANSIBLE_SCRIPT = [
  'set -e',
  'if command -v ansible-playbook >/dev/null 2>&1; then ansible-playbook --version | head -n 1; exit 0; fi',
  'IFS= read -r SEASIBLE_PW || true',
  'if [ "$(id -u)" -eq 0 ]; then',
  '  asroot() { "$@"; }',
  'elif sudo -n true 2>/dev/null; then',
  '  asroot() { sudo -n "$@"; }',
  'elif [ -n "$SEASIBLE_PW" ]; then',
  `  printf '%s\\n' "$SEASIBLE_PW" | sudo -S -p '' true 2>/dev/null || exit 12`,
  `  asroot() { printf '%s\\n' "$SEASIBLE_PW" | sudo -S -p '' "$@"; }`,
  'else',
  '  exit 10',
  'fi',
  'if command -v apt-get >/dev/null 2>&1; then',
  '  asroot env DEBIAN_FRONTEND=noninteractive apt-get update -q',
  '  asroot env DEBIAN_FRONTEND=noninteractive apt-get install -y -q ansible',
  'elif command -v dnf >/dev/null 2>&1; then',
  '  asroot dnf install -y ansible || asroot dnf install -y ansible-core',
  'elif command -v yum >/dev/null 2>&1; then',
  '  asroot yum install -y epel-release || true',
  '  asroot yum install -y ansible',
  'elif command -v apk >/dev/null 2>&1; then',
  '  asroot apk add ansible',
  'elif command -v pacman >/dev/null 2>&1; then',
  '  asroot pacman -Sy --noconfirm ansible',
  'elif command -v zypper >/dev/null 2>&1; then',
  '  asroot zypper --non-interactive install ansible',
  'else',
  '  exit 11',
  'fi',
  'ansible-playbook --version | head -n 1'
].join('\n')

/**
 * Pasang sshpass, yang dibutuhkan Ansible untuk login SSH dengan password. Stdin dan exit code
 * sama dengan INSTALL_ANSIBLE_SCRIPT. Di RHEL/CentOS sshpass ada di EPEL.
 */
export const INSTALL_SSHPASS_SCRIPT = [
  'set -e',
  'if command -v sshpass >/dev/null 2>&1; then exit 0; fi',
  ...INSTALL_ANSIBLE_SCRIPT.split('\n').slice(2, 13),
  'if command -v apt-get >/dev/null 2>&1; then',
  '  asroot env DEBIAN_FRONTEND=noninteractive apt-get install -y -q sshpass || {',
  '    asroot env DEBIAN_FRONTEND=noninteractive apt-get update -q',
  '    asroot env DEBIAN_FRONTEND=noninteractive apt-get install -y -q sshpass',
  '  }',
  'elif command -v dnf >/dev/null 2>&1; then',
  '  asroot dnf install -y sshpass || { asroot dnf install -y epel-release && asroot dnf install -y sshpass; }',
  'elif command -v yum >/dev/null 2>&1; then',
  '  asroot yum install -y epel-release || true',
  '  asroot yum install -y sshpass',
  'elif command -v apk >/dev/null 2>&1; then',
  '  asroot apk add sshpass',
  'elif command -v pacman >/dev/null 2>&1; then',
  '  asroot pacman -Sy --noconfirm sshpass',
  'elif command -v zypper >/dev/null 2>&1; then',
  '  asroot zypper --non-interactive install sshpass',
  'else',
  '  exit 11',
  'fi',
  'command -v sshpass >/dev/null 2>&1'
].join('\n')

/** Saran bila sshpass tidak bisa dipasang otomatis. */
const SSHPASS_HINT = tk(
  'Host yang login dengan password butuh sshpass di mesin yang menjalankan Ansible. Pasang sekali dengan: sudo apt install -y sshpass (atau klik Pasang Ansible di Settings, yang kini ikut memasang sshpass).'
)

/** Kontrak semua cara menjalankan Ansible. Service hanya mengenal interface ini. */
export interface Executor {
  readonly kind: ExecutorKind
  test(): Promise<ConnectionTestResult>
  /** `sudoPassword` dipakai bila sudo di mesin itu meminta password. */
  installAnsible(sudoPassword?: string | null): Promise<InstallAnsibleResult>
  /** Mengembalikan exit code `ansible-playbook`. */
  runPlaybook(job: PlaybookJob, onOutput: OutputListener, signal: AbortSignal): Promise<number>
}

export interface ExecOptions {
  stdin?: string
  onOutput?: OutputListener
  signal?: AbortSignal
  /** Alokasikan terminal (SSH), agar proses ikut mati saat koneksi ditutup. */
  pty?: boolean
}

export interface ExecResult {
  code: number
  /** Berisi output hanya bila `onOutput` tidak diberikan. */
  output: string
}

/** Satu sesi ke mesin yang punya shell POSIX (koneksi SSH, atau WSL). */
export interface ShellSession {
  exec(script: string, options?: ExecOptions): Promise<ExecResult>
  /**
   * Jalankan perintah di terminal (pty) dan isi password satu kali saat diminta, misalnya
   * `su`. Hanya tersedia untuk sesi SSH.
   */
  execWithPassword?(command: string, password: string): Promise<ExecResult>
  close(): void
}

/**
 * Alur run yang sama untuk semua executor berbasis shell:
 * siapkan folder kerja, unggah inventory dan playbook, jalankan, lalu bersihkan.
 * Subclass cukup menyediakan cara membuka sesi dan folder kerjanya.
 */
const TEST_TIMEOUT_MS = 30_000

export abstract class ShellExecutor implements Executor {
  abstract readonly kind: ExecutorKind

  protected abstract openSession(): Promise<ShellSession>

  /** Folder induk untuk file run sementara. Boleh berisi `$HOME`. */
  protected abstract workRoot(): string

  async test(): Promise<ConnectionTestResult> {
    let session: ShellSession
    try {
      session = await this.openSession()
    } catch (error) {
      return { ok: false, message: t('Gagal terhubung: {error}', { error: toMessage(error) }) }
    }

    // Login shell yang menunggu input (misalnya prompt di .bash_profile) tidak boleh menggantung tes.
    const abort = new AbortController()
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort.abort()
        reject(
          new Error(
            t(
              'Terhubung, tetapi control node tidak menjawab dalam {seconds} detik. Periksa apakah login shell user ini meminta input.',
              { seconds: TEST_TIMEOUT_MS / 1000 }
            )
          )
        )
      }, TEST_TIMEOUT_MS)
    })

    try {
      const result = await Promise.race([
        session.exec(loginShell('ansible-playbook --version'), { signal: abort.signal }),
        timeout
      ])
      if (result.code !== 0) {
        return {
          ok: false,
          message: t(
            'Terhubung, tetapi ansible-playbook tidak ditemukan. Pasang Ansible di mesin tersebut.'
          )
        }
      }
      return {
        ok: true,
        message: t('Terhubung dan Ansible siap dipakai.'),
        ansibleVersion: result.output.split('\n')[0]?.trim()
      }
    } catch (error) {
      return { ok: false, message: toMessage(error) }
    } finally {
      clearTimeout(timer)
      session.close()
    }
  }

  /**
   * Pasang Ansible lewat package manager mesin tersebut. Memakai root langsung, atau sudo
   * tanpa password; bila sudo meminta password, pengguna diberi perintah untuk dijalankan manual.
   */
  async installAnsible(sudoPassword?: string | null): Promise<InstallAnsibleResult> {
    const session = await this.openSession()
    try {
      // stdin selalu dikirim (walau kosong) supaya `read` di skrip tidak menunggu.
      const result = await session.exec(loginShell(INSTALL_ANSIBLE_SCRIPT), {
        stdin: `${sudoPassword ?? ''}\n`
      })
      const output = result.output.trim()
      const tail = output.split('\n').slice(-15).join('\n')

      if (result.code === 0) {
        const version = output.match(/ansible-playbook \[core [^\]]+\]|ansible-playbook [\d.]+/)
        // sshpass ikut dipasang supaya host yang login dengan password bisa dijalankan.
        const sshpass = await session.exec(loginShell(INSTALL_SSHPASS_SCRIPT), {
          stdin: `${sudoPassword ?? ''}\n`
        })
        const extra = sshpass.code === 0 ? '' : ` ${t(SSHPASS_HINT)}`
        return {
          ok: true,
          message: `${version ? t('Ansible terpasang ({version}).', { version: version[0] }) : t('Ansible terpasang.')}${extra}`,
          output: tail
        }
      }
      if (result.code === 10) {
        return {
          ok: false,
          message: t(
            'Sudo di control node meminta password. Isi password sudo di host inventory yang dipakai sebagai control node (Inventory, Edit host), lalu coba lagi. Atau masuk ke control node dan jalankan: sudo apt install -y ansible'
          ),
          output: tail
        }
      }
      if (result.code === 12) {
        return {
          ok: false,
          message: t(
            'Password sudo control node salah. Perbarui di Inventory, Edit host, lalu coba lagi.'
          ),
          output: tail
        }
      }
      if (result.code === 11) {
        return {
          ok: false,
          message: t('Package manager tidak dikenali. Pasang Ansible manual di control node.'),
          output: tail
        }
      }
      return {
        ok: false,
        message: t('Pemasangan Ansible gagal. Lihat output di bawah.'),
        output: tail
      }
    } finally {
      session.close()
    }
  }

  async runPlaybook(
    job: PlaybookJob,
    onOutput: OutputListener,
    signal: AbortSignal
  ): Promise<number> {
    const session = await this.openSession()
    let workDir: string | null = null

    try {
      if (job.needsSshpass) await ensureSshpass(session, onOutput)
      workDir = await prepareWorkDir(session, `${this.workRoot()}/${job.runId}`)
      for (const file of job.files)
        await uploadFile(session, `${workDir}/${file.path}`, file.content)
      await uploadFile(session, `${workDir}/inventory.ini`, job.inventory(workDir))
      await uploadFile(session, `${workDir}/${job.playbook.name}`, job.playbook.content)

      const args = buildPlaybookArgs({
        inventoryPath: `${workDir}/inventory.ini`,
        playbookPath: `${workDir}/${job.playbook.name}`,
        request: job.request
      })
      onOutput(`\u001b[2m$ ${args.join(' ')}\u001b[0m\r\n\r\n`)

      const script = `${envAssignments(ansibleEnv(job.ansible))} ${joinArgs(args)}`
      const result = await session.exec(loginShell(script), { onOutput, signal, pty: true })

      if (signal.aborted) await killRemote(session, job.runId)
      return result.code
    } finally {
      if (workDir) {
        await session.exec(loginShell(`rm -rf ${shQuote(workDir)}`)).catch(() => undefined)
      }
      session.close()
    }
  }
}

/**
 * Pastikan sshpass ada sebelum run yang memakai login password. Dipasang otomatis bila bisa
 * menjadi root tanpa password; bila tidak, run tetap jalan (host dengan key tidak terganggu)
 * dengan peringatan dan cara memasangnya.
 */
export async function ensureSshpass(
  session: ShellSession,
  onOutput: OutputListener,
  sudoPassword: string | null = null
): Promise<boolean> {
  const check = await session.exec(loginShell('command -v sshpass >/dev/null 2>&1'))
  if (check.code === 0) return true
  onOutput(
    `\u001b[33m[seasible] ${t('Memasang sshpass untuk login SSH dengan password...')}\u001b[0m\r\n`
  )
  const result = await session.exec(loginShell(INSTALL_SSHPASS_SCRIPT), {
    stdin: `${sudoPassword ?? ''}\n`
  })
  if (result.code === 0) {
    onOutput(`\u001b[32m[seasible] ${t('sshpass terpasang.')}\u001b[0m\r\n`)
    return true
  }
  onOutput(
    `\u001b[33m[seasible] ${t('sshpass gagal dipasang otomatis.')} ${t(SSHPASS_HINT)}\u001b[0m\r\n`
  )
  return false
}

/** Buat folder kerja (boleh berisi `$HOME`) dan kembalikan path absolutnya. */
export async function prepareWorkDir(session: ShellSession, path: string): Promise<string> {
  const dir = shQuoteExpandable(path)
  const result = await session.exec(loginShell(`mkdir -p ${dir} && cd ${dir} && pwd`))
  const absolute = result.output.trim().split('\n').pop()?.trim()
  if (result.code !== 0 || !absolute) {
    throw new Error(t('Gagal menyiapkan folder kerja: {output}', { output: result.output.trim() }))
  }
  return absolute
}

/** Unggah file dengan izin 600 (umask 077), karena isinya bisa berupa private key atau password. */
export async function uploadFile(
  session: ShellSession,
  path: string,
  content: string
): Promise<void> {
  const dir = path.slice(0, path.lastIndexOf('/'))
  const script = `mkdir -p ${shQuote(dir)} && umask 077 && cat > ${shQuote(path)}`
  const result = await session.exec(loginShell(script), { stdin: content })
  if (result.code !== 0)
    throw new Error(t('Gagal mengunggah {path}: {output}', { path, output: result.output.trim() }))
}

/** Cadangan bila proses tidak ikut mati saat dibatalkan. `[a]` mencegah pkill mengenai dirinya sendiri. */
export async function killRemote(session: ShellSession, runId: string): Promise<void> {
  await session
    .exec(loginShell(`pkill -INT -f ${shQuote(`[a]nsible-playbook.*${runId}`)} || true`))
    .catch(() => undefined)
}
