import { toMessage } from '@shared/errors'
import type { ConnectionTestResult, Host, InstallAnsibleResult } from '@shared/types'
import { t } from '../app/locale'
import type { InventoryService } from '../services/inventory.service'
import type { HostConnector } from '../ssh/host-connector'
import { issueOf } from '../ssh/issue'
import { ansibleEnv, buildPlaybookArgs } from './command'
import {
  INSTALL_ANSIBLE_SCRIPT,
  killRemote,
  prepareWorkDir,
  uploadFile,
  type Executor,
  type OutputListener,
  type PlaybookJob,
  type ShellSession
} from './executor'
import { renderInventoryIni, type InventorySnapshot } from './inventory-ini'
import { resolveLimit } from '@shared/host-pattern'
import { SshSession } from './ssh-executor'
import { envAssignments, joinArgs, loginShell, shQuote } from './shell'

const WORK_ROOT = '$HOME/.seasible/runs'
const YELLOW = '\u001b[33m'
const DIM = '\u001b[2m'
const RESET = '\u001b[0m'

/**
 * Inventory untuk satu host yang menjalankan Ansible pada dirinya sendiri
 * (`ansible_connection=local`). Group tetap ditulis supaya play dengan `hosts: <group>` jalan.
 */
function localInventory(host: Host, snapshot: InventorySnapshot): string {
  const vars = {
    ...host.vars,
    ansible_connection: 'local',
    ansible_python_interpreter: host.vars.ansible_python_interpreter || 'auto_silent'
  }
  return renderInventoryIni({ hosts: [{ ...host, vars }], groups: snapshot.groups })
}

/**
 * Pesan "UNREACHABLE" seperti milik Ansible, supaya ringkasan host di Runs mengenali
 * jenis masalahnya (login ditolak, fingerprint, atau tidak terjangkau).
 */
function unreachableLine(host: Host, error: unknown): string {
  const issue = issueOf(error)
  const marker =
    issue === 'hostKey'
      ? 'Host key verification failed. '
      : issue === 'auth' || issue === 'passphrase'
        ? 'Permission denied. '
        : ''
  const msg = `${marker}${toMessage(error)}`
  return `fatal: [${host.name}]: UNREACHABLE! => ${JSON.stringify({ changed: false, msg, unreachable: true })}\r\n`
}

/**
 * Mode "Langsung dari Windows": tanpa WSL dan tanpa control node. Seasible SSH dari komputer
 * ini ke tiap host target, memasang Ansible di host itu bila belum ada, lalu menjalankan
 * playbook di host itu sendiri. Host dikerjakan satu per satu supaya log mudah dibaca.
 */
export class DirectExecutor implements Executor {
  readonly kind = 'direct' as const

  constructor(private readonly deps: { connector: HostConnector; inventory: InventoryService }) {}

  async test(): Promise<ConnectionTestResult> {
    return {
      ok: true,
      message: t(
        'Mode langsung siap. Seasible terhubung dari komputer ini ke tiap server lewat SSH; Ansible dipasang otomatis di server saat run pertama.'
      )
    }
  }

  async installAnsible(): Promise<InstallAnsibleResult> {
    return {
      ok: true,
      message: t('Pada mode langsung, Ansible dipasang otomatis di tiap server saat run pertama.'),
      output: ''
    }
  }

  async runPlaybook(
    job: PlaybookJob,
    onOutput: OutputListener,
    signal: AbortSignal
  ): Promise<number> {
    const targets = resolveLimit(job.request.limit, job.snapshot)
    if (!targets.length) {
      onOutput(
        `${YELLOW}[seasible] ${t('Tidak ada host di inventory yang cocok dengan target "{target}".', { target: job.request.limit || t('semua host') })}${RESET}\r\n`
      )
      return 1
    }

    let worst = 0
    for (const host of targets) {
      if (signal.aborted) break
      onOutput(
        `\r\n\u001b[1;36m━━ ${host.name} (${host.user || 'root'}@${host.address}) ━━${RESET}\r\n`
      )
      const code = await this.runOnHost(host, job, onOutput, signal)
      worst = Math.max(worst, code)
    }
    return signal.aborted ? 130 : worst
  }

  private async runOnHost(
    host: Host,
    job: PlaybookJob,
    onOutput: OutputListener,
    signal: AbortSignal
  ): Promise<number> {
    let session: ShellSession
    try {
      session = new SshSession(await this.deps.connector.connect(host))
    } catch (error) {
      onOutput(unreachableLine(host, error))
      return 4
    }

    let workDir: string | null = null
    try {
      await this.ensureAnsible(session, host, onOutput)
      workDir = await prepareWorkDir(session, `${WORK_ROOT}/${job.runId}`)

      // Key SSH dan known_hosts tidak dibutuhkan karena Ansible berjalan di host itu sendiri.
      const files = job.files.filter(
        (f) =>
          !f.path.startsWith('keys/') &&
          f.path !== 'known_hosts' &&
          (!f.path.startsWith('host_vars/') || f.path === `host_vars/${host.name}.yml`)
      )
      for (const file of files) await uploadFile(session, `${workDir}/${file.path}`, file.content)
      await uploadFile(session, `${workDir}/inventory.ini`, localInventory(host, job.snapshot))
      await uploadFile(session, `${workDir}/${job.playbook.name}`, job.playbook.content)

      const args = buildPlaybookArgs({
        inventoryPath: `${workDir}/inventory.ini`,
        playbookPath: `${workDir}/${job.playbook.name}`,
        request: { ...job.request, limit: host.name }
      })
      onOutput(`${DIM}$ ${args.join(' ')}${RESET}\r\n\r\n`)

      const script = `${envAssignments(ansibleEnv(job.ansible))} ${joinArgs(args)}`
      const result = await session.exec(loginShell(script), { onOutput, signal, pty: true })
      if (signal.aborted) await killRemote(session, job.runId)
      return result.code
    } catch (error) {
      onOutput(`\r\n\u001b[31m[seasible] ${host.name}: ${toMessage(error)}${RESET}\r\n`)
      onOutput(
        `fatal: [${host.name}]: FAILED! => ${JSON.stringify({ changed: false, msg: toMessage(error) })}\r\n`
      )
      return 2
    } finally {
      if (workDir) {
        await session.exec(loginShell(`rm -rf ${shQuote(workDir)}`)).catch(() => undefined)
      }
      session.close()
    }
  }

  /** Pasang Ansible di host bila belum ada. Hanya terjadi sekali per server. */
  private async ensureAnsible(
    session: ShellSession,
    host: Host,
    onOutput: OutputListener
  ): Promise<void> {
    const check = await session.exec(loginShell('command -v ansible-playbook >/dev/null 2>&1'))
    if (check.code === 0) return

    onOutput(
      `${YELLOW}[seasible] ${t('Ansible belum ada di {host}. Memasang otomatis, hanya sekali (1-3 menit)...', { host: host.name })}${RESET}\r\n`
    )
    const password = host.hasSudoPassword
      ? await this.deps.inventory.sudoPasswordFor(host.id)
      : null
    const useSu = host.becomeMethod === 'su' && (host.user || 'root') !== 'root'
    const result = useSu
      ? await this.installWithSu(session, password)
      : await session.exec(loginShell(INSTALL_ANSIBLE_SCRIPT), {
          stdin: `${host.becomeMethod === 'su' ? '' : (password ?? '')}\n`
        })

    const tail = result.output.trim().split('\n').slice(-12).join('\r\n')
    if (result.code === 0) {
      onOutput(`${DIM}${result.output.trim().split('\n').pop() ?? ''}${RESET}\r\n`)
      onOutput(
        `\u001b[32m[seasible] ${t('Ansible terpasang di {host}.', { host: host.name })}${RESET}\r\n`
      )
      return
    }
    if (tail) onOutput(`${DIM}${tail}${RESET}\r\n`)
    const reasons: Record<number, string> = {
      10: t(
        'butuh akses root, tetapi sudo meminta password. Isi password sudo (atau pilih "su ke root" dan isi password root) di Inventory, Edit host.'
      ),
      11: t('package manager server tidak dikenali. Pasang Ansible manual lewat menu Terminal.'),
      12: t('password sudo yang tersimpan salah. Perbarui di Inventory, Edit host.')
    }
    const reason =
      reasons[result.code] ??
      (useSu
        ? t('password root salah atau su ditolak. Periksa password root di Inventory, Edit host.')
        : t('lihat output di atas.'))
    throw new Error(t('Ansible gagal dipasang: {reason}', { reason }))
  }

  /** Pasang Ansible lewat `su` untuk user tanpa sudo. su membaca password dari terminal. */
  private async installWithSu(
    session: ShellSession,
    password: string | null
  ): Promise<{ code: number; output: string }> {
    if (!password) return { code: 10, output: '' }
    // Skrip yang sama, tetapi tanpa membaca password sudo dari input (sudah root lewat su).
    const script = INSTALL_ANSIBLE_SCRIPT.replace(
      'IFS= read -r SEASIBLE_PW || true',
      'SEASIBLE_PW='
    )
    return session.execWithPassword
      ? session.execWithPassword(`su - root -c ${shQuote(script)}`, password)
      : { code: 1, output: t('Sesi ini tidak mendukung su.') }
  }
}
