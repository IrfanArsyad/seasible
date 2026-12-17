export type PageId =
  | 'dashboard'
  | 'inventory'
  | 'monitoring'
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

  go(page: PageId): void {
    this.current = page
  }
}

export const router = new Router()
