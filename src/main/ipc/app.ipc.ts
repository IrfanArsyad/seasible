import { cpSync, existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, nativeTheme } from 'electron'
import { IpcChannels } from '@shared/ipc'
import type { ThemePreference } from '@shared/types'
import type { Locale } from '@shared/i18n'
import { applyBundle, buildBundle, parseBundle, summarize } from '../app/config-bundle'
import { logRendererError } from '../app/crash-guard'
import { setLocale, t } from '../app/locale'
import { userFolder } from '../app/paths'
import { updater } from '../app/updater'
import { findChats, sendTelegram } from '../monitoring/telegram'
import type { AlertService } from '../services/alert.service'
import type { SettingsService } from '../services/settings.service'
import { handle } from './handle'

const THEMES: ThemePreference[] = ['system', 'light', 'dark']

/** Warna latar jendela, sama dengan `--color-background` di app.css. */
export const WINDOW_BACKGROUND = { dark: '#0a0a0a', light: '#ffffff' }

/** Tinggi bilah judul aplikasi; tombol minimize/maximize/close Windows digambar di atasnya. */
export const TITLE_BAR_HEIGHT = 40

export function titleBarOverlay(dark: boolean): Electron.TitleBarOverlayOptions {
  return {
    color: dark ? WINDOW_BACKGROUND.dark : WINDOW_BACKGROUND.light,
    symbolColor: dark ? '#d4d4d4' : '#404040',
    height: TITLE_BAR_HEIGHT
  }
}

/** Samakan warna latar jendela dan tombol jendela dengan tema yang sedang aktif. */
export function applyWindowTheme(window: BrowserWindow): void {
  const dark = nativeTheme.shouldUseDarkColors
  window.setBackgroundColor(dark ? WINDOW_BACKGROUND.dark : WINDOW_BACKGROUND.light)
  if (process.platform !== 'darwin') {
    try {
      window.setTitleBarOverlay(titleBarOverlay(dark))
    } catch {
      // Jendela tanpa overlay (mis. saat pengujian): cukup warna latarnya.
    }
  }
}

export function registerAppIpc(alerts: AlertService, settings: SettingsService): void {
  handle(IpcChannels.app.logError, (detail: string) => logRendererError(String(detail ?? '')))
  handle(IpcChannels.app.setTheme, (theme: ThemePreference) => {
    nativeTheme.themeSource = THEMES.includes(theme) ? theme : 'system'
    for (const window of BrowserWindow.getAllWindows()) applyWindowTheme(window)
  })
  handle(IpcChannels.app.setLocale, (locale: Locale) => setLocale(locale))
  handle(IpcChannels.app.updateStatus, () => updater.get())
  handle(IpcChannels.app.checkUpdate, () => updater.check())
  handle(IpcChannels.app.downloadUpdate, () => updater.download())
  handle(IpcChannels.app.installUpdate, () => updater.install())
  handle(IpcChannels.app.alertsList, () => alerts.list())
  handle(IpcChannels.app.alertsCheck, () => alerts.check())
  const telegramToken = async (token?: string): Promise<string> => {
    const value = String(token ?? '').trim() || (await settings.getTelegramToken())
    if (!value) throw new Error(t('Isi token bot Telegram dulu.'))
    return value
  }
  handle(IpcChannels.app.telegramTest, async (chatId: string, token?: string) => {
    const id = String(chatId ?? '').trim()
    if (!id)
      throw new Error(t('Isi chat ID dulu, atau tekan "Cari chat" setelah mengirim pesan ke bot.'))
    await sendTelegram(
      await telegramToken(token),
      id,
      `✅ ${t('Seasible terhubung. Notifikasi server akan dikirim ke chat ini.')}`
    )
  })
  handle(IpcChannels.app.telegramChats, async (token?: string) =>
    findChats(await telegramToken(token))
  )
  registerConfigIpc()
}

const filters = (): { name: string; extensions: string[] }[] => [
  { name: t('Konfigurasi Seasible'), extensions: ['json'] }
]

function registerConfigIpc(): void {
  const root = (): string => app.getPath('userData')

  handle(IpcChannels.app.configExport, async () => {
    const stamp = new Date().toISOString().slice(0, 10)
    const window = BrowserWindow.getFocusedWindow()
    const options = {
      title: t('Ekspor konfigurasi'),
      defaultPath: join(userFolder('documents'), `seasible-konfigurasi-${stamp}.json`),
      filters: filters()
    }
    const picked = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)
    if (picked.canceled || !picked.filePath) return null
    const bundle = await buildBundle(root(), app.getVersion())
    await writeFile(picked.filePath, JSON.stringify(bundle, null, 2), 'utf8')
    return { path: picked.filePath, summary: summarize(bundle) }
  })

  handle(IpcChannels.app.configPreview, async () => {
    const window = BrowserWindow.getFocusedWindow()
    const options = {
      title: t('Impor konfigurasi'),
      filters: filters(),
      properties: ['openFile' as const]
    }
    const picked = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    const path = picked.filePaths[0]
    if (picked.canceled || !path) return null
    const bundle = parseBundle(await readFile(path, 'utf8'))
    return {
      path,
      exportedAt: bundle.exportedAt,
      appVersion: bundle.appVersion,
      summary: summarize(bundle)
    }
  })

  handle(IpcChannels.app.configImport, async (path: string) => {
    const bundle = parseBundle(await readFile(String(path), 'utf8'))
    // Data sekarang dicadangkan dulu supaya impor yang salah bisa dikembalikan.
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    const backup = join(root(), 'backups', `sebelum-impor-${stamp}`)
    for (const dir of ['data', 'workspace']) {
      const from = join(root(), dir)
      if (existsSync(from)) cpSync(from, join(backup, dir), { recursive: true })
    }
    await applyBundle(root(), bundle)
    // Service menyimpan data di memori; buka ulang supaya semuanya membaca data baru.
    setTimeout(() => {
      app.relaunch()
      app.quit()
    }, 300)
  })
}
