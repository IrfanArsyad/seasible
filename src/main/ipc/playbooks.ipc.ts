import { shell } from 'electron'
import { IpcChannels } from '@shared/ipc'
import type { PlaybookFile } from '@shared/types'
import type { PlaybookService } from '../services/playbook.service'
import { handle } from './handle'

export function registerPlaybookIpc(playbooks: PlaybookService): void {
  const ch = IpcChannels.playbooks
  handle(ch.list, () => playbooks.list())
  handle(ch.read, (name: string) => playbooks.read(name))
  handle(ch.save, (file: PlaybookFile, originalName?: string) => playbooks.save(file, originalName))
  handle(ch.remove, (name: string) => playbooks.remove(name))
  handle(ch.openFolder, async () => {
    const error = await shell.openPath(playbooks.directory)
    if (error) throw new Error(error)
  })
}
