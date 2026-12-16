import type {
  CloudflareRoute,
  CloudflareRouteInput,
  CloudflareRouteResult,
  CloudflareStatus,
  CloudflareTunnel,
  CloudflareZone
} from '@shared/types'
import { api } from '../api/client'

/** State halaman Cloudflare: koneksi akun, domain, tunnel, dan rute tunnel terpilih. */
class CloudflareStore {
  status = $state<CloudflareStatus | null>(null)
  zones = $state<CloudflareZone[]>([])
  tunnels = $state<CloudflareTunnel[]>([])
  selectedId = $state<string | null>(null)
  routes = $state<CloudflareRoute[]>([])
  loading = $state(false)
  routesLoading = $state(false)

  selected = $derived(this.tunnels.find((t) => t.id === this.selectedId) ?? null)

  async loadStatus(): Promise<void> {
    this.status = await api.cloudflare.status()
    if (this.status.connected) await this.refresh()
  }

  async connect(token: string): Promise<void> {
    this.status = await api.cloudflare.connect(token)
    await this.refresh()
  }

  async disconnect(): Promise<void> {
    this.status = await api.cloudflare.disconnect()
    this.zones = []
    this.tunnels = []
    this.routes = []
    this.selectedId = null
  }

  async selectAccount(id: string): Promise<void> {
    this.status = await api.cloudflare.selectAccount(id)
    this.selectedId = null
    await this.refresh()
  }

  /** Muat ulang domain dan tunnel; rute tunnel terpilih ikut dimuat. */
  async refresh(): Promise<void> {
    this.loading = true
    try {
      const [zones, tunnels] = await Promise.all([api.cloudflare.zones(), api.cloudflare.tunnels()])
      this.zones = zones
      this.tunnels = tunnels
      if (!tunnels.some((t) => t.id === this.selectedId)) this.selectedId = tunnels[0]?.id ?? null
    } finally {
      this.loading = false
    }
    await this.loadRoutes()
  }

  async select(id: string): Promise<void> {
    this.selectedId = id
    await this.loadRoutes()
  }

  async loadRoutes(): Promise<void> {
    const id = this.selectedId
    if (!id) {
      this.routes = []
      return
    }
    this.routesLoading = true
    try {
      const routes = await api.cloudflare.routes(id)
      if (this.selectedId === id) this.routes = routes
    } finally {
      this.routesLoading = false
    }
  }

  async createTunnel(name: string): Promise<void> {
    const tunnel = await api.cloudflare.createTunnel(name)
    this.tunnels = [...this.tunnels, tunnel].sort((a, b) => a.name.localeCompare(b.name))
    this.selectedId = tunnel.id
    this.routes = []
  }

  async deleteTunnel(id: string): Promise<void> {
    await api.cloudflare.deleteTunnel(id)
    this.tunnels = this.tunnels.filter((t) => t.id !== id)
    if (this.selectedId === id) {
      this.selectedId = this.tunnels[0]?.id ?? null
      await this.loadRoutes()
    }
  }

  async addRoute(input: CloudflareRouteInput): Promise<CloudflareRouteResult> {
    const result = await api.cloudflare.addRoute(input)
    if (this.selectedId === input.tunnelId) this.routes = result.routes
    return result
  }

  async removeRoute(hostname: string): Promise<void> {
    if (!this.selectedId) return
    this.routes = await api.cloudflare.removeRoute(this.selectedId, hostname)
  }
}

export const cloudflare = new CloudflareStore()
