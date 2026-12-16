import type { Group, Host } from '@shared/types'

export interface InventorySnapshot {
  hosts: Host[]
  groups: Group[]
}

const SAFE_VALUE = /^[A-Za-z0-9_./:@%+-]+$/

/** Nilai yang mengandung spasi atau karakter khusus dibungkus petik ganda. */
function quote(value: string): string {
  if (SAFE_VALUE.test(value)) return value
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

const byName = <T extends { name: string }>(a: T, b: T): number => a.name.localeCompare(b.name)

/** Path key di control node untuk sebuah host, atau undefined bila host tidak memakai key khusus. */
export type KeyPathResolver = (host: Host) => string | undefined

function hostLine(host: Host, keyPathFor: KeyPathResolver): string {
  const parts = [host.name, `ansible_host=${quote(host.address)}`]
  if (host.port && host.port !== 22) parts.push(`ansible_port=${host.port}`)
  if (host.user) parts.push(`ansible_user=${quote(host.user)}`)
  const keyPath = keyPathFor(host)
  if (keyPath) parts.push(`ansible_ssh_private_key_file=${quote(keyPath)}`)
  for (const [key, value] of Object.entries(host.vars)) parts.push(`${key}=${quote(value)}`)
  return parts.join(' ')
}

/** Ubah data inventory menjadi file inventory Ansible format INI. */
export function renderInventoryIni(
  { hosts, groups }: InventorySnapshot,
  keyPathFor: KeyPathResolver = () => undefined,
  /** Variabel untuk semua host (`[all:vars]`). Variabel host atau group tetap menang. */
  allVars: Record<string, string> = {}
): string {
  const sortedHosts = [...hosts].sort(byName)
  const lines: string[] = ['# Dibuat otomatis oleh Seasible. Perubahan manual akan ditimpa.', '']

  lines.push(...sortedHosts.map((host) => hostLine(host, keyPathFor)))

  const common = Object.entries(allVars)
  if (common.length > 0) {
    lines.push('', '[all:vars]', ...common.map(([key, value]) => `${key}=${quote(value)}`))
  }

  for (const group of [...groups].sort(byName)) {
    const members = sortedHosts.filter((host) => host.groupIds.includes(group.id))
    lines.push('', `[${group.name}]`, ...members.map((host) => host.name))

    const vars = Object.entries(group.vars)
    if (vars.length > 0) {
      lines.push(
        '',
        `[${group.name}:vars]`,
        ...vars.map(([key, value]) => `${key}=${quote(value)}`)
      )
    }
  }

  return `${lines.join('\n')}\n`
}
