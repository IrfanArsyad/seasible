import { existsSync } from 'node:fs'
import { BrowserWindow, dialog } from 'electron'
import { IpcChannels } from '@shared/ipc'
import type { SshService } from '../services/ssh.service'
import { inspectKeyFile } from '../ssh/key-files'
import { localSshDir } from '../ssh/local-paths'
import { t } from '../app/locale'
import { userFolder } from '../app/paths'
import { handle } from './handle'

export function registerSshIpc(ssh: SshService): void {
  const ch = IpcChannels.ssh
  handle(ch.listKeys, () => ssh.listKeys())
  handle(ch.readConfig, () => ssh.readConfig())
  handle(ch.browseKey, async () => {
    const window = BrowserWindow.getFocusedWindow()
    const sshDir = localSshDir()
    const options = {
      title: t('Pilih private key'),
      defaultPath: existsSync(sshDir) ? sshDir : userFolder('documents'),
      // Key OpenSSH biasanya tanpa ekstensi (id_ed25519), jadi "Semua file" jadi bawaan.
      filters: [
        { name: t('Semua file'), extensions: ['*'] },
        { name: t('Key PuTTY (.ppk)'), extensions: ['ppk'] },
        { name: t('Key PEM (.pem, .key)'), extensions: ['pem', 'key'] }
      ],
      properties: ['openFile' as const, 'showHiddenFiles' as const]
    }
    const picked = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    const path = picked.filePaths[0]
    if (picked.canceled || !path) return null
    return inspectKeyFile(path)
  })
}
