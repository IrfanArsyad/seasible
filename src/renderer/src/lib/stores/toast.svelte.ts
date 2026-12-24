import { toast as sonner } from 'svelte-sonner'

/**
 * Toast dengan isi yang sama memakai id yang sama, jadi menggantikan yang masih tampil
 * (misalnya tombol diklik dua kali), bukan bertumpuk.
 */
const idOf = (kind: string, message: string, description?: string): string =>
  `${kind}:${message}:${description ?? ''}`

/** Notifikasi singkat. Ditampilkan oleh komponen `Toaster` (svelte-sonner). */
export const toast = {
  success(message: string, description?: string): void {
    sonner.success(message, { description, id: idOf('success', message, description) })
  },
  error(message: string, description?: string): void {
    sonner.error(message, {
      description,
      duration: 7000,
      id: idOf('error', message, description)
    })
  },
  info(message: string, description?: string): void {
    sonner.info(message, { description, id: idOf('info', message, description) })
  },
  /** Kabar untuk aksi yang bisa langsung dibatalkan. Hanya yang terbaru yang tampil. */
  undoable(message: string, label: string, onUndo: () => void): void {
    sonner.info(message, { id: 'undoable', duration: 7000, action: { label, onClick: onUndo } })
  },
  /** Tutup tawaran membatalkan yang sudah tidak berlaku. */
  dismissUndoable(): void {
    sonner.dismiss('undoable')
  },
  /** Peringatan yang bertahan lebih lama, bisa dengan satu tombol aksi. */
  warning(
    message: string,
    description: string,
    action?: { label: string; onClick: () => void },
    /** Id tetap: peringatan baru dengan id ini menggantikan yang masih tampil. */
    id?: string
  ): void {
    sonner.warning(message, {
      description,
      duration: 15_000,
      action,
      id: id ?? idOf('warning', message, description)
    })
  }
}
