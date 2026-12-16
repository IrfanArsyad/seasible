import type { SeasibleApi } from '@shared/ipc'

/**
 * Akses tunggal ke API main process. Komponen tidak memakai `window.api` langsung,
 * supaya mudah diganti mock saat testing.
 */
export const api: SeasibleApi = window.api
