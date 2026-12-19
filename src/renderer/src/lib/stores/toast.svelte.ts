import { toast as sonner } from 'svelte-sonner'

/** Notifikasi singkat. Ditampilkan oleh komponen `Toaster` (svelte-sonner). */
export const toast = {
  success(message: string, description?: string): void {
    sonner.success(message, { description })
  },
  error(message: string, description?: string): void {
    sonner.error(message, { description, duration: 7000 })
  },
  info(message: string, description?: string): void {
    sonner.info(message, { description })
  },
  /** Peringatan yang bertahan lebih lama, bisa dengan satu tombol aksi. */
  warning(
    message: string,
    description: string,
    action?: { label: string; onClick: () => void }
  ): void {
    sonner.warning(message, { description, duration: 15_000, action })
  }
}
