import type {
  CloudflareDnsInput,
  CloudflareDnsType,
  CloudflareZone,
  RunSummary
} from '@shared/types'
import { t } from '../app/locale'
import { dnsPayload, type CloudflareService } from '../services/cloudflare.service'

/**
 * Tools Asisten AI untuk Cloudflare: membaca domain, DNS, tunnel, dan rute; mengubahnya
 * selalu lewat kartu izin (mode Otomatis hanya melewati yang tidak berisiko).
 */

const str = { type: 'string' } as const

export const CLOUDFLARE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'cloudflare_overview',
      description:
        'Ringkasan akun Cloudflare yang terhubung: semua domain (status, name server) dan semua tunnel beserta status, server yang tersambung, dan rute hostname → layanan.',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cloudflare_dns_list',
      description:
        'Daftar record DNS satu domain di Cloudflare (id, jenis, nama, isi, proxy, TTL).',
      parameters: {
        type: 'object',
        properties: {
          domain: { ...str, description: 'Nama domain, misalnya contoh.com.' },
          search: { ...str, description: 'Saring nama atau isi record (opsional).' }
        },
        required: ['domain']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cloudflare_dns_save',
      description:
        'Buat record DNS baru, atau ubah record yang ada bila record_id diisi. Jenis: A, AAAA, CNAME, TXT, MX, NS. Proxy hanya untuk A/AAAA/CNAME; matikan proxy untuk SSH, mail, VPN, dan port non-HTTP.',
      parameters: {
        type: 'object',
        properties: {
          domain: str,
          record_id: { ...str, description: 'Kosong untuk record baru.' },
          type: { type: 'string', enum: ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS'] },
          name: { ...str, description: '@ untuk domain utama, atau subdomain seperti "api".' },
          content: str,
          proxied: { type: 'boolean' },
          ttl: { type: 'number', description: '1 = otomatis.' },
          priority: { type: 'number', description: 'Wajib untuk MX.' },
          comment: str
        },
        required: ['domain', 'type', 'name', 'content', 'proxied']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cloudflare_dns_delete',
      description: 'Hapus satu record DNS (id dari cloudflare_dns_list).',
      parameters: {
        type: 'object',
        properties: { domain: str, record_id: str },
        required: ['domain', 'record_id']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cloudflare_tunnel_create',
      description: 'Buat Cloudflare Tunnel baru (biasanya satu per server).',
      parameters: {
        type: 'object',
        properties: { name: { ...str, description: 'huruf, angka, titik, minus.' } },
        required: ['name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cloudflare_route_add',
      description:
        'Tambah atau ubah rute tunnel: hostname di internet diteruskan ke layanan di server (misalnya http://localhost:3000). Record DNS CNAME ke tunnel dibuat otomatis. Bila hostname sudah punya record lain, tidak ada yang diubah kecuali overwrite_dns true (tanyakan pengguna dulu).',
      parameters: {
        type: 'object',
        properties: {
          tunnel: { ...str, description: 'Nama atau id tunnel.' },
          domain: str,
          subdomain: { ...str, description: 'Kosong untuk domain utama.' },
          service: {
            ...str,
            description: 'URL layanan dari sisi server, misalnya http://localhost:5678.'
          },
          no_tls_verify: { type: 'boolean', description: 'Untuk layanan https lokal self-signed.' },
          overwrite_dns: { type: 'boolean' }
        },
        required: ['tunnel', 'domain', 'subdomain', 'service']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cloudflare_route_remove',
      description:
        'Hapus rute hostname dari tunnel. Tanpa path: semua aturan hostname itu dihapus beserta CNAME-nya. Dengan path: hanya aturan path itu; CNAME tetap bila hostname masih dipakai aturan lain.',
      parameters: {
        type: 'object',
        properties: {
          tunnel: str,
          hostname: str,
          path: {
            ...str,
            description: 'Opsional. Pola path aturan yang dihapus, persis seperti di daftar rute.'
          }
        },
        required: ['tunnel', 'hostname']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cloudflare_install',
      description:
        'Pasang cloudflared di server (host/group Inventory) dan sambungkan ke tunnel. Mengembalikan hasil run.',
      parameters: {
        type: 'object',
        properties: { tunnel: str, target: { ...str, description: 'Nama host atau group.' } },
        required: ['tunnel', 'target']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'cloudflare_zone_setting',
      description:
        'Ubah pengaturan domain: ssl (off, flexible, full, strict) atau always_use_https (true/false). Butuh izin token Zone Settings.',
      parameters: {
        type: 'object',
        properties: {
          domain: str,
          setting: { type: 'string', enum: ['ssl', 'always_use_https'] },
          value: { type: ['string', 'boolean'] }
        },
        required: ['domain', 'setting', 'value']
      }
    }
  }
] as const

export interface CloudflareToolContext {
  cf: CloudflareService
  /** Tampilkan kartu izin; true bila disetujui. `reason` kosong = boleh otomatis. */
  approve(request: {
    title: string
    command: string
    target: string
    reason: string
  }): Promise<boolean>
  progress(summary: string, status: 'running' | 'done' | 'error' | 'denied', runId?: string): void
  waitRun(run: RunSummary): Promise<string>
}

const DENIED = 'Pengguna MENOLAK aksi ini. Jangan ulangi; tanyakan atau tawarkan alternatif.'

async function zoneByName(cf: CloudflareService, raw: unknown): Promise<CloudflareZone> {
  const name = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
  const zones = await cf.zones()
  const zone =
    zones.find((z) => z.name === name) ??
    zones
      .filter((z) => name.endsWith(`.${z.name}`))
      .sort((a, b) => b.name.length - a.name.length)[0]
  if (!zone)
    throw new Error(
      `Domain "${name}" tidak ada di akun Cloudflare ini. Domain yang ada: ${zones.map((z) => z.name).join(', ') || '(kosong)'}`
    )
  return zone
}

async function tunnelByName(
  cf: CloudflareService,
  raw: unknown
): Promise<{ id: string; name: string }> {
  const key = String(raw ?? '').trim()
  const tunnels = await cf.tunnels()
  const tunnel = tunnels.find((t) => t.id === key || t.name === key)
  if (!tunnel)
    throw new Error(
      `Tunnel "${key}" tidak ada. Tunnel yang ada: ${tunnels.map((t) => t.name).join(', ') || '(belum ada)'}`
    )
  return tunnel
}

/** Jalankan satu tool Cloudflare; mengembalikan teks hasil untuk model. */
export async function runCloudflareTool(
  name: string,
  args: Record<string, unknown>,
  ctx: CloudflareToolContext
): Promise<string> {
  const { cf } = ctx
  if (!(await cf.status()).connected)
    return 'Cloudflare belum terhubung. Minta pengguna memasukkan API token di halaman Cloudflare.'

  switch (name) {
    case 'cloudflare_overview': {
      ctx.progress(t('Membaca domain dan tunnel Cloudflare'), 'running')
      const [status, zones, tunnels, insight] = await Promise.all([
        cf.status(),
        cf.zones(),
        cf.tunnels(),
        cf.tunnelInsight().catch(() => null)
      ])
      const routes = await Promise.all(tunnels.map((t) => cf.routes(t.id).catch(() => [])))
      const blocked = insight?.hidden.filter((h) => h.state === 'no-access') ?? []
      const missing = insight?.hidden.filter((h) => h.state === 'missing') ?? []
      ctx.progress(t('Membaca domain dan tunnel Cloudflare'), 'done')
      return JSON.stringify({
        account: status.account?.name,
        domains: zones.map((z) => ({
          name: z.name,
          status: z.status,
          plan: z.plan,
          ...(z.status !== 'active' ? { name_servers_to_set: z.nameServers } : {})
        })),
        tunnels: tunnels.map((t, i) => ({
          name: t.name,
          id: t.id,
          status: t.status,
          servers: t.connectors.map((c) => c.originIp),
          routes: routes[i].map((r) => ({
            hostname: r.hostname,
            ...(r.path ? { path: r.path } : {}),
            service: r.service
          }))
        })),
        ...(blocked.length
          ? {
              tunnels_hidden_from_token: blocked.map((h) => ({ id: h.id, hostnames: h.hostnames })),
              token_problem: insight?.accountAccess
                ? 'Token belum punya izin Account › Cloudflare Tunnel, jadi tunnel di atas tidak bisa dibaca atau diubah. Minta pengguna menambah izin itu di token lalu klik Cek ulang di halaman Cloudflare.'
                : `Token hanya mencakup domain, belum akun ${status.account?.name ?? ''}, jadi Cloudflare menyembunyikan semua tunnel. Minta pengguna mengedit token: Account Resources › Include › akunnya, dan izin Account › Cloudflare Tunnel › Edit. Token yang diedit tetap sama, cukup klik Cek ulang di halaman Cloudflare.`
            }
          : {}),
        ...(missing.length
          ? {
              dns_pointing_to_missing_tunnels: missing.map((h) => ({
                id: h.id,
                hostnames: h.hostnames
              }))
            }
          : {})
      })
    }
    case 'cloudflare_dns_list': {
      const zone = await zoneByName(cf, args.domain)
      ctx.progress(t('Membaca DNS {name}', { name: zone.name }), 'running')
      const q = String(args.search ?? '').toLowerCase()
      const records = (await cf.listDns(zone.id)).filter(
        (r) => !q || `${r.name} ${r.content}`.toLowerCase().includes(q)
      )
      ctx.progress(t('Membaca DNS {name}', { name: zone.name }), 'done')
      return JSON.stringify(records.slice(0, 200))
    }
    case 'cloudflare_dns_save': {
      const zone = await zoneByName(cf, args.domain)
      const id = String(args.record_id ?? '').trim()
      const input: CloudflareDnsInput = {
        zoneId: zone.id,
        id: id || undefined,
        type: String(args.type ?? '').toUpperCase() as CloudflareDnsType,
        name: String(args.name ?? ''),
        content: String(args.content ?? ''),
        proxied: Boolean(args.proxied),
        ttl: Number(args.ttl) || 1,
        priority: args.priority === undefined ? undefined : Number(args.priority),
        comment: args.comment ? String(args.comment) : undefined
      }
      // Validasi dulu: input yang salah tidak perlu sampai ke kartu izin.
      const payload = dnsPayload(input, zone.name)
      const label = `${id ? t('Ubah') : t('Tambah')} ${input.type} ${String(payload.name)} → ${input.content}${payload.proxied ? ' (proxy)' : ''}`
      const ok = await ctx.approve({
        title: t('AI ingin mengubah DNS Cloudflare untuk'),
        command: label,
        target: zone.name,
        reason: id ? t('mengubah record DNS yang sudah ada') : ''
      })
      if (!ok) {
        ctx.progress(label, 'denied')
        return DENIED
      }
      ctx.progress(label, 'running')
      const record = await cf.saveDns(input)
      ctx.progress(label, 'done')
      return JSON.stringify({ saved: record })
    }
    case 'cloudflare_dns_delete': {
      const zone = await zoneByName(cf, args.domain)
      const id = String(args.record_id ?? '').trim()
      const record = (await cf.listDns(zone.id)).find((r) => r.id === id)
      if (!record)
        return `Record ${id} tidak ada di ${zone.name}. Baca ulang dengan cloudflare_dns_list.`
      const label = `${t('Hapus')} ${record.type} ${record.name} → ${record.content}`
      const ok = await ctx.approve({
        title: t('AI ingin menghapus DNS Cloudflare di'),
        command: label,
        target: zone.name,
        reason: t('menghapus record DNS')
      })
      if (!ok) {
        ctx.progress(label, 'denied')
        return DENIED
      }
      await cf.deleteDns(zone.id, id)
      ctx.progress(label, 'done')
      return 'Record dihapus.'
    }
    case 'cloudflare_tunnel_create': {
      const tunnelName = String(args.name ?? '').trim()
      const label = t('Buat tunnel {name}', { name: tunnelName })
      const ok = await ctx.approve({
        title: t('AI ingin membuat tunnel di'),
        command: label,
        target: 'Cloudflare',
        reason: ''
      })
      if (!ok) {
        ctx.progress(label, 'denied')
        return DENIED
      }
      const tunnel = await cf.createTunnel(tunnelName)
      ctx.progress(label, 'done')
      return JSON.stringify({
        created: { name: tunnel.name, id: tunnel.id, status: tunnel.status }
      })
    }
    case 'cloudflare_route_add': {
      const [tunnel, zone] = await Promise.all([
        tunnelByName(cf, args.tunnel),
        zoneByName(cf, args.domain)
      ])
      const sub = String(args.subdomain ?? '')
        .trim()
        .replace(new RegExp(`\\.?${zone.name.replace(/\./g, '\\.')}$`), '')
      const hostname = sub && sub !== '@' ? `${sub}.${zone.name}` : zone.name
      const overwrite = Boolean(args.overwrite_dns)
      const label = t('Rute {hostname} → {service} (tunnel {tunnel})', {
        hostname,
        service: String(args.service ?? ''),
        tunnel: tunnel.name
      })
      const ok = await ctx.approve({
        title: t('AI ingin menambah rute Cloudflare Tunnel'),
        command: label,
        target: zone.name,
        reason: overwrite ? t('menimpa record DNS yang sudah ada') : ''
      })
      if (!ok) {
        ctx.progress(label, 'denied')
        return DENIED
      }
      ctx.progress(label, 'running')
      const result = await cf.addRoute({
        tunnelId: tunnel.id,
        zoneId: zone.id,
        subdomain: sub === '@' ? '' : sub,
        service: String(args.service ?? ''),
        noTlsVerify: Boolean(args.no_tls_verify),
        overwriteDns: overwrite
      })
      if (result.dnsConflict) {
        ctx.progress(label, 'error')
        return `Tidak ada yang diubah: ${hostname} sudah punya record ${result.dnsConflict.type} → ${result.dnsConflict.content}. Tanyakan pengguna apakah record itu boleh ditimpa, lalu panggil lagi dengan overwrite_dns true.`
      }
      ctx.progress(label, 'done')
      return JSON.stringify({ routes: result.routes })
    }
    case 'cloudflare_route_remove': {
      const tunnel = await tunnelByName(cf, args.tunnel)
      const hostname = String(args.hostname ?? '')
        .trim()
        .toLowerCase()
      const path = typeof args.path === 'string' && args.path.trim() ? args.path.trim() : undefined
      const label = t('Hapus rute {route} dari tunnel {tunnel}', {
        route: `${hostname}${path ? ` (path ${path})` : ''}`,
        tunnel: tunnel.name
      })
      const ok = await ctx.approve({
        title: t('AI ingin menghapus rute Cloudflare Tunnel'),
        command: label,
        target: hostname,
        reason: t('menghapus rute domain')
      })
      if (!ok) {
        ctx.progress(label, 'denied')
        return DENIED
      }
      const routes = await cf.removeRoute(tunnel.id, hostname, path)
      ctx.progress(label, 'done')
      return JSON.stringify({ routes })
    }
    case 'cloudflare_install': {
      const tunnel = await tunnelByName(cf, args.tunnel)
      const target = String(args.target ?? '').trim()
      const label = t('Pasang cloudflared untuk tunnel {name}', { name: tunnel.name })
      const ok = await ctx.approve({
        title: t('AI ingin memasang cloudflared di'),
        command: label,
        target,
        reason: ''
      })
      if (!ok) {
        ctx.progress(label, 'denied')
        return DENIED
      }
      ctx.progress(label, 'running')
      const run = await cf.install({ tunnelId: tunnel.id, limit: target })
      ctx.progress(label, 'running', run.id)
      return ctx.waitRun(run)
    }
    case 'cloudflare_zone_setting': {
      const zone = await zoneByName(cf, args.domain)
      const key = args.setting === 'always_use_https' ? 'always_use_https' : 'ssl'
      const value =
        key === 'always_use_https'
          ? args.value === true || args.value === 'true' || args.value === 'on'
          : String(args.value ?? '')
      const label = `${key === 'ssl' ? t('Mode SSL') : t('Selalu HTTPS')} → ${String(value)}`
      const ok = await ctx.approve({
        title: t('AI ingin mengubah pengaturan Cloudflare untuk'),
        command: label,
        target: zone.name,
        reason: t('mengubah pengaturan SSL/HTTPS domain')
      })
      if (!ok) {
        ctx.progress(label, 'denied')
        return DENIED
      }
      const settings = await cf.setZoneSetting(zone.id, key, value)
      ctx.progress(label, 'done')
      return JSON.stringify(settings)
    }
    default:
      return `Tool "${name}" tidak dikenal.`
  }
}
