import { app, BrowserWindow, dialog } from 'electron'
import { electronApp } from '@electron-toolkit/utils'
import { toMessage } from '@shared/errors'
import { createContainer } from './app/container'
import { installCrashGuard } from './app/crash-guard'
import { migrateLegacyData } from './app/migrate'
import { updater } from './app/updater'
import { t } from './app/locale'
import { installBackground, keepAliveOnClose, shouldStartHidden } from './app/background'
import {
  acquireGlobalLock,
  acquireSingleInstance,
  focusMainWindow,
  releaseGlobalLock
} from './app/single-instance'
import { installAppMenu, watchWindowShortcuts } from './app/shortcuts'
import { createMainWindow } from './app/window'
import { registerIpc } from './ipc'

if (acquireSingleInstance()) start()

function start(): void {
  installCrashGuard()
  // Harus sebelum Electron siap, lihat keterangan di migrate.ts.
  migrateLegacyData()

  app.whenReady().then(async () => {
    // Instance lain (misalnya build lama atau folder data berbeda) sudah terbuka: munculkan itu.
    if (!(await acquireGlobalLock())) {
      app.exit(0)
      return
    }
    app.on('will-quit', releaseGlobalLock)
    electronApp.setAppUserModelId('com.seasible.app')
    installAppMenu()
    app.on('browser-window-created', (_, window) => watchWindowShortcuts(window))

    try {
      const container = await createContainer()
      registerIpc(container)
      container.alerts.start()
      await installBackground({
        settings: container.settings,
        alerts: container.alerts,
        focus: focusMainWindow
      })
      app.on('before-quit', () => {
        container.runs.cancelAll()
        container.alerts.stop()
        container.monitoring.stop()
        container.terminal.closeAll()
        container.files.dispose()
      })
    } catch (error) {
      dialog.showErrorBox(t('Seasible gagal dimulai'), toMessage(error))
      app.quit()
      return
    }

    keepAliveOnClose(createMainWindow({ hidden: shouldStartHidden() }))
    updater.start()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) keepAliveOnClose(createMainWindow())
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
