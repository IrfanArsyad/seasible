const STORAGE_KEY = 'seasible.sidebar'
/** Di bawah lebar ini sidebar otomatis diciutkan, kecuali pengguna memilih sendiri. */
const AUTO_COLLAPSE_WIDTH = 1180

/** State tata letak aplikasi: sidebar dan command palette. */
class LayoutStore {
  /** Pilihan pengguna. `null` berarti mengikuti lebar jendela. */
  private preference = $state<'expanded' | 'collapsed' | null>(readPreference())
  width = $state(typeof window === 'undefined' ? 1440 : window.innerWidth)
  commandOpen = $state(false)

  collapsed = $derived(
    this.preference ? this.preference === 'collapsed' : this.width < AUTO_COLLAPSE_WIDTH
  )

  toggleSidebar(): void {
    this.preference = this.collapsed ? 'expanded' : 'collapsed'
    localStorage.setItem(STORAGE_KEY, this.preference)
  }

  openCommand(): void {
    this.commandOpen = true
  }
}

function readPreference(): 'expanded' | 'collapsed' | null {
  if (typeof localStorage === 'undefined') return null
  const value = localStorage.getItem(STORAGE_KEY)
  return value === 'expanded' || value === 'collapsed' ? value : null
}

export const layout = new LayoutStore()
