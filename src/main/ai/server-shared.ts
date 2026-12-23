import { posix } from 'node:path'
import type { Client } from 'ssh2'
import type { Host } from '@shared/types'
import { runRoot } from '../clone/remote'
import type { InventoryService } from '../services/inventory.service'
import type { HostConnector } from '../ssh/host-connector'

/** Bagian bersama tools asisten yang bekerja lewat SSH langsung dari komputer ini. */

export interface ServerToolContext {
  inventory: InventoryService
  connector: HostConnector
  signal: AbortSignal
  /** Kartu izin; true bila disetujui. `reason` kosong = boleh otomatis di mode Otomatis. */
  approve(request: {
    title: string
    command: string
    target: string
    asRoot: boolean
    reason: string
  }): Promise<boolean>
  progress(summary: string, status: 'running' | 'done' | 'error' | 'denied'): void
  /** Folder di komputer ini yang tidak boleh diunggah (data rahasia Seasible). */
  privateDirs?: string[]
}

export const DENIED = 'Pengguna MENOLAK aksi ini. Jangan ulangi; tanyakan atau tawarkan alternatif.'
export const GZIP = '(command -v pigz >/dev/null 2>&1 && pigz -1 || gzip -1)'
export const GUNZIP = '(command -v pigz >/dev/null 2>&1 && pigz -dc || gzip -dc)'
export const MAX_WRITE = 512 * 1024
export const OWNER = /^[a-z_][\w.-]*(:[a-z_][\w.-]*)?$/i
/** Folder sistem yang tidak boleh jadi tujuan salinan secara utuh. */
export const SYSTEM_ROOTS =
  /^\/(bin|sbin|lib|lib32|lib64|libx32|usr|boot|proc|sys|dev|run|etc|var|opt|home|root|srv|tmp)?$/
export const SYSTEM_AREA = /^\/(etc|usr|boot|bin|sbin|lib\w*|var\/lib)\//
export const CRITICAL_FILE =
  /^\/etc\/(ssh\/|sudoers|fstab$|crypttab$|network\/|netplan\/|hosts$|resolv\.conf$|pam\.d\/|security\/|default\/grub$)|^\/boot\/|authorized_keys$/

export const formatBytes = (bytes: number): string => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(value < 10 && unit ? 1 : 0)} ${units[unit]}`
}

/** Satu baris "label  isi" di kartu izin, isinya sejajar di semua bahasa. */
export const field = (label: string, value: string): string => `${label.padEnd(8)} ${value}`

export function cleanPath(raw: unknown): string {
  const value = String(raw ?? '').trim()
  if (!value.startsWith('/') || /[\0\n\r]/.test(value))
    throw new Error(`Path harus absolut, misalnya /home/app. Diterima: "${value}".`)
  const path = posix.normalize(value)
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

export interface Side {
  host: Host
  client: Client
  password: string | null
}

export async function findHost(inventory: InventoryService, raw: unknown): Promise<Host> {
  const name = String(raw ?? '').trim()
  const hosts = await inventory.listHosts()
  const host = hosts.find((h) => h.name === name)
  if (!host)
    throw new Error(
      `Host "${name}" tidak ada di inventory. Yang ada: ${hosts.map((h) => h.name).join(', ') || '(kosong)'}`
    )
  if (host.disabled) throw new Error(`Host ${host.name} sedang nonaktif di Inventory.`)
  if (host.becomeMethod === 'su' && host.user !== 'root')
    throw new Error(
      `${host.name} memakai su untuk root; tool ini butuh login root atau sudo. Pakai run_command.`
    )
  return host
}

export async function open(ctx: ServerToolContext, host: Host): Promise<Side> {
  // Password dulu: bila gagal dibaca, jangan sampai ada koneksi terbuka tanpa pemilik.
  const password = await ctx.inventory.sudoPasswordFor(host.id)
  const client = await ctx.connector.connect(host)
  return { host, client, password }
}

export function sh(
  side: Side,
  command: string,
  ctx: ServerToolContext,
  options: { input?: string; full?: boolean } = {}
): ReturnType<typeof runRoot> {
  return runRoot(side.client, command, side.password, {
    timeoutMs: 180_000,
    signal: ctx.signal,
    input: options.input,
    fullStdout: options.full
  })
}
