import { Menu, type BrowserWindow } from 'electron'
import { is } from '@electron-toolkit/utils'

/**
 * Semua tombol harus sampai ke halaman, terutama ke terminal SSH: Ctrl+W, Ctrl+R, Ctrl+-,
 * Alt+huruf, dan sebagainya milik shell di server. Menu bawaan Electron memakainya sebagai
 * akselerator (tutup jendela, muat ulang, zoom) dan menekan Alt memunculkan menu, jadi menu itu
 * dilepas. Di macOS menu tetap ada karena salin/tempel di sana bergantung pada menu Edit.
 */
export function installAppMenu(): void {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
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
