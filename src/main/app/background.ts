import {
  app,
  Menu,
  nativeImage,
  Notification,
  Tray,
  type BrowserWindow,
  type MenuItemConstructorOptions
} from 'electron'
import type { BackgroundSettings, ServerAlert, UpdateStatus } from '@shared/types'
import type { AlertService } from '../services/alert.service'
import type { SettingsService } from '../services/settings.service'
import icon from '../../../resources/icon.png?asset'
import { onLocaleChange, t } from './locale'
import { updater } from './updater'

/**
 * Seasible di latar: menutup jendela menyembunyikannya ke tray supaya pemantauan server tetap
 * berjalan, dan opsi berjalan otomatis saat masuk Windows (langsung tersembunyi di tray).
 */

/** Argumen yang dipakai saat dijalankan otomatis oleh Windows. */
const HIDDEN_ARG = '--hidden'

export interface BackgroundDeps {
  settings: SettingsService
  alerts: AlertService
  /** Munculkan jendela utama. */
  focus: () => void
}

let current: BackgroundSettings = { runInBackground: true, startAtLogin: false }
let quitting = false
let tray: Tray | null = null
let hintShown = false
let alerts: ServerAlert[] = []
let deps: BackgroundDeps | null = null
let update: UpdateStatus | null = null
/** Versi dan tahap update yang sudah diberitahukan, supaya notifikasi tidak berulang. */
const announced = new Set<string>()

/** Dijalankan otomatis saat login: jendela tidak perlu muncul. */
export function launchedHidden(): boolean {
  return process.argv.includes(HIDDEN_ARG)
}

/** Apakah jendela boleh tetap tersembunyi saat start (dibaca setelah setelan dimuat). */
export function shouldStartHidden(): boolean {
  return launchedHidden() && current.runInBackground
}

export async function installBackground(options: BackgroundDeps): Promise<void> {
  deps = options
  app.on('before-quit', () => {
    quitting = true
  })
  onLocaleChange(() => refreshTray())
  options.alerts.onChange((list) => {
    alerts = list
    refreshTray()
  })
  options.settings.onChange((s) => apply(s.background))
  updater.onChange(onUpdate)
  apply((await options.settings.getSettings()).background)
}

/** Tutup jendela berarti sembunyikan ke tray, kecuali aplikasi memang sedang keluar. */
export function keepAliveOnClose(window: BrowserWindow): void {
  window.on('close', (event) => {
    if (quitting || !current.runInBackground) return
    event.preventDefault()
    window.hide()
    if (!hintShown && Notification.isSupported()) {
      hintShown = true
      new Notification({
        title: t('Seasible tetap berjalan'),
        body: t(
          'Pemantauan server tetap aktif di tray. Klik kanan ikon Seasible lalu pilih Keluar untuk menutup sepenuhnya.'
        )
      }).show()
    }
  })
}

/**
 * Versi baru diberitahukan lewat notifikasi Windows juga, karena jendela bisa tersembunyi di
 * tray berjam-jam. Di dalam jendela, dialog update muncul sendiri.
 */
function onUpdate(status: UpdateStatus): void {
  update = status
  refreshTray()
  if (status.state !== 'available' && status.state !== 'ready') return
  const key = `${status.state}:${status.version}`
  if (announced.has(key) || !Notification.isSupported()) return
  announced.add(key)
  const notification = new Notification(
    status.state === 'ready'
      ? {
          title: t('Update Seasible {version} siap dipasang', { version: status.version ?? '' }),
          body: t('Klik untuk membuka Seasible lalu restart. Bisa juga lewat menu ikon tray.')
        }
      : {
          title: t('Seasible {version} tersedia', { version: status.version ?? '' }),
          body: t('Anda memakai {current}. Klik untuk melihat perubahan dan memperbarui.', {
            current: status.current
          })
        }
  )
  notification.on('click', () => deps?.focus())
  notification.show()
}

/** Item update di menu tray: tawaran versi baru, pasang, atau cek manual. */
function updateItems(): MenuItemConstructorOptions[] {
  if (!app.isPackaged) return []
  if (update?.state === 'ready') {
    return [
      {
        label: t('Restart & pasang update {version}', { version: update.version ?? '' }),
        click: () => {
          try {
            updater.install()
          } catch {
            deps?.focus()
          }
        }
      }
    ]
  }
  if (update?.state === 'available' || update?.state === 'downloading') {
    return [
      {
        label: t('Update {version} tersedia', { version: update.version ?? '' }),
        click: () => deps?.focus()
      }
    ]
  }
  return [{ label: t('Cek update'), click: () => void updater.check() }]
}

function apply(next: BackgroundSettings): void {
  current = next
  applyLoginItem(next)
  if (next.runInBackground) ensureTray()
  else {
    tray?.destroy()
    tray = null
  }
}

function applyLoginItem(settings: BackgroundSettings): void {
  // Saat pengembangan, yang terdaftar justru electron.exe: jangan sentuh startup Windows.
  if (!app.isPackaged || process.platform === 'linux') return
  // Versi portable berjalan dari folder sementara; daftarkan file .exe aslinya.
  const path = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
  const want = settings.startAtLogin && settings.runInBackground
  try {
    app.setLoginItemSettings({ openAtLogin: want, path, args: want ? [HIDDEN_ARG] : [] })
  } catch {
    // Kebijakan sistem bisa menolak; aplikasi tetap berjalan normal.
  }
}

function ensureTray(): void {
  if (tray) return
  const image = nativeImage.createFromPath(icon).resize({ width: 16, height: 16 })
  tray = new Tray(image)
  tray.on('click', () => deps?.focus())
  tray.on('double-click', () => deps?.focus())
  refreshTray()
}

function refreshTray(): void {
  if (!tray || !deps) return
  const status = alerts.length
    ? t('{n} masalah server', { n: alerts.length })
    : t('Semua server normal')
  tray.setToolTip(`Seasible · ${status}`)
  const issues = alerts.slice(0, 5).map((a) => ({ label: a.title, enabled: false }))
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: t('Buka Seasible'), click: () => deps?.focus() },
      { type: 'separator' },
      { label: status, enabled: false },
      ...issues,
      {
        label: t('Cek server sekarang'),
        click: () => void deps?.alerts.check().catch(() => undefined)
      },
      { type: 'separator' },
      ...updateItems(),
      { label: t('Keluar'), click: () => app.quit() }
    ])
  )
}
