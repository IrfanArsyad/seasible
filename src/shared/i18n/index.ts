import { EN } from './en'

/**
 * Terjemahan antarmuka. Teks bahasa Indonesia di kode adalah sumbernya sekaligus kuncinya:
 * `translate('en', 'Tambah host')` mengembalikan "Add host", dan teks yang belum punya
 * terjemahan tetap tampil dalam bahasa Indonesia. Jadi menambah terjemahan tidak pernah
 * membuat tampilan kosong atau rusak.
 *
 * Parameter ditulis `{nama}`, misalnya `translate(locale, '{n} run berjalan', { n: 2 })`.
 */

export type Locale = 'id' | 'en'
/** Nilai kosong (`null`/`undefined`) ditampilkan sebagai teks kosong. */
export type TranslateParams = Record<string, string | number | null | undefined>

export const DEFAULT_LOCALE: Locale = 'id'

export const LOCALES: { id: Locale; label: string; short: string }[] = [
  { id: 'id', label: 'Bahasa Indonesia', short: 'ID' },
  { id: 'en', label: 'English', short: 'EN' }
]

export const isLocale = (value: unknown): value is Locale => value === 'id' || value === 'en'

/** Tag BCP 47 untuk format tanggal dan angka. */
export const localeTag = (locale: Locale): string => (locale === 'en' ? 'en-US' : 'id-ID')

export function translate(locale: Locale, text: string, params?: TranslateParams): string {
  const message = locale === 'en' ? (EN[text] ?? text) : text
  if (!params) return message
  return message.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key] ?? '') : match
  )
}

/**
 * Tandai teks yang disimpan sebagai data (misalnya label menu) dan baru diterjemahkan saat
 * ditampilkan dengan `t()`. Mengembalikan teks apa adanya; gunanya agar pemeriksa terjemahan
 * menemukan teks ini.
 */
export const tk = (text: string): string => text
