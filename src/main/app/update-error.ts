/** Error electron-updater (sering berupa dump HTTP panjang) jadi kalimat yang bisa ditindaklanjuti. */
export function updateErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/\b404\b|latest\.yml|Unable to find latest version/i.test(message)) {
    return 'Belum ada rilis yang bisa diunduh di halaman rilis Seasible. Coba lagi nanti.'
  }
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ECONNRESET|net::ERR_/i.test(message)) {
    return 'Tidak bisa menghubungi GitHub. Periksa koneksi internet.'
  }
  if (/\b403\b|rate limit/i.test(message)) {
    return 'GitHub sedang membatasi permintaan. Seasible mencoba lagi otomatis nanti.'
  }
  return message.split('\n')[0].slice(0, 300)
}
