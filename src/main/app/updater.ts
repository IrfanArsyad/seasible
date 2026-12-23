import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import electronUpdater from 'electron-updater'
import { IpcChannels } from '@shared/ipc'
import type { UpdateStatus } from '@shared/types'
import { windowEventBus } from './event-bus'
import { t } from './locale'
import { isNoRelease, updateErrorMessage } from './update-error'

/**
 * Halaman rilis, juga sumber update (lihat `publish` di electron-builder.yml). Repo kode
 * private, jadi installer diterbitkan ke repo publik terpisah yang hanya berisi rilis.
 */
export const RELEASE_URL = 'https://github.com/IrfanArsyad/seasible/releases/latest'

/** Folder data pengguna yang dicadangkan sebelum update dipasang. */
const BACKUP_DIRS = ['data', 'workspace']
const KEEP_BACKUPS = 3

/** Catatan rilis dari GitHub (HTML atau teks) jadi teks biasa yang ringkas. */
function plainNotes(notes: unknown): string | undefined {
  const raw = Array.isArray(notes)
    ? notes.map((n: { note?: string | null }) => n.note ?? '').join('\n')
    : typeof notes === 'string'
      ? notes
      : ''
  const text = raw
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text ? text.slice(0, 4000) : undefined
}

/** Cek ulang berkala selama aplikasi terbuka. */
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000
const FIRST_CHECK_MS = 15_000

const { autoUpdater } = electronUpdater

/**
 * Update dari GitHub Releases dengan persetujuan pengguna: versi baru diberitahukan dulu,
 * diunduh setelah pengguna setuju, lalu dipasang saat pengguna memilih restart (atau saat
 * aplikasi ditutup). Data pengguna di userData tidak disentuh installer dan dicadangkan
 * sebelum pemasangan. Versi portable hanya diberi tautan ke halaman rilis.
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
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.on('checking-for-update', () => this.set({ state: 'checking', error: undefined }))
    autoUpdater.on('update-not-available', () => this.set({ state: 'latest' }))
    autoUpdater.on('update-available', (info) =>
      this.set({
        state: 'available',
        version: info.version,
        notes: plainNotes(info.releaseNotes),
        date: info.releaseDate,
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
    autoUpdater.on('error', (error) => this.failed(error))
    setTimeout(() => void this.check(), FIRST_CHECK_MS)
    setInterval(() => void this.check(), CHECK_EVERY_MS).unref()
  }

  get(): UpdateStatus {
    return this.status
  }

  async check(): Promise<UpdateStatus> {
    if (!app.isPackaged) return this.status
    // Jangan ganggu tawaran, unduhan, atau update yang siap dipasang.
    if (['available', 'downloading', 'ready'].includes(this.status.state)) return this.status
    try {
      await autoUpdater.checkForUpdates()
    } catch (error) {
      this.failed(error)
    }
    return this.status
  }

  /** Pengguna setuju: unduh versi baru. */
  async download(): Promise<UpdateStatus> {
    if (this.status.state === 'ready' || this.status.state === 'downloading') return this.status
    if (this.status.state !== 'available') throw new Error(t('Tidak ada versi baru untuk diunduh.'))
    if (this.portable) throw new Error(t('Versi portable diperbarui manual dari halaman rilis.'))
    this.set({ state: 'downloading', percent: 0, error: undefined })
    autoUpdater.downloadUpdate().catch((error: unknown) => this.failed(error))
    return this.status
  }

  install(): void {
    if (this.status.state !== 'ready') throw new Error(t('Belum ada update yang siap dipasang.'))
    this.backup()
    // Pasang tanpa jendela installer, lalu buka lagi aplikasinya.
    autoUpdater.quitAndInstall(true, true)
  }

  /**
   * Cadangkan data pengguna (server, token terenkripsi, workflow, playbook, riwayat chat)
   * sebelum memasang. Installer tidak menyentuh folder ini; cadangan untuk berjaga-jaga.
   */
  private backup(): void {
    try {
      const root = app.getPath('userData')
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
      const target = join(root, 'backups', `sebelum-${this.status.version ?? 'update'}-${stamp}`)
      for (const dir of BACKUP_DIRS) {
        const from = join(root, dir)
        if (existsSync(from)) cpSync(from, join(target, dir), { recursive: true })
      }
      // Simpan beberapa cadangan terakhir saja.
      const all = readdirSync(join(root, 'backups'))
        .filter((d) => d.startsWith('sebelum-'))
        .sort()
      for (const old of all.slice(0, Math.max(0, all.length - KEEP_BACKUPS)))
        rmSync(join(root, 'backups', old), { recursive: true, force: true })
    } catch {
      // Cadangan gagal tidak boleh menghalangi update; data asli tetap di tempatnya.
    }
  }

  /** Belum ada rilis berarti tidak ada versi baru; selain itu tampilkan alasannya. */
  private failed(error: unknown): void {
    if (isNoRelease(error) && this.status.state !== 'downloading') {
      this.set({ state: 'latest', error: undefined })
    } else {
      this.set({ state: 'error', error: updateErrorMessage(error) })
    }
  }

  private readonly listeners: ((status: UpdateStatus) => void)[] = []

  /** Dipakai tray dan notifikasi Windows, yang tetap jalan saat jendela tersembunyi. */
  onChange(listener: (status: UpdateStatus) => void): void {
    this.listeners.push(listener)
  }

  private set(patch: Partial<UpdateStatus>): void {
    this.status = { ...this.status, ...patch }
    windowEventBus.emit(IpcChannels.app.updateChanged, this.status)
    for (const listener of this.listeners) listener(this.status)
  }
}

export const updater = new Updater()
