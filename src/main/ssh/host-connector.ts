import type { Client } from 'ssh2'
import type { Host, HostInput, HostTestResult } from '@shared/types'
import type { InventoryService } from '../services/inventory.service'
import type { SettingsService } from '../services/settings.service'
import { pickDefaultKeys } from '@shared/ssh-keys'
import { connectSsh, hostConnectConfig, lockedDefaultKey } from './connect'
import { testHostInput } from './host-test'
import { issueOf } from './issue'
import { listPrivateKeys } from './key-files'
import type { HostKeyVerifier } from './known-hosts'
import { t } from '../app/locale'

/**
 * Membuka koneksi SSH langsung dari komputer ini ke host inventory: memakai key dan passphrase
 * host, serta pemeriksaan fingerprint sesuai Settings. Dipakai monitoring, terminal, tunnel,
 * dan mode "Langsung dari Windows".
 */
export class HostConnector {
  constructor(
    private readonly inventory: InventoryService,
    private readonly settings: SettingsService,
    private readonly verifier: HostKeyVerifier
  ) {}

  async connect(host: Host): Promise<Client> {
    const usesPassword = host.authMethod === 'password' || host.authMethod === 'both'
    const [settings, passphrase, password] = await Promise.all([
      this.settings.getSettings(),
      host.hasPassphrase ? this.inventory.passphraseFor(host.id) : Promise.resolve(null),
      usesPassword && host.hasPassword ? this.inventory.passwordFor(host.id) : Promise.resolve(null)
    ])
    const config = await hostConnectConfig(host, passphrase, password)
    const verifier = settings.ansible.hostKeyChecking ? this.verifier : null
    let client: Client
    try {
      client = await connectSsh(config, verifier)
    } catch (error) {
      throw await this.explainAuth(host, error)
    }
    // Error setelah terhubung (misalnya koneksi putus) tidak boleh membuat main process crash.
    client.on('error', () => undefined)
    return client
  }

  /**
   * Uji login dengan isian form host sebelum disimpan. Kolom rahasia yang dikosongkan saat
   * mengedit host memakai nilai tersimpan, sama seperti saat disimpan nanti; `null` berarti
   * rahasia itu sedang dihapus.
   */
  async test(input: HostInput): Promise<HostTestResult> {
    const existing = input.id
      ? (await this.inventory.listHosts()).find((h) => h.id === input.id)
      : undefined
    const method = input.authMethod ?? 'key'
    const keyPath = method === 'password' ? '' : (input.privateKeyPath?.trim() ?? '')
    const stored = async (
      value: string | null | undefined,
      has: boolean | undefined,
      read: (id: string) => Promise<string | null>
    ): Promise<string | null> =>
      value || (value !== null && existing && has ? read(existing.id) : null)

    const passphrase = keyPath
      ? await stored(
          input.passphrase,
          existing?.hasPassphrase && existing.privateKeyPath === keyPath,
          (id) => this.inventory.passphraseFor(id)
        )
      : null
    const password =
      method === 'key'
        ? null
        : await stored(input.password, existing?.hasPassword, (id) =>
            this.inventory.passwordFor(id)
          )
    const sudoPassword =
      input.sudoFromLogin && password
        ? password
        : await stored(input.sudoPassword, existing?.hasSudoPassword, (id) =>
            this.inventory.sudoPasswordFor(id)
          )

    const settings = await this.settings.getSettings()
    return testHostInput(
      input,
      { passphrase, password, sudoPassword },
      settings.ansible.hostKeyChecking ? this.verifier : null
    )
  }

  /**
   * Host tanpa private key hanya bisa login lewat ssh-agent atau key default tanpa passphrase.
   * Bila ditolak padahal ada key default berpassphrase, yang kurang adalah passphrase-nya,
   * jadi tawarkan itu, bukan sekadar "login ditolak".
   */
  private async explainAuth(host: Host, error: unknown): Promise<unknown> {
    if (host.privateKeyPath || host.authMethod === 'password' || issueOf(error) !== 'auth')
      return error
    const { plain, locked } = pickDefaultKeys(await listPrivateKeys())
    return !plain && locked ? lockedDefaultKey(locked.name, { cause: error }) : error
  }

  async findHost(hostId: string): Promise<Host> {
    const host = (await this.inventory.listHosts()).find((h) => h.id === hostId)
    if (!host) throw new Error(t('Host tidak ditemukan. Mungkin sudah dihapus dari Inventory.'))
    if (host.disabled) {
      throw new Error(
        t('Host {name} sedang nonaktif. Aktifkan dulu di Inventory.', { name: host.name })
      )
    }
    return host
  }
}
