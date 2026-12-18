/**
 * Klien kecil untuk API Cloudflare v4 (https://developers.cloudflare.com/api/).
 * Semua error diterjemahkan ke pesan yang bisa ditindaklanjuti pengguna.
 */

export const CLOUDFLARE_API = 'https://api.cloudflare.com/client/v4'

/** Izin token yang dibutuhkan Seasible, ditampilkan saat izin kurang. */
export const REQUIRED_PERMISSIONS =
  'Account › Cloudflare Tunnel › Edit, Zone › DNS › Edit, dan Zone › Zone › Read'

interface Envelope<T> {
  success: boolean
  errors?: { code: number; message: string }[]
  result: T
  result_info?: { page: number; total_pages: number }
}

export class CloudflareError extends Error {
  constructor(
    message: string,
    readonly status = 0
  ) {
    super(message)
  }
}

export type Fetcher = typeof fetch

export class CloudflareApi {
  constructor(
    private readonly token: string,
    private readonly fetcher: Fetcher = fetch,
    private readonly base = CLOUDFLARE_API
  ) {}

  async request<T>(method: string, path: string, body?: unknown, what = 'Cloudflare'): Promise<T> {
    let res: Response
    try {
      res = await this.fetcher(`${this.base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json'
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000)
      })
    } catch (error) {
      const reason = (error as Error).name === 'TimeoutError' ? 'waktu habis' : 'tidak terhubung'
      throw new CloudflareError(
        `Tidak bisa menghubungi api.cloudflare.com (${reason}). Periksa koneksi internet komputer ini.`
      )
    }

    const data = (await res.json().catch(() => null)) as Envelope<T> | null
    if (res.ok && data?.success) return data.result

    const detail = data?.errors?.map((e) => `${e.message} (${e.code})`).join('; ') ?? ''
    throw new CloudflareError(explain(res.status, detail, what), res.status)
  }

  /** Ambil semua halaman dari endpoint daftar. */
  async list<T>(path: string, what: string): Promise<T[]> {
    const items: T[] = []
    const sep = path.includes('?') ? '&' : '?'
    for (let page = 1; page <= 20; page++) {
      const res = await this.fetcher(`${this.base}${path}${sep}page=${page}&per_page=50`, {
        headers: { Authorization: `Bearer ${this.token}` },
        signal: AbortSignal.timeout(20_000)
      }).catch(() => {
        throw new CloudflareError(
          'Tidak bisa menghubungi api.cloudflare.com. Periksa koneksi internet komputer ini.'
        )
      })
      const data = (await res.json().catch(() => null)) as Envelope<T[]> | null
      if (!res.ok || !data?.success) {
        const detail = data?.errors?.map((e) => `${e.message} (${e.code})`).join('; ') ?? ''
        throw new CloudflareError(explain(res.status, detail, what), res.status)
      }
      items.push(...data.result)
      if (!data.result_info || page >= data.result_info.total_pages) break
    }
    return items
  }
}

function explain(status: number, detail: string, what: string): string {
  const suffix = detail ? ` Detail: ${detail}` : ''
  // 401 "Not authorized" (1001) berarti token sah tetapi tidak mencakup resource ini.
  if (/not authorized|unauthorized to access/i.test(detail)) {
    return `Token tidak punya akses untuk ${what}. Edit token di dashboard Cloudflare: pastikan izinnya ${REQUIRED_PERMISSIONS}, dan Account Resources mencakup akun Anda.${suffix}`
  }
  if (status === 401 || /invalid api token|authentication error/i.test(detail)) {
    return `Token Cloudflare ditolak. Pastikan token disalin lengkap dan belum dicabut.${suffix}`
  }
  if (status === 403 || /unauthorized to access/i.test(detail)) {
    return `Token tidak punya izin untuk ${what}. Edit token di dashboard Cloudflare dan pastikan izinnya: ${REQUIRED_PERMISSIONS}.${suffix}`
  }
  if (status === 429)
    return 'Terlalu banyak permintaan ke Cloudflare. Tunggu sebentar lalu coba lagi.'
  if (status >= 500) return `Server Cloudflare sedang bermasalah (${status}). Coba lagi nanti.`
  return `Cloudflare menolak permintaan ${what}.${suffix || ` (HTTP ${status})`}`
}
