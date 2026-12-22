import { tk } from '@shared/i18n'
import type { ThemePreference } from '@shared/types'
import { api } from '../api/client'

const STORAGE_KEY = 'seasible.theme'
const PREFERENCES: ThemePreference[] = ['system', 'light', 'dark']

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: tk('Ikuti sistem'),
  light: tk('Terang'),
  dark: tk('Gelap')
}

function readPreference(): ThemePreference {
  const saved = localStorage.getItem(STORAGE_KEY) as ThemePreference | null
  return saved && PREFERENCES.includes(saved) ? saved : 'system'
}

/**
 * Tema tampilan. Pilihan disimpan di localStorage supaya langsung terpasang saat aplikasi
 * dibuka (tanpa kedip), lalu title bar jendela disamakan lewat main process.
 */
class ThemeStore {
  preference = $state<ThemePreference>(readPreference())
  #systemDark = $state(true)
  resolved = $derived<'light' | 'dark'>(
    this.preference === 'system' ? (this.#systemDark ? 'dark' : 'light') : this.preference
  )

  /** Panggil sekali sebelum aplikasi dirender. */
  init(): void {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    this.#systemDark = media.matches
    media.addEventListener('change', (event) => {
      this.#systemDark = event.matches
      this.#apply()
    })
    this.#apply()
  }

  set(preference: ThemePreference): void {
    this.preference = preference
    localStorage.setItem(STORAGE_KEY, preference)
    this.#apply()
  }

  /** Tombol cepat di header: tukar gelap dan terang. "Ikuti sistem" tetap ada di Settings. */
  toggle(): void {
    this.set(this.resolved === 'dark' ? 'light' : 'dark')
  }

  #apply(): void {
    const root = document.documentElement
    root.dataset.theme = this.resolved
    root.style.colorScheme = this.resolved
    void api.app.setTheme(this.preference).catch(() => undefined)
  }
}

export const theme = new ThemeStore()
