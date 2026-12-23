import { BrowserWindow, dialog, ipcMain, nativeImage, shell } from 'electron'
import { copyFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { IpcChannels } from '@shared/ipc'
import type { AiDocumentFormat, ShareTarget } from '@shared/types'
import type { DocumentService } from '../services/document.service'
import icon from '../../../resources/icon.png?asset'
import { t } from '../app/locale'
import { handle } from './handle'

export function registerDocumentIpc(documents: DocumentService): void {
  const { documents: channels } = IpcChannels

  handle(channels.create, (input: { title: string; content: string; format: AiDocumentFormat }) =>
    documents.create({
      title: String(input?.title ?? ''),
      content: String(input?.content ?? ''),
      format: input?.format === 'pdf' ? 'pdf' : 'md'
    })
  )
  handle(channels.exists, (id: string) => documents.exists(id))
  handle(channels.open, async (id: string) => {
    const error = await shell.openPath(await documents.pathOf(id))
    if (error) throw new Error(t('Gagal membuka file: {error}', { error }))
  })
  handle(channels.reveal, async (id: string) => shell.showItemInFolder(await documents.pathOf(id)))
  handle(channels.saveAs, async (id: string) => {
    const path = await documents.pathOf(id)
    const window = BrowserWindow.getFocusedWindow()
    const options = { defaultPath: basename(path), title: t('Simpan dokumen') }
    const result = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    await copyFile(path, result.filePath)
    return result.filePath
  })
  handle(channels.share, (id: string, target: ShareTarget) =>
    documents.share(id, target === 'telegram' ? 'telegram' : 'whatsapp')
  )
  handle(channels.remove, (id: string) => documents.remove(id))

  // Seret kartu file ke jendela WhatsApp/Telegram seperti menyeret dari File Explorer.
  const dragIcon = nativeImage.createFromPath(icon).resize({ width: 32, height: 32 })
  ipcMain.on(channels.startDrag, (event, id: string) => {
    void documents
      .pathOf(id)
      .then((file) => event.sender.startDrag({ file, icon: dragIcon }))
      .catch(() => undefined)
  })
}
