export type PageId =
  | 'dashboard'
  | 'inventory'
  | 'monitoring'
  | 'files'
  | 'database'
  | 'clone'
  | 'cloudflare'
  | 'workflow'
  | 'provisioning'
  | 'playbooks'
  | 'commands'
  | 'terminal'
  | 'assistant'
  | 'runs'
  | 'settings'

class Router {
  current = $state<PageId>('dashboard')
  /** Bagian yang dituju di halaman tujuan, mis. tab Settings. Dibaca lalu dibiarkan halaman. */
  section = $state<string | null>(null)

  go(page: PageId, section: string | null = null): void {
    this.current = page
    this.section = section
  }
}

export const router = new Router()
