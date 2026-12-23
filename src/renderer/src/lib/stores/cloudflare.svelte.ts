import type {
  CloudflareDnsInput,
  CloudflareDnsRecord,
  CloudflareZoneSettingKey,
  CloudflareZoneSettings,
  CloudflareRoute,
  CloudflareRouteInput,
  CloudflareRouteResult,
  CloudflareStatus,
  CloudflareTunnel,
  CloudflareTunnelInsight,
  CloudflareZone
} from '@shared/types'
import { toMessage } from '@shared/errors'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'

/** State halaman Cloudflare: koneksi akun, domain, tunnel, dan rute tunnel terpilih. */
class CloudflareStore {
  status = $state<CloudflareStatus | null>(null)
  zones = $state<CloudflareZone[]>([])
  tunnels = $state<CloudflareTunnel[]>([])
  selectedId = $state<string | null>(null)
  routes = $state<CloudflareRoute[]>([])
  loading = $state(false)
  routesLoading = $state(false)

  /** Tab halaman, juga dibaca konteks Asisten AI. */
  tab = $state<'domains' | 'tunnels'>('domains')
  /** Rute semua tunnel, untuk ditampilkan per domain. */
  allRoutes = $state<Record<string, CloudflareRoute[]>>({})
  /** Tunnel yang dirujuk DNS tetapi tidak terlihat oleh token (lihat tunnelInsight). */
  insight = $state<CloudflareTunnelInsight | null>(null)
  insightLoading = $state(false)
  hiddenId = $state<string | null>(null)
  /** Pemuatan insight yang sedang berjalan, untuk ditunggu tombol "Cek ulang". */
  insightPending: Promise<void> = Promise.resolve()
  hiddenSelected = $derived(this.insight?.hidden.find((h) => h.id === this.hiddenId) ?? null)

  /* Domain dan DNS */
  selectedZoneId = $state<string | null>(null)
  records = $state<CloudflareDnsRecord[]>([])
  recordsLoading = $state(false)
  /** Record DNS gagal dimuat (biasanya izin token kurang); ditampilkan di kartu Record DNS. */
  recordsError = $state<string | null>(null)
  settings = $state<CloudflareZoneSettings | null>(null)
  selectedZone = $derived(this.zones.find((z) => z.id === this.selectedZoneId) ?? null)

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
    this.selectedZoneId = null
    this.records = []
    this.settings = null
    this.insight = null
    this.hiddenId = null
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
      if (!zones.some((z) => z.id === this.selectedZoneId))
        this.selectedZoneId = zones[0]?.id ?? null
    } finally {
      this.loading = false
    }
    this.insightPending = this.loadInsight()
    await Promise.all([this.loadRoutes(), this.loadZone(), this.loadAllRoutes()])
  }

  /** Dijalankan di latar: membaca DNS semua domain, jadi tidak menahan tampilan utama. */
  async loadInsight(): Promise<void> {
    this.insightLoading = true
    const before = this.insight?.accountAccess
    try {
      this.insight = await api.cloudflare.tunnelInsight()
      if (this.hiddenId && !this.hiddenSelected) this.hiddenId = null
      // Token baru saja diberi akses akun: muat ulang supaya daftar tunnel asli tampil.
      if (before === false && this.insight.accountAccess) await this.refresh()
    } catch {
      this.insight = null
    } finally {
      this.insightLoading = false
    }
  }

  selectHidden(id: string): void {
    this.hiddenId = id
    this.tab = 'tunnels'
  }

  async loadAllRoutes(): Promise<void> {
    const entries = await Promise.all(
      this.tunnels.map(
        async (t) => [t.id, await api.cloudflare.routes(t.id).catch(() => [])] as const
      )
    )
    this.allRoutes = Object.fromEntries(entries)
  }

  async selectZone(id: string): Promise<void> {
    this.selectedZoneId = id
    await this.loadZone()
  }

  /** Muat record DNS dan pengaturan domain terpilih. */
  async loadZone(): Promise<void> {
    const id = this.selectedZoneId
    if (!id) {
      this.records = []
      this.settings = null
      this.recordsError = null
      return
    }
    this.recordsLoading = true
    try {
      const [records, settings] = await Promise.all([
        api.cloudflare.listDns(id).catch((error: unknown) => error as Error),
        api.cloudflare.zoneSettings(id).catch(() => null)
      ])
      if (this.selectedZoneId !== id) return
      this.settings = settings
      if (records instanceof Error) {
        this.records = []
        this.recordsError = toMessage(records)
      } else {
        this.records = records
        this.recordsError = null
      }
    } finally {
      this.recordsLoading = false
    }
  }

  async saveDns(input: Omit<CloudflareDnsInput, 'zoneId'>): Promise<CloudflareDnsRecord> {
    const zoneId = this.selectedZoneId
    if (!zoneId) throw new Error(t('Pilih domain dulu.'))
    const record = await api.cloudflare.saveDns({ ...input, zoneId })
    if (this.selectedZoneId === zoneId) {
      const rest = this.records.filter((r) => r.id !== record.id)
      this.records = input.id
        ? this.records.map((r) => (r.id === record.id ? record : r))
        : [...rest, record]
    }
    return record
  }

  async deleteDns(recordId: string): Promise<void> {
    const zoneId = this.selectedZoneId
    if (!zoneId) return
    await api.cloudflare.deleteDns(zoneId, recordId)
    this.records = this.records.filter((r) => r.id !== recordId)
  }

  async setSetting(key: CloudflareZoneSettingKey, value: string | boolean): Promise<void> {
    if (!this.selectedZoneId) return
    this.settings = await api.cloudflare.setZoneSetting(this.selectedZoneId, key, value)
  }

  async purgeCache(): Promise<void> {
    if (this.selectedZoneId) await api.cloudflare.purgeCache(this.selectedZoneId)
  }

  async select(id: string): Promise<void> {
    this.selectedId = id
    this.hiddenId = null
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
    const { [id]: _removed, ...rest } = this.allRoutes
    void _removed
    this.allRoutes = rest
    if (this.selectedId === id) {
      this.selectedId = this.tunnels[0]?.id ?? null
      await this.loadRoutes()
    }
  }

  async addRoute(input: CloudflareRouteInput): Promise<CloudflareRouteResult> {
    const result = await api.cloudflare.addRoute(input)
    if (this.selectedId === input.tunnelId) this.routes = result.routes
    this.allRoutes = { ...this.allRoutes, [input.tunnelId]: result.routes }
    // Rute baru juga membuat CNAME: segarkan DNS domain terpilih.
    if (input.zoneId === this.selectedZoneId) await this.loadZone()
    return result
  }

  async removeRoute(route: CloudflareRoute): Promise<void> {
    if (!this.selectedId) return
    this.routes = await api.cloudflare.removeRoute(
      this.selectedId,
      route.hostname,
      route.path ?? null
    )
    this.allRoutes = { ...this.allRoutes, [this.selectedId]: this.routes }
  }
}

export const cloudflare = new CloudflareStore()
