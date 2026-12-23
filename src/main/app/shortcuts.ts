import { Menu, type BrowserWindow } from 'electron'
import { is } from '@electron-toolkit/utils'
import { onLocaleChange, t } from './locale'

/**
 * Semua tombol harus sampai ke halaman, terutama ke terminal SSH: Ctrl+W, Ctrl+R, Ctrl+-,
 * Alt+huruf, dan sebagainya milik shell di server. Menu bawaan Electron memakainya sebagai
 * akselerator (tutup jendela, muat ulang, zoom) dan menekan Alt memunculkan menu, jadi menu itu
 * dilepas. Di macOS salin dan tempel bergantung pada menu Edit, jadi menunya dibuat sendiri:
 * hanya yang perlu, tanpa muat ulang dan zoom.
 */
export function installAppMenu(): void {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null)
    return
  }
  Menu.setApplicationMenu(macMenu())
  onLocaleChange(() => Menu.setApplicationMenu(macMenu()))
}

function macMenu(): Menu {
  return Menu.buildFromTemplate([
    {
      label: 'Seasible',
      submenu: [
        { role: 'about', label: t('Tentang Seasible') },
        { type: 'separator' },
        { role: 'hide', label: t('Sembunyikan Seasible') },
        { role: 'hideOthers', label: t('Sembunyikan yang lain') },
        { role: 'unhide', label: t('Tampilkan semua') },
        { type: 'separator' },
        { role: 'quit', label: t('Keluar') }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo', label: t('Urungkan') },
        { role: 'redo', label: t('Kerjakan lagi') },
        { type: 'separator' },
        { role: 'cut', label: t('Potong') },
        { role: 'copy', label: t('Salin') },
        { role: 'paste', label: t('Tempel') },
        { role: 'selectAll', label: t('Pilih semua') }
      ]
    },
    {
      role: 'window',
      label: t('Jendela'),
      submenu: [
        { role: 'minimize', label: t('Kecilkan') },
        { role: 'close', label: t('Tutup jendela') }
      ]
    }
  ])
}

/** Tanpa menu, DevTools saat pengembangan dibuka lewat F12. Tombol lain tidak dicegat. */
export function watchWindowShortcuts(window: BrowserWindow): void {
  if (!is.dev) return
  const { webContents } = window
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.code !== 'F12') return
    event.preventDefault()
    if (webContents.isDevToolsOpened()) webContents.closeDevTools()
    else webContents.openDevTools({ mode: 'undocked' })
  })
}
