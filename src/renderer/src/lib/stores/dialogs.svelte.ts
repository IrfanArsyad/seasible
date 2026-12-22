import type { Host } from '@shared/types'

export interface HostFormTarget {
  host: Host | null
  /** Langsung arahkan kursor ke kolom ini, misalnya dari tombol "Isi passphrase". */
  focus?: 'passphrase' | 'sudo' | 'password'
}

/**
 * Dialog yang bisa dibuka dari halaman mana pun, supaya tombol perbaikan di Dashboard atau
 * Monitoring langsung membuka form yang tepat tanpa harus pindah halaman dulu.
 * Dirender sekali di App.svelte.
 */
class DialogStore {
  hostForm = $state<HostFormTarget | null>(null)
  importSsh = $state(false)

  newHost(): void {
    this.hostForm = { host: null }
  }

  editHost(host: Host, focus?: HostFormTarget['focus']): void {
    this.hostForm = { host, focus }
  }

  importSshConfig(): void {
    this.importSsh = true
  }
}

export const dialogs = new DialogStore()
