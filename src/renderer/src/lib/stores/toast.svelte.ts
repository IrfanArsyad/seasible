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
  }
}
