import { IpcChannels } from '@shared/ipc'
import type { SshService } from '../services/ssh.service'
import { handle } from './handle'

export function registerSshIpc(ssh: SshService): void {
  const ch = IpcChannels.ssh
  handle(ch.listKeys, () => ssh.listKeys())
  handle(ch.readConfig, () => ssh.readConfig())
}
