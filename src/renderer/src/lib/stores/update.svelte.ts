import type { Unsubscribe } from '@shared/ipc'
import type { UpdateStatus } from '@shared/types'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import { toast } from './toast.svelte'

/** Status update aplikasi dari GitHub Releases. */
class UpdateStore {
  status = $state.raw<UpdateStatus | null>(null)
  checking = $state(false)
  /** Dialog konfirmasi update terbuka. */
  dialogOpen = $state(false)
  /** Versi yang ditunda pengguna ("Nanti"): tidak ditawarkan otomatis lagi sampai aplikasi dibuka ulang. */
  private postponed = ''

  /** Dengarkan status dari main process. Panggil sekali di root aplikasi. */
  connect(): Unsubscribe {
    void api.app.updateStatus().then((status) => this.apply(status))
    return api.app.onUpdate((status) => this.apply(status))
  }

  /** Tawarkan dialog saat versi baru ditemukan atau selesai diunduh. */
  private apply(status: UpdateStatus): void {
    const before = this.status?.state
    this.status = status
    // Versi baru ditawarkan sekali per sesi (kecuali ditunda); unduhan selesai selalu diberitahu.
    if (status.state === 'available' && before !== 'available' && status.version !== this.postponed)
      this.dialogOpen = true
    if (status.state === 'ready' && before !== 'ready') this.dialogOpen = true
    if (status.state === 'error' && before === 'downloading')
      toast.error(t('Gagal mengunduh update'), status.error)
  }

  /** Buka dialog lagi, misalnya dari tombol di sidebar. */
  open(): void {
    this.dialogOpen = true
  }

  /** Tunda: tutup dialog; tombol di sidebar tetap ada. */
  postpone(): void {
    this.postponed = this.status?.version ?? ''
    this.dialogOpen = false
  }

  /** Setuju update: unduh versi baru. */
  async download(): Promise<void> {
    this.status = await api.app.downloadUpdate()
  }

  /** Cek manual; hasil "sudah terbaru" atau error diberi tahu lewat toast. */
  async check(): Promise<void> {
    this.checking = true
    try {
      const status = await api.app.checkUpdate()
      this.status = status
      if (status.state === 'unsupported')
        toast.info(t('Update otomatis hanya untuk versi terpasang.'))
      else if (status.state === 'latest')
        toast.success(
          t('Seasible {version} sudah terbaru.', { version: status.current }),
          t('Belum ada versi baru yang diterbitkan.')
        )
      else if (status.state === 'available' || status.state === 'ready') this.dialogOpen = true
      else if (status.state === 'error') toast.error(t('Gagal mengecek update'), status.error)
    } finally {
      this.checking = false
    }
  }

  install(): Promise<void> {
    return api.app.installUpdate()
  }
}

export const updates = new UpdateStore()
