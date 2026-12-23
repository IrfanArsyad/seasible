import {
  app,
  Menu,
  nativeImage,
  Tray,
  type BrowserWindow,
  type MenuItemConstructorOptions,
  type NativeImage
} from 'electron'
import type { BackgroundSettings, ServerAlert, UpdateStatus } from '@shared/types'
import type { AlertService } from '../services/alert.service'
import type { SettingsService } from '../services/settings.service'
import icon from '../../../resources/icon.png?asset'
import { onLocaleChange, t } from './locale'
import { requestNotifications, showNotification } from './notify'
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
  /** Tampilkan pesan kesalahan di dalam aplikasi. */
  warn: (message: string) => void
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
function launchedHidden(): boolean {
  // macOS tidak meneruskan argumen ke aplikasi yang dibuka saat login.
  if (process.platform === 'darwin') return app.getLoginItemSettings().wasOpenedAtLogin
  return process.argv.includes(HIDDEN_ARG)
}

/** Apakah jendela boleh tetap tersembunyi saat start (dibaca setelah setelan dimuat). */
export function shouldStartHidden(): boolean {
  return launchedHidden() && current.runInBackground
}

export async function installBackground(options: BackgroundDeps): Promise<void> {
  deps = options
  requestNotifications()
  app.on('before-quit', () => {
    quitting = true
  })
  onLocaleChange(() => refreshTray())
  options.alerts.onChange((list) => {
    // Refresh Monitoring mengabari beberapa detik sekali; menu tray cukup dibuat ulang bila isinya beda.
    const same = list.map((a) => a.title).join('\n') === alerts.map((a) => a.title).join('\n')
    alerts = list
    if (!same) refreshTray()
  })
  options.settings.onChange((s) => {
    const changed = s.background.startAtLogin !== current.startAtLogin
    apply(s.background)
    if (changed && loginItemRefused(s.background))
      options.warn(
        t(
          'macOS belum mengizinkan Seasible berjalan saat login. Aktifkan di System Settings > General > Login Items.'
        )
      )
  })
  updater.onChange(onUpdate)
  apply((await options.settings.getSettings()).background)
}

/** Tutup jendela berarti sembunyikan ke tray, kecuali aplikasi memang sedang keluar. */
export function keepAliveOnClose(window: BrowserWindow): void {
  window.on('close', (event) => {
    if (quitting || !current.runInBackground) return
    event.preventDefault()
    hide(window)
    if (hintShown) return
    hintShown = true
    showNotification({
      title: t('Seasible tetap berjalan'),
      body:
        process.platform === 'darwin'
          ? t(
              'Pemantauan server tetap aktif. Klik ikon Seasible di menu bar lalu pilih Keluar untuk menutup sepenuhnya.'
            )
          : t(
              'Pemantauan server tetap aktif di tray. Klik kanan ikon Seasible lalu pilih Keluar untuk menutup sepenuhnya.'
            )
    })
  })
}

function hide(window: BrowserWindow): void {
  if (process.platform !== 'darwin' || !window.isFullScreen()) {
    window.hide()
    return
  }
  // Di macOS, jendela layar penuh yang langsung disembunyikan meninggalkan layar hitam.
  window.once('leave-full-screen', () => window.hide())
  window.setFullScreen(false)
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
  if (announced.has(key)) return
  announced.add(key)
  showNotification(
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
        },
    () => deps?.focus()
  )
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
    if (process.platform === 'darwin') {
      // Setiap pendaftaran memunculkan pemberitahuan macOS, jadi hanya bila berubah.
      const { openAtLogin, status } = app.getLoginItemSettings()
      if (openAtLogin !== want && !(want && status === 'requires-approval'))
        app.setLoginItemSettings({ openAtLogin: want })
      return
    }
    app.setLoginItemSettings({ openAtLogin: want, path, args: want ? [HIDDEN_ARG] : [] })
  } catch {
    // Kebijakan sistem bisa menolak; aplikasi tetap berjalan normal.
  }
}

/** macOS bisa menunda atau menolak pendaftaran tanpa pesan apa pun. */
function loginItemRefused(settings: BackgroundSettings): boolean {
  if (process.platform !== 'darwin' || !app.isPackaged) return false
  if (!settings.startAtLogin || !settings.runInBackground) return false
  return app.getLoginItemSettings().status !== 'enabled'
}

function trayImage(): NativeImage {
  const source = nativeImage.createFromPath(icon)
  if (process.platform !== 'darwin') return source.resize({ width: 16, height: 16 })
  // Menu bar macOS: sertakan ukuran ganda supaya tetap tajam di layar Retina.
  const image = nativeImage.createEmpty()
  for (const scaleFactor of [1, 2])
    image.addRepresentation({
      scaleFactor,
      buffer: source.resize({ width: 18 * scaleFactor, height: 18 * scaleFactor }).toPNG()
    })
  return image
}

function ensureTray(): void {
  if (tray) return
  tray = new Tray(trayImage())
  // Di macOS klik biasa sudah membuka menunya; jendela tidak perlu ikut muncul.
  if (process.platform !== 'darwin') {
    tray.on('click', () => deps?.focus())
    tray.on('double-click', () => deps?.focus())
  }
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
