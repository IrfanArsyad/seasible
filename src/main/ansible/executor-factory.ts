import type { InventoryService } from '../services/inventory.service'
import type { SettingsService } from '../services/settings.service'
import type { HostConnector } from '../ssh/host-connector'
import type { HostKeyVerifier } from '../ssh/known-hosts'
import { DirectExecutor } from './direct-executor'
import type { Executor } from './executor'
import { SshExecutor } from './ssh-executor'
import { WslExecutor } from './wsl-executor'

/** Membuat executor sesuai Settings terbaru. Tambah mode baru cukup di sini. */
export class ExecutorFactory {
  constructor(
    private readonly settings: SettingsService,
    private readonly verifier: HostKeyVerifier,
    private readonly direct: { connector: HostConnector; inventory: InventoryService }
  ) {}

  /** Tolak lebih awal bila executor jelas belum diatur, supaya tidak ada run gagal di riwayat. */
  async ensureReady(): Promise<void> {
    const missing = await this.settings.missingConfig()
    if (missing) throw new Error(missing)
  }

  async create(): Promise<Executor> {
    const settings = await this.settings.getSettings()

    switch (settings.executor) {
      case 'direct':
        return new DirectExecutor(this.direct)
      case 'wsl':
        return new WslExecutor(settings.wsl)
      case 'ssh':
        return new SshExecutor(
          { ...settings.ssh, secret: await this.settings.getSecret() },
          settings.ansible.hostKeyChecking ? this.verifier : null
        )
    }
  }
}
