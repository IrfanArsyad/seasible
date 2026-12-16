import { app } from 'electron'
import { join } from 'node:path'
import { copyLegacyData } from './legacy-data'

/** Nama folder data sebelum aplikasi berganti nama menjadi Seasible. */
const LEGACY_DIR = 'gosible'

/**
 * Salin data Gosible ke folder Seasible pada pembukaan pertama.
 * Panggil sebelum `app.whenReady()`. Kegagalan diabaikan: aplikasi tetap jalan dengan data baru.
 */
export function migrateLegacyData(): void {
  try {
    copyLegacyData(join(app.getPath('appData'), LEGACY_DIR), app.getPath('userData'))
  } catch {
    // Data lama tetap utuh di folder Gosible.
  }
}
