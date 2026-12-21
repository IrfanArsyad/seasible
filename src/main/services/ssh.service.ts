import { pickDefaultKeys } from '@shared/ssh-keys'
import type { SshConfigHost, SshKeyFile } from '@shared/types'
import { listPrivateKeys } from '../ssh/key-files'
import { readSshConfig } from '../ssh/ssh-config'

/** Baca file SSH milik user di komputer ini (folder ~/.ssh). Hanya membaca, tidak pernah mengubah. */
export class SshService {
  listKeys(): Promise<SshKeyFile[]> {
    return listPrivateKeys()
  }

  /**
   * Host tanpa IdentityFile memakai key default, sama seperti perintah ssh. Key itu ditulis
   * eksplisit supaya passphrase-nya bisa diminta saat import, bukan gagal diam-diam belakangan.
   */
  async readConfig(): Promise<SshConfigHost[]> {
    const entries = readSshConfig()
    if (entries.every((e) => e.identityFile)) return entries
    const { plain, locked } = pickDefaultKeys(await listPrivateKeys())
    const fallback = (plain ?? locked)?.path ?? ''
    return entries.map((e) => (e.identityFile ? e : { ...e, identityFile: fallback }))
  }
}
