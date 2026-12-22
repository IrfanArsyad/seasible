import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  DEFAULT_LOCALE,
  isLocale,
  translate,
  type Locale,
  type TranslateParams
} from '@shared/i18n'

/**
 * Bahasa antarmuka di main process: menu tray dan notifikasi Windows. Pilihan datang dari
 * renderer dan disimpan di data aplikasi, karena tray sudah tampil sebelum jendela dibuka
 * (misalnya saat Seasible berjalan otomatis ketika Windows menyala).
 */

let current: Locale | null = null
const listeners = new Set<(locale: Locale) => void>()

const file = (): string => join(app.getPath('userData'), 'data', 'locale.json')

export function getLocale(): Locale {
  if (current) return current
  try {
    const saved = JSON.parse(readFileSync(file(), 'utf8')) as { locale?: unknown }
    current = isLocale(saved.locale) ? saved.locale : DEFAULT_LOCALE
  } catch {
    current = DEFAULT_LOCALE
  }
  return current
}

export function setLocale(locale: Locale): void {
  if (!isLocale(locale) || locale === getLocale()) return
  current = locale
  try {
    mkdirSync(dirname(file()), { recursive: true })
    writeFileSync(file(), JSON.stringify({ locale }))
  } catch {
    // Gagal menyimpan tidak menghalangi; bahasa tetap berlaku sampai aplikasi ditutup.
  }
  for (const listener of listeners) listener(locale)
}

export function onLocaleChange(listener: (locale: Locale) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Terjemahkan teks main process sesuai bahasa terpilih. */
export const t = (text: string, params?: TranslateParams): string =>
  translate(getLocale(), text, params)
