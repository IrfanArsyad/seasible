import { BrowserWindow, nativeTheme } from 'electron'
import { IpcChannels } from '@shared/ipc'
import type { ThemePreference } from '@shared/types'
import { updater } from '../app/updater'
import type { AlertService } from '../services/alert.service'
import { handle } from './handle'

const THEMES: ThemePreference[] = ['system', 'light', 'dark']

/** Warna latar jendela, sama dengan `--color-background` di app.css. */
export const WINDOW_BACKGROUND = { dark: '#0a101c', light: '#f5f7fa' }

export function registerAppIpc(alerts: AlertService): void {
  handle(IpcChannels.app.setTheme, (theme: ThemePreference) => {
    nativeTheme.themeSource = THEMES.includes(theme) ? theme : 'system'
    const color = nativeTheme.shouldUseDarkColors ? WINDOW_BACKGROUND.dark : WINDOW_BACKGROUND.light
    for (const window of BrowserWindow.getAllWindows()) window.setBackgroundColor(color)
  })
  handle(IpcChannels.app.updateStatus, () => updater.get())
  handle(IpcChannels.app.checkUpdate, () => updater.check())
  handle(IpcChannels.app.downloadUpdate, () => updater.download())
  handle(IpcChannels.app.installUpdate, () => updater.install())
  handle(IpcChannels.app.alertsList, () => alerts.list())
  handle(IpcChannels.app.alertsCheck, () => alerts.check())
}
