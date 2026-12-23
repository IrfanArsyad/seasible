import { t } from './locale'

/**
 * Sumber update belum punya rilis (atau repo rilisnya belum ada). Bagi pengguna artinya sama
 * dengan "tidak ada versi baru", jadi bukan kegagalan yang perlu ditampilkan sebagai error.
 */
export function isNoRelease(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /\b404\b|Unable to find latest version|Cannot find latest(-mac)?\.yml/i.test(message)
}

/** Error electron-updater (sering berupa dump HTTP panjang) jadi kalimat yang bisa ditindaklanjuti. */
export function updateErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (isNoRelease(error)) {
    return t('Belum ada rilis yang bisa diunduh di halaman rilis Seasible. Coba lagi nanti.')
  }
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ECONNRESET|net::ERR_/i.test(message)) {
    return t('Tidak bisa menghubungi GitHub. Periksa koneksi internet.')
  }
  if (/\b403\b|rate limit/i.test(message)) {
    return t('GitHub sedang membatasi permintaan. Seasible mencoba lagi otomatis nanti.')
  }
  return message.split('\n')[0].slice(0, 300)
}
