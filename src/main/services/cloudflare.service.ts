import { isIPv4, isIPv6 } from 'node:net'
import type {
  CloudflareZoneSettings,
  CloudflareZoneSettingKey,
  CloudflareDnsType,
  CloudflareDnsRecord,
  CloudflareDnsInput,
  CloudflareHiddenTunnel,
  CloudflareTunnelInsight,
  CloudflareAccount,
  CloudflareInstallRequest,
  CloudflareRoute,
  CloudflareRouteInput,
  CloudflareRouteResult,
  CloudflareStatus,
  CloudflareTunnel,
  CloudflareZone,
  RunSummary
} from '@shared/types'
import {
  CLOUDFLARE_API,
  CloudflareApi,
  CloudflareError,
  REQUIRED_PERMISSIONS,
  type Fetcher
} from '../cloudflare/api'
import {
  buildHostname,
  normalizeService,
  removeRule,
  routesOf,
  upsertRule,
  type IngressRule
} from '../cloudflare/ingress'
import { buildRecipeTasks, renderPlaybook } from '../provisioning/composer'
import { cloudflaredServiceTasks } from '../provisioning/recipes/apps'
import type { SecretStore } from '../security/secret-store'
import type { JsonStore } from '../storage/json-store'
import type { RunService } from './run.service'
import { t } from '../app/locale'
import { tk } from '@shared/i18n'

const TOKEN_KEY = 'cloudflare.token'
const VARS_FILE = 'vars/cloudflare.yml'
const TUNNEL_NAME = /^[A-Za-z0-9._-]{1,60}$/

export interface CloudflareData {
  account: CloudflareAccount | null
  accounts: CloudflareAccount[]
}

export const emptyCloudflare = (): CloudflareData => ({ account: null, accounts: [] })

interface ApiTunnel {
  id: string
  name: string
  status?: string
  created_at?: string
  connections?: {
    colo_name?: string
    origin_ip?: string
    client_version?: string
    opened_at?: string
  }[]
}

interface ApiDnsRecord {
  id: string
  type?: string
  name?: string
  /** Tidak ada pada sebagian jenis record (SRV, CAA, HTTPS, dsb.); isinya di `data`. */
  content?: string
  data?: Record<string, unknown> | null
  proxied?: boolean
  proxiable?: boolean
  ttl?: number
  priority?: number
  comment?: string | null
}

interface ApiZone {
  id: string
  name: string
  status: string
  paused?: boolean
  plan?: { name?: string }
  name_servers?: string[]
  original_name_servers?: string[] | null
}

const DNS_TYPES: readonly CloudflareDnsType[] = ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS']
const DNS_ORDER = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'CAA', 'SRV']
const HOST =
  /^(?=.{1,253}$)([a-z0-9_*]([a-z0-9_-]{0,61}[a-z0-9])?\.)*[a-z0-9_]([a-z0-9-]{0,61}[a-z0-9])?\.?$/i
const SSL_MODES = ['off', 'flexible', 'full', 'strict'] as const
const SETTINGS_HINT = tk(
  'Token belum punya izin Zone › Zone Settings › Edit, jadi SSL dan HTTPS tidak bisa dibaca atau diubah. Tambahkan izin itu di token bila ingin mengaturnya dari sini.'
)

/**
 * Isi record sebagai teks. Record terstruktur (SRV, CAA, HTTPS, LOC, dsb.) kadang tidak punya
 * `content`, hanya `data`; tampilan selalu menerima string supaya tidak crash.
 */
function recordContent(r: ApiDnsRecord): string {
  if (typeof r.content === 'string') return r.content
  if (r.data && typeof r.data === 'object')
    return Object.values(r.data)
      .filter((v) => v !== null && v !== undefined && typeof v !== 'object')
      .join(' ')
  return ''
}

export function toRecord(r: ApiDnsRecord): CloudflareDnsRecord {
  return {
    id: String(r.id ?? ''),
    type: String(r.type ?? ''),
    name: String(r.name ?? ''),
    content: recordContent(r),
    proxied: Boolean(r.proxied),
    proxiable: Boolean(r.proxiable),
    ttl: r.ttl ?? 1,
    ...(r.priority !== undefined ? { priority: r.priority } : {}),
    ...(r.comment ? { comment: r.comment } : {})
  }
}

/** Nama record lengkap dari isian pengguna: `@`/kosong, subdomain, atau nama lengkap. */
function recordName(raw: string, zone: string): string {
  const name = raw.trim().toLowerCase().replace(/\.$/, '')
  if (!name || name === '@') return zone
  if (name === zone || name.endsWith(`.${zone}`)) return name
  return `${name}.${zone}`
}

/** Periksa dan rapikan isian record DNS sebelum dikirim ke Cloudflare. */
export function dnsPayload(input: CloudflareDnsInput, zone: string): Record<string, unknown> {
  const type = String(input.type ?? '').toUpperCase() as CloudflareDnsType
  if (!DNS_TYPES.includes(type))
    throw new Error(t('Jenis record {type} belum didukung dari aplikasi.', { type }))
  const name = recordName(String(input.name ?? ''), zone)
  if (!HOST.test(name)) throw new Error(t('Nama record "{name}" tidak valid.', { name }))
  let content = String(input.content ?? '').trim()
  if (!content) throw new Error(t('Isi record wajib diisi.'))
  if (type === 'A' && !isIPv4(content))
    throw new Error(t('Record A harus berisi alamat IPv4, misalnya 192.0.2.10.'))
  if (type === 'AAAA' && !isIPv6(content))
    throw new Error(t('Record AAAA harus berisi alamat IPv6.'))
  if (['CNAME', 'MX', 'NS'].includes(type)) {
    content = content.toLowerCase().replace(/\.$/, '')
    if (isIPv4(content) || isIPv6(content))
      throw new Error(
        t('Record {type} harus berisi nama host, bukan IP. Untuk IP pakai record A.', { type })
      )
    if (!HOST.test(content))
      throw new Error(t('Nama host "{name}" tidak valid.', { name: content }))
  }
  if (type === 'TXT' && content.length > 4096) throw new Error(t('Isi TXT terlalu panjang.'))
  const proxied = ['A', 'AAAA', 'CNAME'].includes(type) && Boolean(input.proxied)
  let ttl = Math.round(Number(input.ttl) || 1)
  if (proxied || ttl < 60) ttl = 1
  if (ttl > 86_400) ttl = 86_400
  const payload: Record<string, unknown> = { type, name, content, proxied, ttl }
  if (type === 'MX') {
    const priority = Math.round(Number(input.priority ?? 10))
    if (!(priority >= 0 && priority <= 65_535))
      throw new Error(t('Prioritas MX antara 0 dan 65535.'))
    payload.priority = priority
  }
  const comment = String(input.comment ?? '').trim()
  if (comment) payload.comment = comment.slice(0, 100)
  return payload
}

function forbidden(error: unknown): boolean {
  return error instanceof CloudflareError && error.status === 403
}

interface TunnelConfig {
  config?: { ingress?: IngressRule[]; [key: string]: unknown } | null
}

type Account = { id: string; name: string }

/** Kesalahan izin (403) diperlakukan sebagai daftar kosong supaya bisa dicoba jalur lain. */
const TUNNEL_CNAME =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.cfargotunnel\.com\.?$/i

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

async function listOrEmpty<T>(api: CloudflareApi, path: string, what: string): Promise<T[]> {
  try {
    return await api.list<T>(path, what)
  } catch (error) {
    if (error instanceof CloudflareError && error.status === 403) return []
    throw error
  }
}

/**
 * Akun yang bisa dipakai token. `/accounts` sering kosong untuk token yang izinnya dibatasi
 * per resource, jadi akun juga diambil dari zona (domain) yang bisa dibaca token.
 */
async function findAccounts(api: CloudflareApi): Promise<Account[]> {
  const byId = new Map<string, Account>()
  for (const a of await listOrEmpty<Account>(api, '/accounts', t('membaca akun')))
    byId.set(a.id, { id: a.id, name: a.name })
  const zones = await listOrEmpty<{ name: string; account?: Partial<Account> }>(
    api,
    '/zones',
    t('membaca zona')
  )
  for (const zone of zones) {
    const id = zone.account?.id
    if (id && !byId.has(id)) byId.set(id, { id, name: zone.account?.name || id })
  }
  if (byId.size) return [...byId.values()]
  throw new Error(
    t(
      'Token valid, tetapi tidak bisa melihat akun maupun domain (zona) mana pun. Biasanya izinnya sudah benar tapi resource-nya belum dipilih. Edit token di dashboard Cloudflare: bagian Account Resources pilih "Include" lalu akun Anda, dan bagian Zone Resources pilih "Include › All zones" (atau domain tertentu). Izin yang dibutuhkan: {permissions}.',
      { permissions: t(REQUIRED_PERMISSIONS) }
    )
  )
}

/** Pastikan token boleh mengelola tunnel di minimal satu akun, dengan pesan yang jelas bila belum. */
async function checkTunnelAccess(api: CloudflareApi, accounts: Account[]): Promise<Account> {
  for (const account of accounts) {
    try {
      await api.request('GET', `/accounts/${account.id}/cfd_tunnel?per_page=1`, undefined, 'tunnel')
      return account
    } catch (error) {
      if (!(error instanceof CloudflareError) || error.status !== 403) throw error
    }
  }
  const names = accounts.map((a) => a.name).join(', ')
  throw new Error(
    t(
      'Token bisa membaca akun {names}, tetapi belum punya izin Cloudflare Tunnel. Edit token: tambahkan izin Account › Cloudflare Tunnel › Edit, dan pastikan Account Resources memilih akun tersebut.',
      { names }
    )
  )
}

/**
 * Kelola Cloudflare Tunnel lewat API: buat tunnel, atur rute domain ke layanan di server
 * (beserta DNS-nya), lalu pasang cloudflared di server lewat Ansible.
 */
export class CloudflareService {
  constructor(
    private readonly store: JsonStore<CloudflareData>,
    private readonly secrets: SecretStore,
    private readonly runs: RunService,
    private readonly fetcher: Fetcher = fetch,
    /** Alamat API; hanya diganti untuk pengujian (env SEASIBLE_CLOUDFLARE_API). */
    private readonly base = CLOUDFLARE_API
  ) {}

  /** Hasil cek akses akun terakhir (lihat hasAccountAccess); dihapus saat token/akun berubah. */
  private access: { accountId: string; ok: boolean } | null = null

  async status(): Promise<CloudflareStatus> {
    const data = await this.store.read()
    const connected = await this.secrets.has(TOKEN_KEY)
    return {
      connected,
      account: connected ? data.account : null,
      accounts: connected ? data.accounts : []
    }
  }

  async connect(rawToken: string): Promise<CloudflareStatus> {
    const token = String(rawToken ?? '').trim()
    if (!token) throw new Error(t('Isi API token Cloudflare.'))
    if (/\s/.test(token))
      throw new Error(t('Token tidak boleh berisi spasi. Salin ulang tokennya.'))

    const api = new CloudflareApi(token, this.fetcher, this.base)
    this.access = null
    const accounts = await findAccounts(api)
    const usable = await checkTunnelAccess(api, accounts)
    await this.secrets.set(TOKEN_KEY, token)
    const previous = (await this.store.read()).account
    const account = accounts.find((a) => a.id === previous?.id) ?? usable
    await this.store.update(() => ({ account, accounts }))
    return this.status()
  }

  async disconnect(): Promise<CloudflareStatus> {
    await this.secrets.delete(TOKEN_KEY)
    this.access = null
    await this.store.update(() => emptyCloudflare())
    return this.status()
  }

  async selectAccount(accountId: string): Promise<CloudflareStatus> {
    const data = await this.store.read()
    const account = data.accounts.find((a) => a.id === accountId)
    if (!account) throw new Error(t('Akun Cloudflare tidak ditemukan. Hubungkan ulang token.'))
    this.access = null
    await this.store.update((d) => ({ ...d, account }))
    return this.status()
  }

  async zones(): Promise<CloudflareZone[]> {
    const { api, account } = await this.client()
    const zones = await api.list<ApiZone>(
      `/zones?account.id=${account.id}`,
      t('membaca domain (Zone › Zone › Read)')
    )
    return zones.map(toZone).sort((a, b) => a.name.localeCompare(b.name))
  }

  /* ---------- Domain dan DNS ---------- */

  async zone(zoneId: string): Promise<CloudflareZone> {
    const { api } = await this.client()
    const z = await api.request<ApiZone>(
      'GET',
      `/zones/${cleanId(zoneId)}`,
      undefined,
      t('membaca domain')
    )
    return toZone(z)
  }

  async listDns(zoneId: string): Promise<CloudflareDnsRecord[]> {
    const { api } = await this.client()
    const records = await api.list<ApiDnsRecord>(
      `/zones/${cleanId(zoneId)}/dns_records`,
      t('membaca DNS (Zone › DNS › Read)')
    )
    const rank = (t: string): number => {
      const i = DNS_ORDER.indexOf(t)
      return i < 0 ? DNS_ORDER.length : i
    }
    return records
      .map(toRecord)
      .sort((a, b) => rank(a.type) - rank(b.type) || a.name.localeCompare(b.name))
  }

  async saveDns(input: CloudflareDnsInput): Promise<CloudflareDnsRecord> {
    const zoneId = cleanId(input.zoneId)
    const { api } = await this.client()
    const zone = await api.request<ApiZone>(
      'GET',
      `/zones/${zoneId}`,
      undefined,
      t('membaca domain')
    )
    const payload = dnsPayload(input, zone.name)
    const record = input.id
      ? await api.request<ApiDnsRecord>(
          'PATCH',
          `/zones/${zoneId}/dns_records/${cleanId(input.id)}`,
          payload,
          t('mengubah DNS (Zone › DNS › Edit)')
        )
      : await api.request<ApiDnsRecord>(
          'POST',
          `/zones/${zoneId}/dns_records`,
          payload,
          t('membuat DNS (Zone › DNS › Edit)')
        )
    return toRecord(record)
  }

  async deleteDns(zoneId: string, recordId: string): Promise<void> {
    const { api } = await this.client()
    await api.request(
      'DELETE',
      `/zones/${cleanId(zoneId)}/dns_records/${cleanId(recordId)}`,
      undefined,
      t('menghapus DNS (Zone › DNS › Edit)')
    )
  }

  async zoneSettings(zoneId: string): Promise<CloudflareZoneSettings> {
    const { api } = await this.client()
    const id = cleanId(zoneId)
    const read = <T>(key: string): Promise<T | null> =>
      api
        .request<{ value: T }>(
          'GET',
          `/zones/${id}/settings/${key}`,
          undefined,
          t('membaca pengaturan')
        )
        .then((r) => r.value)
        .catch((error: unknown) => {
          if (forbidden(error)) return null
          throw error
        })
    const [ssl, https] = await Promise.all([read<string>('ssl'), read<string>('always_use_https')])
    return {
      ssl: SSL_MODES.includes(ssl as (typeof SSL_MODES)[number])
        ? (ssl as CloudflareZoneSettings['ssl'])
        : null,
      alwaysUseHttps: https === null ? null : https === 'on',
      ...(ssl === null && https === null ? { permissionHint: t(SETTINGS_HINT) } : {})
    }
  }

  async setZoneSetting(
    zoneId: string,
    key: CloudflareZoneSettingKey,
    value: string | boolean
  ): Promise<CloudflareZoneSettings> {
    const { api } = await this.client()
    let body: string
    if (key === 'ssl') {
      if (!SSL_MODES.includes(value as (typeof SSL_MODES)[number]))
        throw new Error(t('Mode SSL tidak dikenal.'))
      body = String(value)
    } else if (key === 'always_use_https') {
      body = value ? 'on' : 'off'
    } else {
      throw new Error(t('Pengaturan tidak dikenal.'))
    }
    try {
      await api.request('PATCH', `/zones/${cleanId(zoneId)}/settings/${key}`, { value: body })
    } catch (error) {
      if (forbidden(error)) throw new Error(t(SETTINGS_HINT), { cause: error })
      throw error
    }
    return this.zoneSettings(zoneId)
  }

  async purgeCache(zoneId: string): Promise<void> {
    const { api } = await this.client()
    try {
      await api.request('POST', `/zones/${cleanId(zoneId)}/purge_cache`, { purge_everything: true })
    } catch (error) {
      if (forbidden(error))
        throw new Error(
          t(
            'Token belum punya izin Zone › Cache Purge › Purge. Tambahkan izin itu di token untuk mengosongkan cache dari sini.'
          ),
          { cause: error }
        )
      throw error
    }
  }

  /**
   * Cari tunnel yang dirujuk DNS tetapi tidak muncul di daftar tunnel. Cloudflare mengembalikan
   * daftar kosong (tanpa error) bila token tidak mencakup akun, jadi kasus ini perlu dideteksi
   * sendiri supaya pengguna tahu cara memperbaiki tokennya.
   */
  async tunnelInsight(): Promise<CloudflareTunnelInsight> {
    const { api, account } = await this.client()
    const zones = await this.zones().catch(() => [] as CloudflareZone[])
    // Ambil hanya CNAME ke tunnel (filter API), dengan cadangan daftar lengkap bila filter ditolak.
    const tunnelCnames = (zoneId: string): Promise<CloudflareDnsRecord[]> =>
      api
        .list<ApiDnsRecord>(
          `/zones/${zoneId}/dns_records?type=CNAME&content.endswith=.cfargotunnel.com`,
          t('membaca DNS')
        )
        .then((records) => records.map(toRecord))
        .catch(() => this.listDns(zoneId).catch(() => [] as CloudflareDnsRecord[]))
    const [listedAccess, ...lists] = await Promise.all([
      this.hasAccountAccess(api, account.id, true),
      ...zones.map((z) => tunnelCnames(z.id))
    ])
    const byTunnel = new Map<string, Set<string>>()
    for (const record of (lists as CloudflareDnsRecord[][]).flat()) {
      const id = TUNNEL_CNAME.exec(
        record.type === 'CNAME' ? record.content : ''
      )?.[1]?.toLowerCase()
      if (id) byTunnel.set(id, (byTunnel.get(id) ?? new Set()).add(record.name))
    }

    let accountAccess = listedAccess as boolean
    const first = byTunnel.keys().next().value
    if (!accountAccess && first && (await this.probeTunnel(api, account.id, first)) === 'ok') {
      // /accounts tidak mencantumkan akun, tetapi tunnel ternyata bisa dibaca langsung.
      accountAccess = true
      this.access = { accountId: account.id, ok: true }
    }

    const known = accountAccess ? await this.tunnels().catch(() => [] as CloudflareTunnel[]) : []
    const knownIds = new Set(known.map((t) => t.id.toLowerCase()))
    const entries = [...byTunnel.entries()].filter(([id]) => !knownIds.has(id))
    const hidden: CloudflareHiddenTunnel[] = []
    for (const batch of chunks(entries, 6)) {
      hidden.push(
        ...(await Promise.all(
          batch.map(async ([id, names]) => ({
            id,
            hostnames: [...names].sort(),
            state:
              accountAccess && (await this.probeTunnel(api, account.id, id)) === 'missing'
                ? ('missing' as const)
                : ('no-access' as const)
          }))
        ))
      )
    }
    return {
      accountAccess,
      hidden: hidden.sort((a, b) => b.hostnames.length - a.hostnames.length)
    }
  }

  /**
   * Apakah token mencakup akun ini. Tanpa itu Cloudflare mengembalikan daftar tunnel kosong,
   * dan untuk token seperti ini permintaannya bisa makan sekitar 10 detik, jadi dilewati.
   */
  private async hasAccountAccess(
    api: CloudflareApi,
    accountId: string,
    fresh = false
  ): Promise<boolean> {
    if (!fresh && this.access?.accountId === accountId) return this.access.ok
    const listed = await listOrEmpty<Account>(api, '/accounts', t('membaca akun'))
    const ok = listed.some((a) => a.id === accountId)
    this.access = { accountId, ok }
    return ok
  }

  private async probeTunnel(
    api: CloudflareApi,
    accountId: string,
    id: string
  ): Promise<'ok' | 'no-access' | 'missing'> {
    try {
      await api.request('GET', `/accounts/${accountId}/cfd_tunnel/${id}`, undefined, 'tunnel')
      return 'ok'
    } catch (error) {
      return error instanceof CloudflareError && error.status === 404 ? 'missing' : 'no-access'
    }
  }

  async tunnels(): Promise<CloudflareTunnel[]> {
    const { api, account } = await this.client()
    if (!(await this.hasAccountAccess(api, account.id))) return []
    const tunnels = await api.list<ApiTunnel>(
      `/accounts/${account.id}/cfd_tunnel?is_deleted=false`,
      t('membaca tunnel (Account › Cloudflare Tunnel)')
    )
    return tunnels.map(toTunnel).sort((a, b) => a.name.localeCompare(b.name))
  }

  async createTunnel(rawName: string): Promise<CloudflareTunnel> {
    const name = String(rawName ?? '').trim()
    if (!TUNNEL_NAME.test(name)) {
      throw new Error(t('Nama tunnel hanya boleh huruf, angka, titik, minus, dan garis bawah.'))
    }
    const { api, account } = await this.client()
    const existing = await this.tunnels()
    if (existing.some((t) => t.name === name))
      throw new Error(t('Tunnel "{name}" sudah ada.', { name }))
    const created = await api.request<ApiTunnel>(
      'POST',
      `/accounts/${account.id}/cfd_tunnel`,
      { name, config_src: 'cloudflare' },
      t('membuat tunnel (Account › Cloudflare Tunnel › Edit)')
    )
    return toTunnel(created)
  }

  async deleteTunnel(tunnelId: string): Promise<void> {
    const { api, account } = await this.client()
    const id = cleanId(tunnelId)
    // Bersihkan DNS yang menunjuk ke tunnel ini supaya tidak ada domain yang menggantung.
    const routes = await this.routes(id).catch(() => [] as CloudflareRoute[])
    const zones = routes.length ? await this.zones() : []
    for (const route of routes) {
      const zone = zoneFor(zones, route.hostname)
      if (zone) await this.deleteTunnelDns(api, zone.id, route.hostname, id)
    }
    // Putuskan konektor yang masih tersambung, lalu hapus tunnel.
    await api
      .request(
        'DELETE',
        `/accounts/${account.id}/cfd_tunnel/${id}/connections`,
        undefined,
        t('memutus konektor')
      )
      .catch(() => undefined)
    await api.request(
      'DELETE',
      `/accounts/${account.id}/cfd_tunnel/${id}`,
      undefined,
      t('menghapus tunnel (Account › Cloudflare Tunnel › Edit)')
    )
  }

  async routes(tunnelId: string): Promise<CloudflareRoute[]> {
    return routesOf(await this.ingress(cleanId(tunnelId)))
  }

  async addRoute(input: CloudflareRouteInput): Promise<CloudflareRouteResult> {
    const { api } = await this.client()
    const tunnelId = cleanId(input.tunnelId)
    const zone = await api.request<{ id: string; name: string }>(
      'GET',
      `/zones/${cleanId(input.zoneId)}`,
      undefined,
      t('membaca domain (Zone › Zone › Read)')
    )
    const hostname = buildHostname(String(input.subdomain ?? ''), zone.name)
    const service = normalizeService(String(input.service ?? ''))
    const target = `${tunnelId}.cfargotunnel.com`

    // Cek DNS dulu: jangan ubah apa pun bila hostname sudah dipakai record lain.
    const records = await this.dnsRecords(api, zone.id, hostname)
    const conflicting = records.filter((r) => !(r.type === 'CNAME' && r.content === target))
    if (conflicting.length && !input.overwriteDns) {
      const first = conflicting[0]
      return {
        routes: await this.routes(tunnelId),
        dnsConflict: { type: first.type ?? '', content: recordContent(first) }
      }
    }

    const ingress = await this.ingress(tunnelId)
    const rule: IngressRule = { hostname, service }
    if (input.noTlsVerify && service.startsWith('https://')) {
      rule.originRequest = { noTLSVerify: true }
    }
    await this.saveIngress(tunnelId, upsertRule(ingress, rule))

    for (const record of conflicting) {
      await api.request(
        'DELETE',
        `/zones/${zone.id}/dns_records/${record.id}`,
        undefined,
        t('mengubah DNS (Zone › DNS › Edit)')
      )
    }
    if (!records.some((r) => r.type === 'CNAME' && r.content === target)) {
      await api.request(
        'POST',
        `/zones/${zone.id}/dns_records`,
        {
          type: 'CNAME',
          name: hostname,
          content: target,
          proxied: true,
          comment: 'Dibuat oleh Seasible untuk Cloudflare Tunnel'
        },
        t('membuat DNS (Zone › DNS › Edit)')
      )
    }
    return { routes: await this.routes(tunnelId) }
  }

  /**
   * Hapus rute. `path` memilih satu aturan bila hostname punya beberapa aturan path; tanpa
   * `path` semua aturan hostname itu dihapus. Record DNS hanya dihapus bila hostname itu tidak
   * lagi dipakai aturan lain di tunnel ini.
   */
  async removeRoute(
    tunnelId: string,
    hostname: string,
    path?: string | null
  ): Promise<CloudflareRoute[]> {
    const { api } = await this.client()
    const id = cleanId(tunnelId)
    const name = String(hostname ?? '').trim()
    const ingress = removeRule(await this.ingress(id), name, path)
    await this.saveIngress(id, ingress)
    if (!ingress.some((r) => r.hostname === name)) {
      const zone = zoneFor(await this.zones(), name)
      if (zone) await this.deleteTunnelDns(api, zone.id, name, id)
    }
    return routesOf(ingress)
  }

  /** Pasang cloudflared di host target dan sambungkan ke tunnel. Token lewat file vars rahasia. */
  async install(request: CloudflareInstallRequest): Promise<RunSummary> {
    const { api, account } = await this.client()
    const id = cleanId(request.tunnelId)
    const limit = String(request.limit ?? '').trim()
    if (!limit) throw new Error(t('Pilih server tujuan.'))
    const [tunnel, token] = await Promise.all([
      api.request<ApiTunnel>(
        'GET',
        `/accounts/${account.id}/cfd_tunnel/${id}`,
        undefined,
        t('membaca tunnel')
      ),
      api.request<string>(
        'GET',
        `/accounts/${account.id}/cfd_tunnel/${id}/token`,
        undefined,
        t('mengambil token tunnel (Account › Cloudflare Tunnel › Edit)')
      )
    ])
    if (typeof token !== 'string' || !/^[A-Za-z0-9._=+/-]+$/.test(token)) {
      throw new CloudflareError(t('Token tunnel dari Cloudflare tidak dikenali. Coba lagi.'))
    }

    const label = `Cloudflare Tunnel ${tunnel.name}`
    const { tasks } = buildRecipeTasks('cloudflared', { token: '' }, label)
    const play = {
      name: `Cloudflare Tunnel | ${tunnel.name}`,
      hosts: 'all',
      become: true,
      gather_facts: false,
      vars_files: [VARS_FILE],
      tasks: [
        ...tasks,
        ...cloudflaredServiceTasks('{{ seasible_cf_token }}').map((t) => ({
          ...t,
          name: `${label} | ${t.name}`
        }))
      ]
    }
    const name = 'cloudflare-tunnel.yml'
    return this.runs.startWithPlaybook(
      { name, content: renderPlaybook([play]) },
      { playbook: name, limit, checkMode: false, verbosity: 0, extraVars: '' },
      {
        label: t('Pasang {name}', { name: label }),
        files: [
          {
            path: VARS_FILE,
            content: `# Dibuat oleh Seasible. Dihapus otomatis setelah run.\nseasible_cf_token: !unsafe '${token}'\n`
          }
        ]
      }
    )
  }

  /* ---------- Internal ---------- */

  private async client(): Promise<{ api: CloudflareApi; account: CloudflareAccount }> {
    const token = await this.secrets.get(TOKEN_KEY)
    if (!token) throw new Error(t('Cloudflare belum terhubung. Masukkan API token dulu.'))
    const { account } = await this.store.read()
    if (!account) throw new Error(t('Akun Cloudflare belum dipilih. Hubungkan ulang token.'))
    return { api: new CloudflareApi(token, this.fetcher, this.base), account }
  }

  private async ingress(tunnelId: string): Promise<IngressRule[]> {
    const { api, account } = await this.client()
    const res = await api.request<TunnelConfig | null>(
      'GET',
      `/accounts/${account.id}/cfd_tunnel/${tunnelId}/configurations`,
      undefined,
      t('membaca rute tunnel')
    )
    return res?.config?.ingress ?? []
  }

  private async saveIngress(tunnelId: string, ingress: IngressRule[]): Promise<void> {
    const { api, account } = await this.client()
    const current = await api
      .request<TunnelConfig | null>(
        'GET',
        `/accounts/${account.id}/cfd_tunnel/${tunnelId}/configurations`,
        undefined,
        t('membaca rute tunnel')
      )
      .catch(() => null)
    // Pertahankan pengaturan lain (warp-routing, originRequest global) apa adanya.
    const config = { ...(current?.config ?? {}), ingress }
    await api.request(
      'PUT',
      `/accounts/${account.id}/cfd_tunnel/${tunnelId}/configurations`,
      { config },
      t('mengubah rute tunnel (Account › Cloudflare Tunnel › Edit)')
    )
  }

  private dnsRecords(
    api: CloudflareApi,
    zoneId: string,
    hostname: string
  ): Promise<ApiDnsRecord[]> {
    return api
      .list<ApiDnsRecord>(
        `/zones/${zoneId}/dns_records?name=${encodeURIComponent(hostname)}`,
        t('membaca DNS (Zone › DNS › Read)')
      )
      .then((records) => records.filter((r) => ['A', 'AAAA', 'CNAME'].includes(r.type ?? '')))
  }

  /** Hapus hanya CNAME yang menunjuk ke tunnel ini; record lain tidak disentuh. */
  private async deleteTunnelDns(
    api: CloudflareApi,
    zoneId: string,
    hostname: string,
    tunnelId: string
  ): Promise<void> {
    const target = `${tunnelId}.cfargotunnel.com`
    for (const record of await this.dnsRecords(api, zoneId, hostname)) {
      if (record.type === 'CNAME' && record.content === target) {
        await api.request(
          'DELETE',
          `/zones/${zoneId}/dns_records/${record.id}`,
          undefined,
          t('menghapus DNS (Zone › DNS › Edit)')
        )
      }
    }
  }
}

function toZone(z: ApiZone): CloudflareZone {
  return {
    id: z.id,
    name: String(z.name ?? ''),
    status: z.status ?? 'pending',
    plan: z.plan?.name,
    nameServers: z.name_servers ?? [],
    originalNameServers: z.original_name_servers ?? [],
    paused: Boolean(z.paused)
  }
}

function toTunnel(t: ApiTunnel): CloudflareTunnel {
  return {
    id: t.id,
    name: String(t.name ?? t.id ?? ''),
    status: t.status ?? 'inactive',
    createdAt: t.created_at ?? '',
    connectors: (t.connections ?? []).map((c) => ({
      colo: c.colo_name ?? '',
      originIp: c.origin_ip ?? '',
      version: c.client_version ?? '',
      openedAt: c.opened_at ?? ''
    }))
  }
}

/** ID Cloudflare berupa hex atau UUID; tolak isian lain supaya path API tidak bisa dibelokkan. */
function cleanId(value: string): string {
  const id = String(value ?? '').trim()
  if (!/^[A-Fa-f0-9-]{16,64}$/.test(id)) throw new Error(t('ID Cloudflare tidak valid.'))
  return id
}

/** Zona dengan akhiran terpanjang yang cocok dengan hostname. */
function zoneFor(zones: CloudflareZone[], hostname: string): CloudflareZone | undefined {
  return zones
    .filter((z) => hostname === z.name || hostname.endsWith(`.${z.name}`))
    .sort((a, b) => b.name.length - a.name.length)[0]
}
