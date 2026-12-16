import type { SshConfigHost, SshKeyFile } from '@shared/types'
import { api } from '../api/client'

/** Path Windows tidak peka huruf besar dan boleh memakai / maupun \. */
const normalizePath = (path: string): string => path.trim().replace(/\//g, '\\').toLowerCase()

/** File SSH di komputer ini: daftar private key dan isi ~/.ssh/config. */
class SshStore {
  keys = $state<SshKeyFile[]>([])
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
    return wanted ? this.keys.find((k) => normalizePath(k.path) === wanted) : undefined
  }

  readConfig(): Promise<SshConfigHost[]> {
    return api.ssh.readConfig()
  }
}

export const ssh = new SshStore()
