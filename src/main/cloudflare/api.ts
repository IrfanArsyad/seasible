/**
 * Klien kecil untuk API Cloudflare v4 (https://developers.cloudflare.com/api/).
 * Semua error diterjemahkan ke pesan yang bisa ditindaklanjuti pengguna.
 */
import { tk } from '@shared/i18n'
import { t } from '../app/locale'

export const CLOUDFLARE_API = 'https://api.cloudflare.com/client/v4'

/** Izin token yang dibutuhkan Seasible, ditampilkan saat izin kurang. */
export const REQUIRED_PERMISSIONS = tk(
  'Account › Cloudflare Tunnel › Edit, Zone › DNS › Edit, dan Zone › Zone › Read'
)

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
      const reason =
        (error as Error).name === 'TimeoutError' ? t('waktu habis') : t('tidak terhubung')
      throw new CloudflareError(
        t(
          'Tidak bisa menghubungi api.cloudflare.com ({reason}). Periksa koneksi internet komputer ini.',
          { reason }
        )
      )
    }

    const data = (await res.json().catch(() => null)) as Envelope<T> | null
    if (res.ok && data?.success) return data.result
    return this.fail(res.status, data, what)
  }

  /**
   * Terjemahkan respons gagal jadi pesan. Cloudflare menjawab 403 "Authentication error (10000)"
   * baik untuk token yang tidak sah maupun token sah yang kurang izin; token diverifikasi dulu
   * supaya pengguna tahu mana yang terjadi.
   */
  private async fail(
    status: number,
    data: { errors?: { code: number; message: string }[] } | null,
    what: string
  ): Promise<never> {
    const detail = data?.errors?.map((e) => `${e.message} (${e.code})`).join('; ') ?? ''
    let tokenValid: boolean | undefined
    if (status === 403 || data?.errors?.some((e) => e.code === 10000)) {
      tokenValid = await this.fetcher(`${this.base}/user/tokens/verify`, {
        headers: { Authorization: `Bearer ${this.token}` },
        signal: AbortSignal.timeout(10_000)
      })
        .then(async (r) => r.ok && ((await r.json()) as Envelope<unknown>).success)
        .catch(() => undefined)
    }
    throw new CloudflareError(explain(status, detail, what, tokenValid), status)
  }

  /** Ambil semua halaman dari endpoint daftar. */
  /**
   * Ambil semua halaman. Item dengan `id` yang sama hanya diambil sekali, dan pembacaan berhenti
   * bila satu halaman tidak membawa item baru: ada endpoint yang mengabaikan `page` tetapi tetap
   * melaporkan banyak halaman, sehingga isi yang sama terulang.
   */
  async list<T>(path: string, what: string): Promise<T[]> {
    const items: T[] = []
    const seen = new Set<string>()
    const sep = path.includes('?') ? '&' : '?'
    for (let page = 1; page <= 20; page++) {
      const res = await this.fetcher(`${this.base}${path}${sep}page=${page}&per_page=50`, {
        headers: { Authorization: `Bearer ${this.token}` },
        signal: AbortSignal.timeout(20_000)
      }).catch(() => {
        throw new CloudflareError(
          t('Tidak bisa menghubungi api.cloudflare.com. Periksa koneksi internet komputer ini.')
        )
      })
      const data = (await res.json().catch(() => null)) as Envelope<T[]> | null
      if (!res.ok || !data?.success) return this.fail(res.status, data, what)
      let added = 0
      for (const item of data.result ?? []) {
        const id = (item as { id?: unknown })?.id
        if (typeof id === 'string') {
          if (seen.has(id)) continue
          seen.add(id)
        }
        items.push(item)
        added++
      }
      if (!added || !data.result_info || page >= data.result_info.total_pages) break
    }
    return items
  }
}

/** Langkah singkat mengedit token di dashboard Cloudflare. */
const EDIT_TOKEN = tk('Buka dash.cloudflare.com › My Profile › API Tokens › Edit pada token ini')

function explain(status: number, detail: string, what: string, tokenValid?: boolean): string {
  const suffix = detail ? ` ${t('Detail: {detail}', { detail })}` : ''
  const permissions = t(REQUIRED_PERMISSIONS)
  const edit = t(EDIT_TOKEN)
  // 401 "Not authorized" (1001) berarti token sah tetapi tidak mencakup resource ini.
  if (/not authorized|unauthorized to access/i.test(detail)) {
    return `${t(
      'Token tidak punya akses untuk {what}. {edit}: pastikan izinnya {permissions}, dan Account Resources mencakup akun Anda.',
      { what, edit, permissions }
    )}${suffix}`
  }
  // Token masih sah tetapi ditolak: izinnya yang kurang, bukan tokennya yang salah.
  if (tokenValid === true || (status === 403 && tokenValid === undefined)) {
    return `${t(
      'Token belum punya izin untuk {what}. {edit}, tambahkan izin itu, lalu simpan (tokennya tetap sama). Izin lengkap untuk Seasible: {permissions}.',
      { what, edit, permissions }
    )}${suffix}`
  }
  if (
    status === 401 ||
    tokenValid === false ||
    /invalid api token|authentication error/i.test(detail)
  ) {
    return `${t('Token Cloudflare ditolak. Pastikan token disalin lengkap dan belum dicabut.')}${suffix}`
  }
  if (status === 429)
    return t('Terlalu banyak permintaan ke Cloudflare. Tunggu sebentar lalu coba lagi.')
  if (status >= 500)
    return t('Server Cloudflare sedang bermasalah ({status}). Coba lagi nanti.', { status })
  return `${t('Cloudflare menolak permintaan {what}.', { what })}${suffix || ` (HTTP ${status})`}`
}
