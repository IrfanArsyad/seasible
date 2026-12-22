import { BrowserWindow, nativeTheme, shell } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import { applyWindowTheme, titleBarOverlay, WINDOW_BACKGROUND } from '../ipc/app.ipc'
import icon from '../../../resources/icon.png?asset'

/** `hidden`: dijalankan otomatis saat login, jendela tetap di tray sampai dibuka pengguna. */
export function createMainWindow({ hidden = false } = {}): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'Seasible',
    backgroundColor: nativeTheme.shouldUseDarkColors
      ? WINDOW_BACKGROUND.dark
      : WINDOW_BACKGROUND.light,
    autoHideMenuBar: true,
    // Bilah judul digambar aplikasi sendiri (logo, cari, tema); tombol jendela tetap milik
    // Windows lewat overlay, jadi snap layout dan perilaku bawaannya tetap jalan.
    titleBarStyle: 'hidden',
    ...(process.platform === 'darwin'
      ? { trafficLightPosition: { x: 14, y: 13 } }
      : { titleBarOverlay: titleBarOverlay(nativeTheme.shouldUseDarkColors) }),
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // Tema "ikuti sistem": warna tombol jendela ikut berganti saat Windows ganti tema.
  const onThemeUpdated = (): void => applyWindowTheme(window)
  nativeTheme.on('updated', onThemeUpdated)
  window.on('closed', () => nativeTheme.off('updated', onThemeUpdated))

  window.on('ready-to-show', () => {
    if (!hidden) window.show()
  })

  // Link eksternal dibuka di browser, bukan di jendela aplikasi.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}
