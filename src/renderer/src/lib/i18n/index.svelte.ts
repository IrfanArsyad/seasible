import {
  DEFAULT_LOCALE,
  isLocale,
  localeTag,
  translate,
  type Locale,
  type TranslateParams
} from '@shared/i18n'
import { api } from '../api/client'

export { LOCALES, type Locale } from '@shared/i18n'

const STORAGE_KEY = 'seasible.locale'

function readLocale(): Locale {
  const saved = localStorage.getItem(STORAGE_KEY)
  return isLocale(saved) ? saved : DEFAULT_LOCALE
}

/**
 * Bahasa antarmuka. Disimpan di localStorage supaya langsung terpasang saat aplikasi dibuka,
 * lalu diteruskan ke main process untuk menu tray dan notifikasi Windows.
 */
class I18nStore {
  locale = $state<Locale>(readLocale())

  /** Panggil sekali sebelum aplikasi dirender. */
  init(): void {
    this.#apply()
  }

  set(locale: Locale): void {
    if (!isLocale(locale)) return
    this.locale = locale
    localStorage.setItem(STORAGE_KEY, locale)
    this.#apply()
  }

  /** Tag untuk Intl (tanggal, angka): `id-ID` atau `en-US`. */
  get tag(): string {
    return localeTag(this.locale)
  }

  #apply(): void {
    document.documentElement.lang = this.locale
    void api.app.setLocale(this.locale).catch(() => undefined)
  }
}

export const i18n = new I18nStore()

/**
 * Terjemahkan teks antarmuka sesuai bahasa terpilih. Reaktif: dipanggil di template, teks ikut
 * berganti saat bahasa diganti. Teks tanpa terjemahan tampil apa adanya (bahasa Indonesia).
 */
export const t = (text: string, params?: TranslateParams): string =>
  translate(i18n.locale, text, params)
