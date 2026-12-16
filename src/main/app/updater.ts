import { app } from 'electron'
import electronUpdater from 'electron-updater'
import { IpcChannels } from '@shared/ipc'
import type { UpdateStatus } from '@shared/types'
import { windowEventBus } from './event-bus'

/** Halaman rilis, juga sumber update (lihat `publish` di electron-builder.yml). */
export const RELEASE_URL = 'https://github.com/IrfanArsyad/seasible/releases/latest'

/** Cek ulang berkala selama aplikasi terbuka. */
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000
const FIRST_CHECK_MS = 15_000

const { autoUpdater } = electronUpdater

/**
 * Update otomatis dari GitHub Releases. Versi installer mengunduh sendiri lalu menawarkan
 * restart; versi portable hanya memberi tahu ada versi baru dan menautkan halaman rilis.
 */
class Updater {
  private status: UpdateStatus = {
    state: 'idle',
    current: app.getVersion(),
    releaseUrl: RELEASE_URL
  }

  /** Portable tidak bisa menimpa dirinya sendiri; electron-builder mengisi variabel ini. */
  private readonly portable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR)

  start(): void {
    if (!app.isPackaged) {
      this.set({ state: 'unsupported' })
      return
    }
    autoUpdater.autoDownload = !this.portable
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.on('checking-for-update', () => this.set({ state: 'checking', error: undefined }))
    autoUpdater.on('update-not-available', () => this.set({ state: 'latest' }))
    autoUpdater.on('update-available', (info) =>
      this.set({
        state: this.portable ? 'available' : 'downloading',
        version: info.version,
        percent: 0,
        manual: this.portable
      })
    )
    autoUpdater.on('download-progress', (progress) =>
      this.set({ state: 'downloading', percent: Math.round(progress.percent) })
    )
    autoUpdater.on('update-downloaded', (info) =>
      this.set({ state: 'ready', version: info.version, percent: 100 })
    )
    autoUpdater.on('error', (error) =>
      this.set({ state: 'error', error: error instanceof Error ? error.message : String(error) })
    )
    setTimeout(() => void this.check(), FIRST_CHECK_MS)
    setInterval(() => void this.check(), CHECK_EVERY_MS).unref()
  }

  get(): UpdateStatus {
    return this.status
  }

  async check(): Promise<UpdateStatus> {
    if (!app.isPackaged) return this.status
    // Jangan ganggu unduhan yang sedang berjalan atau update yang siap dipasang.
    if (this.status.state === 'downloading' || this.status.state === 'ready') return this.status
    try {
      await autoUpdater.checkForUpdates()
    } catch (error) {
      this.set({ state: 'error', error: error instanceof Error ? error.message : String(error) })
    }
    return this.status
  }

  install(): void {
    if (this.status.state !== 'ready') throw new Error('Belum ada update yang siap dipasang.')
    // Pasang tanpa jendela installer, lalu buka lagi aplikasinya.
    autoUpdater.quitAndInstall(true, true)
  }

  private set(patch: Partial<UpdateStatus>): void {
    this.status = { ...this.status, ...patch }
    windowEventBus.emit(IpcChannels.app.updateChanged, this.status)
  }
}

export const updater = new Updater()
