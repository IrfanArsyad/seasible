import type { SshConfigHost, SshKeyFile } from '@shared/types'
import { listPrivateKeys } from '../ssh/key-files'
import { readSshConfig } from '../ssh/ssh-config'

/** Baca file SSH milik user di komputer ini (folder ~/.ssh). Hanya membaca, tidak pernah mengubah. */
export class SshService {
  listKeys(): Promise<SshKeyFile[]> {
    return listPrivateKeys()
  }

  readConfig(): SshConfigHost[] {
    return readSshConfig()
  }
}
