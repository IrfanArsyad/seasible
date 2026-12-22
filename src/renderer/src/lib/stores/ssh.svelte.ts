import type { SshConfigHost, SshKeyFile } from '@shared/types'
import { api } from '../api/client'

/** Path Windows tidak peka huruf besar dan boleh memakai / maupun \. */
const normalizePath = (path: string): string => path.trim().replace(/\//g, '\\').toLowerCase()

/** File SSH di komputer ini: daftar private key dan isi ~/.ssh/config. */
class SshStore {
  keys = $state<SshKeyFile[]>([])
  /** Key di luar folder .ssh yang dipilih lewat dialog (mis. .ppk di Documents). */
  picked = $state<SshKeyFile[]>([])
  private keysLoaded = false

  async loadKeys(force = false): Promise<SshKeyFile[]> {
    if (!this.keysLoaded || force) {
      this.keys = await api.ssh.listKeys()
      this.keysLoaded = true
    }
    return this.keys
  }

  findKey(path: string): SshKeyFile | undefined {
    const wanted = normalizePath(path)
    if (!wanted) return undefined
    return [...this.keys, ...this.picked].find((k) => normalizePath(k.path) === wanted)
  }

  /** Buka dialog pilih file key. Batal: null. */
  async browseKey(): Promise<SshKeyFile | null> {
    const key = await api.ssh.browseKey()
    if (key && !this.findKey(key.path)) this.picked = [...this.picked, key]
    return key
  }

  readConfig(): Promise<SshConfigHost[]> {
    return api.ssh.readConfig()
  }
}

export const ssh = new SshStore()
