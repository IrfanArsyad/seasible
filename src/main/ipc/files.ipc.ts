import { BrowserWindow, dialog, shell, type OpenDialogOptions } from 'electron'
import { stat } from 'node:fs/promises'
import { IpcChannels } from '@shared/ipc'
import type { DownloadRequest, UploadRequest } from '@shared/types'
import { t } from '../app/locale'
import { userFolder } from '../app/paths'
import type { FileService } from '../services/file.service'
import { handle } from './handle'

/**
 * Jenis file yang aman dibuka langsung dari server: dokumen, gambar, media, dan arsip. Daftar
 * izin, bukan daftar larangan: .sh, .py, dan banyak jenis lain langsung menjalankan isinya di
 * Windows bila Git atau Python terpasang.
 */
const OPENABLE =
  /\.(txt|log|md|csv|tsv|json|ya?ml|toml|xml|ini|conf|cfg|sql|pdf|png|jpe?g|gif|webp|bmp|tiff?|heic|avif|mp3|wav|ogg|flac|m4a|mp4|m4v|mkv|webm|mov|avi|docx|xlsx|pptx|odt|ods|odp|zip|gz|tgz|tar|bz2|xz|zst|7z|rar)$/i

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String).filter(Boolean) : []

async function pick(options: OpenDialogOptions): Promise<string[]> {
  const window = BrowserWindow.getFocusedWindow()
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  return result.canceled ? [] : result.filePaths
}

/** Hanya file/folder yang benar-benar ada di komputer ini yang boleh dibuka atau ditampilkan. */
async function localPath(path: unknown): Promise<string> {
  const value = String(path ?? '')
  if (!value || !(await stat(value).catch(() => null)))
    throw new Error(t('{path} tidak ada di komputer ini.', { path: value }))
  return value
}

export function registerFilesIpc(files: FileService): void {
  const ch = IpcChannels.files
  handle(ch.list, (hostId: string, path: string | null, orHome?: boolean) =>
    files.list(
      String(hostId),
      path === null || path === undefined ? null : String(path),
      orHome === true
    )
  )
  handle(ch.mkdir, (hostId: string, dir: string, name: string) =>
    files.makeDir(String(hostId), String(dir), String(name))
  )
  handle(ch.rename, (hostId: string, path: string, name: string) =>
    files.rename(String(hostId), String(path), String(name))
  )
  handle(ch.remove, (hostId: string, paths: string[]) =>
    files.remove(String(hostId), strings(paths))
  )
  handle(ch.readText, (hostId: string, path: string) =>
    files.readText(String(hostId), String(path))
  )
  handle(ch.writeText, (hostId: string, path: string, content: string, mtime?: number) =>
    files.writeText(
      String(hostId),
      String(path),
      String(content ?? ''),
      typeof mtime === 'number' ? mtime : undefined
    )
  )
  handle(ch.upload, (request: UploadRequest) =>
    files.upload({
      hostId: String(request?.hostId),
      localPaths: strings(request?.localPaths),
      remoteDir: String(request?.remoteDir),
      overwrite: request?.overwrite === true
    })
  )
  handle(ch.download, (request: DownloadRequest) =>
    files.download({
      hostId: String(request?.hostId),
      remotePaths: strings(request?.remotePaths),
      localDir: String(request?.localDir)
    })
  )
  handle(ch.transfers, () => files.transfers())
  handle(ch.cancel, (id: string) => files.cancel(String(id)))
  handle(ch.retry, (id: string, overwrite?: boolean) => files.retry(String(id), overwrite === true))
  handle(ch.clearFinished, () => files.clearFinished())
  handle(ch.pickUpload, (kind: 'file' | 'folder') =>
    pick({
      title: kind === 'folder' ? t('Pilih folder untuk diunggah') : t('Pilih file untuk diunggah'),
      properties: [
        kind === 'folder' ? 'openDirectory' : 'openFile',
        'multiSelections',
        // Finder menyembunyikan .env dan .htaccess; dialog Windows sudah menampilkannya.
        ...(process.platform === 'darwin' ? ['showHiddenFiles' as const] : [])
      ]
    })
  )
  handle(ch.pickFolder, async (current?: string) => {
    const [folder] = await pick({
      title: t('Pilih folder untuk menyimpan unduhan'),
      defaultPath: current ? String(current) : userFolder('downloads'),
      properties: ['openDirectory', 'createDirectory']
    })
    return folder ?? null
  })
  handle(ch.defaultDownloadDir, () => userFolder('downloads'))
  handle(ch.reveal, async (path: string) => shell.showItemInFolder(await localPath(path)))
  handle(ch.openLocal, async (path: string) => {
    const file = await localPath(path)
    // Selain jenis yang aman, file hanya ditampilkan di foldernya.
    if (!OPENABLE.test(file)) return shell.showItemInFolder(file)
    const error = await shell.openPath(file)
    if (error) throw new Error(error)
  })
  handle(ch.reset, (hostId: string) => files.reset(String(hostId)))
}
