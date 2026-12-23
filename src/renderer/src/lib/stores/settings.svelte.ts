import type {
  ConnectionTestResult,
  Host,
  InstallAnsibleResult,
  SettingsInput,
  SettingsView
} from '@shared/types'
import { api } from '../api/client'

class SettingsStore {
  current = $state<SettingsView | null>(null)
  lastTest = $state<ConnectionTestResult | null>(null)
  testing = $state(false)
  installing = $state(false)

  /** Executor SSH yang jelas belum diisi. Dipakai untuk menampilkan panduan, bukan validasi akhir. */
  get needsSetup(): boolean {
    const s = this.current
    return Boolean(s && s.executor === 'ssh' && (!s.ssh.host || !s.ssh.username))
  }

  /** Key control node dikunci passphrase yang belum disimpan. */
  get controlKeyLocked(): boolean {
    return Boolean(this.current?.keyLocked)
  }

  /** Tes terakhir berhasil terhubung tetapi Ansible belum ada. */
  get ansibleMissing(): boolean {
    return Boolean(
      this.lastTest &&
      !this.lastTest.ok &&
      /ansible-playbook (tidak ditemukan|was not found)/.test(this.lastTest.message)
    )
  }

  async load(): Promise<SettingsView> {
    this.current = await api.settings.get()
    return this.current
  }

  async save(input: SettingsInput): Promise<SettingsView> {
    this.current = await api.settings.save($state.snapshot(input) as SettingsInput)
    this.lastTest = null
    return this.current
  }

  /**
   * Jadikan host inventory sebagai control node dalam satu langkah. Passphrase key host ikut
   * disalin di main process; rahasia lama dihapus karena milik key lain.
   */
  async useHostAsControlNode(host: Host): Promise<SettingsView> {
    const current = this.current ?? (await this.load())
    const { ssh, wsl, ansible, ai, alerts, background } = current
    const key = host.privateKeyPath
    return this.save({
      executor: 'ssh',
      ssh: {
        ...ssh,
        host: host.address,
        port: host.port,
        username: host.user || 'root',
        ...(key ? { authMethod: 'key' as const, privateKeyPath: key } : {})
      },
      ai,
      alerts,
      background,
      wsl,
      ansible,
      secret: host.hasPassphrase || !key ? undefined : null,
      secretFromHostId: host.hasPassphrase ? host.id : undefined
    })
  }

  async testConnection(): Promise<ConnectionTestResult> {
    this.testing = true
    try {
      this.lastTest = await api.settings.testConnection()
      return this.lastTest
    } finally {
      this.testing = false
    }
  }

  async installAnsible(): Promise<InstallAnsibleResult> {
    this.installing = true
    try {
      const result = await api.settings.installAnsible()
      if (result.ok) await this.testConnection()
      return result
    } finally {
      this.installing = false
    }
  }

  listWslDistros(): Promise<string[]> {
    return api.settings.listWslDistros()
  }
}

export const settings = new SettingsStore()
