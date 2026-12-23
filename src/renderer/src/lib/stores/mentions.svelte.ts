import type { Host } from '@shared/types'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import { mentionToken, type MentionOption } from '../utils/mentions'
import { cloudflare } from './cloudflare.svelte'
import { inventory } from './inventory.svelte'
import { fullestDisk, memoryPercent, monitoring } from './monitoring.svelte'
import { playbooks } from './playbooks.svelte'
import { skills } from './skills.svelte'
import { workflows } from './workflows.svelte'

const pct = (n: number | null | undefined): string => (n == null ? '?' : `${Math.round(n)}%`)

/** Ringkasan satu server untuk AI: data inventory plus hasil pantauan terakhir bila ada. */
function hostContext(host: Host): string {
  const groups = host.groupIds.map((id) => inventory.groupName(id)).filter(Boolean)
  const parts = [
    `server "${host.name}" di inventory`,
    `alamat ${host.address}:${host.port}`,
    `user SSH ${host.user || 'root'}`,
    `akses root lewat ${host.becomeMethod ?? 'sudo'}`,
    groups.length ? `group ${groups.join(', ')}` : 'tanpa group',
    host.disabled ? 'NONAKTIF (jangan dihubungi)' : 'aktif'
  ]
  if (host.notes) parts.push(`catatan: ${host.notes.replace(/\s+/g, ' ').slice(0, 200)}`)
  const m = monitoring.metrics.get(host.id)
  if (m?.status === 'online') {
    const disk = fullestDisk(m)
    parts.push(
      `pantauan terakhir: online, ${m.os ?? 'OS ?'}, CPU ${pct(m.cpuPercent)}, RAM ${pct(memoryPercent(m))}` +
        (disk ? `, disk ${disk.mount} ${pct(disk.percent)}` : '') +
        (m.failedServices?.length ? `, service gagal: ${m.failedServices.join(', ')}` : '')
    )
  } else if (m) parts.push(`pantauan terakhir: ${m.status}${m.error ? ` (${m.error})` : ''}`)
  return parts.join('; ')
}

/** Pilihan "@" dari data yang sudah dimuat aplikasi. */
class MentionsStore {
  options = $derived.by((): MentionOption[] => {
    const list: MentionOption[] = []
    for (const host of inventory.hosts) {
      const m = monitoring.metrics.get(host.id)
      list.push({
        kind: 'host',
        token: mentionToken(host.name),
        name: host.name,
        detail: `${host.user || 'root'}@${host.address}${host.port !== 22 ? `:${host.port}` : ''}`,
        state: host.disabled
          ? 'inactive'
          : m
            ? m.status === 'online'
              ? 'online'
              : 'offline'
            : undefined,
        context: hostContext(host)
      })
    }
    for (const group of inventory.groups) {
      const members = inventory.hosts.filter((h) => h.groupIds.includes(group.id))
      list.push({
        kind: 'group',
        token: mentionToken(group.name),
        name: group.name,
        detail: t('{n} server', { n: members.length }),
        context: `group "${group.name}" berisi server: ${members.map((h) => h.name).join(', ') || '(kosong)'}`
      })
    }
    for (const zone of cloudflare.zones) {
      list.push({
        kind: 'domain',
        token: mentionToken(zone.name),
        name: zone.name,
        detail: `Cloudflare · ${zone.status}`,
        context: `domain "${zone.name}" di Cloudflare (status ${zone.status}); kelola dengan tools cloudflare_*`
      })
    }
    for (const wf of workflows.list) {
      list.push({
        kind: 'workflow',
        token: mentionToken(wf.name),
        name: wf.name,
        detail: t('{n} langkah', { n: wf.nodeCount }),
        context: `workflow "${wf.name}" (workflow_id ${wf.id}${wf.description ? `, ${wf.description}` : ''})`
      })
    }
    for (const file of playbooks.items) {
      list.push({
        kind: 'playbook',
        token: mentionToken(file.name),
        name: file.name,
        detail: 'Playbook',
        context: `playbook "${file.name}" di halaman Playbooks (baca dengan read_playbook)`
      })
    }
    for (const skill of skills.list) {
      list.push({
        kind: 'skill',
        token: mentionToken(skill.name),
        name: skill.name,
        detail: skill.title,
        context: `pengguna minta memakai skill "${skill.name}" (${skill.title}); baca dengan read_skill bila belum`
      })
    }
    return list
  })

  /** Token yang dikenal (huruf kecil), untuk menyorot rujukan di teks. */
  known = $derived(new Set(this.options.map((o) => o.token.toLowerCase())))

  private loaded = false

  /** Muat data yang belum ada saat menu "@" pertama kali dibuka. */
  ensureLoaded(): void {
    if (this.loaded) return
    this.loaded = true
    const quiet = (p: Promise<unknown>): void => void p.catch(() => undefined)
    if (!inventory.hosts.length) quiet(inventory.load())
    if (!workflows.list.length) quiet(workflows.loadList())
    if (!playbooks.items.length) quiet(playbooks.load())
    if (!skills.loaded) quiet(skills.load())
    // Cukup daftar domain; halaman Cloudflare memuat sisanya sendiri saat dibuka.
    if (!cloudflare.zones.length)
      quiet(
        cloudflare.loadStatus().then(async () => {
          if (cloudflare.status?.connected && !cloudflare.zones.length)
            cloudflare.zones = await api.cloudflare.zones()
        })
      )
  }

  isKnown = (token: string): boolean => this.known.has(token.toLowerCase())
}

export const mentions = new MentionsStore()
