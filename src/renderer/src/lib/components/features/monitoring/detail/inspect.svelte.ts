import { toMessage } from '@shared/errors'
import type { HostInspect, InspectSection, ServiceActionResult } from '@shared/types'
import { api } from '../../../../api/client'
import { toast } from '../../../../stores/toast.svelte'

interface SectionState {
  data: HostInspect | null
  /** Kapan `data` diminta (ms), dan kapan permintaan terakhir dikirim. */
  dataAt: number
  requestedAt: number
  loading: boolean
  error: string | null
}

const empty = (): SectionState => ({
  data: null,
  dataAt: 0,
  requestedAt: 0,
  loading: false,
  error: null
})

/**
 * Data detail server per bagian untuk satu host. Bagian diambil saat tab pertama kali dibuka,
 * lalu hanya diperbarui saat pengguna menekan refresh atau setelah sebuah aksi.
 */
export class HostInspector {
  sections = $state<Record<InspectSection, SectionState>>({
    processes: empty(),
    services: empty(),
    network: empty(),
    storage: empty(),
    logs: empty(),
    security: empty(),
    docker: empty()
  })
  /** Hasil aksi terakhir (log service, output restart, dan sebagainya). */
  result = $state<ServiceActionResult | null>(null)

  constructor(readonly hostId: string) {}

  get(section: InspectSection): SectionState {
    return this.sections[section]
  }

  /** Ambil bila belum pernah diambil. */
  ensure(section: InspectSection): void {
    const s = this.sections[section]
    if (!s.data && !s.loading && !s.error) void this.load(section)
  }

  async load(section: InspectSection): Promise<void> {
    const s = this.sections[section]
    if (s.loading) return
    s.loading = true
    s.error = null
    const at = Date.now()
    s.requestedAt = at
    try {
      s.data = await api.monitoring.inspect(this.hostId, section)
      s.dataAt = at
    } catch (error) {
      s.error = toMessage(error)
    } finally {
      s.loading = false
    }
  }

  /**
   * Jalankan aksi, tampilkan toast, simpan output, lalu muat ulang bagian terkait.
   * Aksi yang hanya membaca (log) tidak memunculkan toast.
   */
  async act(
    run: () => Promise<ServiceActionResult>,
    options: { reload?: InspectSection; quiet?: boolean } = {}
  ): Promise<ServiceActionResult | null> {
    try {
      const res = await run()
      this.result = res
      if (!options.quiet || !res.ok) {
        if (res.ok) toast.success(res.message)
        else toast.error(res.message)
      }
      if (options.reload && res.ok) void this.load(options.reload)
      return res
    } catch (error) {
      toast.error(toMessage(error))
      return null
    }
  }
}
