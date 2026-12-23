import type { CloudflareRoute } from '@shared/types'
import { t } from '../app/locale'

/** Satu aturan ingress cloudflared (lihat konfigurasi tunnel yang dikelola dashboard). */
export interface IngressRule {
  hostname?: string
  path?: string
  service: string
  originRequest?: Record<string, unknown>
  [key: string]: unknown
}

/** Aturan terakhir wajib tanpa hostname: semua permintaan lain dijawab 404. */
export const CATCH_ALL: IngressRule = { service: 'http_status:404' }

const SERVICE =
  /^(?:(?:https?|tcp|ssh|rdp|smb|unix):\/\/[A-Za-z0-9._~:/[\]@-]+|http_status:\d{3}|hello_world)$/
const LABEL = /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)$/

/**
 * Rapikan alamat layanan. Angka saja dianggap port HTTP di server itu sendiri, misalnya
 * `3000` menjadi `http://localhost:3000`.
 */
export function normalizeService(raw: string): string {
  const value = raw.trim()
  if (/^\d{1,5}$/.test(value)) return `http://localhost:${value}`
  if (/^(localhost|127\.0\.0\.1|\[::1\]):\d{1,5}$/.test(value)) return `http://${value}`
  if (!SERVICE.test(value)) {
    throw new Error(
      t(
        'Layanan tidak valid. Isi port (3000) atau alamat lengkap seperti http://localhost:3000, https://localhost:8443, atau ssh://localhost:22.'
      )
    )
  }
  return value
}

/** Gabungkan subdomain dengan domain zona. Kosong berarti domain utama. */
export function buildHostname(subdomain: string, zone: string): string {
  const sub = subdomain.trim().toLowerCase().replace(/\.$/, '')
  if (!sub || sub === '@') return zone
  if (sub.endsWith(`.${zone}`) || sub === zone) return sub
  if (!sub.split('.').every((label) => LABEL.test(label))) {
    throw new Error(
      t('Subdomain hanya boleh berisi huruf, angka, dan tanda minus, misalnya "app".')
    )
  }
  return `${sub}.${zone}`
}

export function routesOf(ingress: IngressRule[]): CloudflareRoute[] {
  return ingress
    .filter((rule) => rule.hostname)
    .map((rule) => ({
      hostname: rule.hostname!,
      ...(rule.path ? { path: rule.path } : {}),
      service: rule.service,
      noTlsVerify: rule.originRequest?.noTLSVerify === true
    }))
}

/** Tambah atau ganti aturan untuk hostname, dengan catch-all selalu di akhir. */
export function upsertRule(ingress: IngressRule[], rule: IngressRule): IngressRule[] {
  const rules = ingress.filter((r) => r.hostname)
  const index = rules.findIndex((r) => r.hostname === rule.hostname && !r.path)
  // Rute yang diubah tetap di posisinya; rute baru ditaruh sebelum catch-all.
  if (index >= 0) rules[index] = rule
  else rules.push(rule)
  return [...rules, catchAllOf(ingress)]
}

/**
 * Hapus aturan untuk hostname. Tanpa `path` (undefined) semua aturan hostname itu dihapus;
 * dengan `path` hanya aturan dengan path itu, dan `null` berarti aturan tanpa path.
 */
export function removeRule(
  ingress: IngressRule[],
  hostname: string,
  path?: string | null
): IngressRule[] {
  const matches = (r: IngressRule): boolean =>
    r.hostname === hostname && (path === undefined || (r.path || null) === (path || null))
  const rest = ingress.filter((r) => r.hostname && !matches(r))
  return [...rest, catchAllOf(ingress)]
}

/** Pakai catch-all yang sudah ada (bisa saja bukan 404), atau default 404. */
function catchAllOf(ingress: IngressRule[]): IngressRule {
  return ingress.find((r) => !r.hostname) ?? CATCH_ALL
}
