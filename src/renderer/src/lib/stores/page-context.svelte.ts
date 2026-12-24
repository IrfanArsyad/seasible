import { onMount } from 'svelte'
import type { HostMetrics } from '@shared/types'
import { describeWorkflow } from '@shared/workflow-layout'
import { NAV_SECTIONS } from '../components/layout/nav'
import { clone } from './clone.svelte'
import { cloudflare } from './cloudflare.svelte'
import { commands } from './commands.svelte'
import { database } from './database.svelte'
import { inventory } from './inventory.svelte'
import { fullestDisk, memoryPercent, monitoring } from './monitoring.svelte'
import { provisioning } from './provisioning.svelte'
import { router, type PageId } from './router.svelte'
import { runs } from './runs.svelte'
import { settings } from './settings.svelte'
import { terminals } from './terminal.svelte'
import { workflows } from './workflows.svelte'

/**
 * Konteks halaman untuk asisten AI: apa yang sedang terlihat di layar, supaya pertanyaan
 * seperti "ini kenapa?" atau "buatkan satu lagi" dijawab untuk halaman itu dulu.
 */

const MAX_FILE = 6_000
const MAX_LIST = 30
const TERMINAL_LINES = 40

/** Detail tambahan dari state lokal halaman (misalnya file yang sedang diedit). */
// Sengaja tidak reaktif: hanya dibaca saat pesan dikirim.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const providers = new Map<PageId, () => string[]>()

/**
 * Panggil saat inisialisasi komponen halaman. `describe` dibaca saat pesan dikirim, jadi
 * selalu berisi keadaan terbaru.
 */
export function providePageContext(page: PageId, describe: () => string[]): void {
  onMount(() => {
    providers.set(page, describe)
    return () => {
      if (providers.get(page) === describe) providers.delete(page)
    }
  })
}

export function pageLabel(page: PageId): string {
  return NAV_SECTIONS.flatMap((s) => s.items).find((i) => i.id === page)?.label ?? page
}

/** Pertanyaan contoh di chat kosong, sesuai halaman yang dibuka. */
export function pageSuggestions(page: PageId): string[] {
  return SUGGESTIONS[page] ?? GENERAL
}

const GENERAL = [
  'Cek kondisi semua server saya',
  'Kenapa run terakhir gagal? Bantu perbaiki',
  'Buatkan workflow untuk menyiapkan server baru yang aman',
  'Service apa yang gagal di server saya?'
]

const SUGGESTIONS: Partial<Record<PageId, string[]>> = {
  dashboard: GENERAL,
  inventory: [
    'Server mana yang belum bisa dihubungi?',
    'Cek akses root semua server',
    'Rapikan group server saya'
  ],
  monitoring: [
    'Server mana yang perlu diperhatikan sekarang?',
    'Kenapa CPU/RAM server ini tinggi?',
    'Perbaiki service yang gagal'
  ],
  database: [
    'Jelaskan user dan database di server ini',
    'Kenapa database tidak bisa diakses dari luar?',
    'Langkah aman membuat user aplikasi baru'
  ],
  clone: [
    'Apa saja yang ikut dan tidak ikut saat clone?',
    'Kenapa langkah clone ini gagal? Bantu perbaiki',
    'Checklist setelah pindah ke server baru'
  ],
  cloudflare: [
    'Online-kan aplikasi di port 3000 lewat tunnel',
    'Cek DNS domain ini, ada yang salah?',
    'Kenapa tunnel saya down?',
    'Arahkan subdomain baru ke server saya'
  ],
  workflow: [
    'Jelaskan workflow ini langkah demi langkah',
    'Apa yang kurang dari workflow ini supaya server aman?',
    'Tambahkan Certbot untuk SSL ke workflow ini'
  ],
  provisioning: [
    'Paket apa yang cocok untuk server Laravel?',
    'Jelaskan paket yang saya centang',
    'Port apa saja yang perlu dibuka di firewall?'
  ],
  playbooks: [
    'Jelaskan playbook yang sedang terbuka',
    'Buatkan playbook backup database harian',
    'Periksa playbook ini, ada yang salah?'
  ],
  commands: [
    'Perintah untuk cek disk yang hampir penuh',
    'Cek port yang terbuka di semua server',
    'Jelaskan hasil perintah terakhir'
  ],
  terminal: [
    'Jelaskan error di terminal ini',
    'Perintah apa berikutnya untuk memperbaikinya?',
    'Cek kenapa service ini tidak jalan'
  ],
  runs: [
    'Kenapa run ini gagal? Bantu perbaiki',
    'Ringkas hasil run ini',
    'Run mana yang gagal hari ini?'
  ],
  settings: [
    'Bantu cek koneksi control node',
    'Bedanya mode langsung dan control node?',
    'Kenapa Ansible tidak terdeteksi?'
  ]
}

/** Teks konteks yang dikirim bersama pesan. Kosong di layar penuh asisten. */
export function screenContext(): string {
  const page = router.current
  if (page === 'assistant') {
    return 'Layar penuh Asisten AI, bukan halaman tertentu. Jawab pertanyaan umum seperti biasa.'
  }
  const lines = [`Halaman: ${pageLabel(page)} (${page})`]
  try {
    lines.push(...(STORE_DETAILS[page]?.() ?? []), ...(providers.get(page)?.() ?? []))
  } catch {
    // Konteks hanya pelengkap; jangan sampai menggagalkan pengiriman pesan.
  }
  return lines.filter(Boolean).join('\n')
}

function hostName(id: string): string {
  return inventory.hosts.find((h) => h.id === id)?.name ?? id
}

/** Satu baris kondisi server dari data monitoring terakhir. */
export function metricsLine(name: string, m: HostMetrics | undefined): string {
  if (!m) return `${name}: belum ada data`
  if (m.status !== 'online') return `${name}: ${m.status}${m.error ? ` (${m.error})` : ''}`
  const parts = [`${name}: online`]
  if (typeof m.cpuPercent === 'number') parts.push(`CPU ${Math.round(m.cpuPercent)}%`)
  const mem = memoryPercent(m)
  if (mem !== null) parts.push(`RAM ${Math.round(mem)}%`)
  const disk = fullestDisk(m)
  if (disk) parts.push(`disk ${disk.mount} ${Math.round(disk.percent)}%`)
  if (m.failedServices?.length) parts.push(`service gagal: ${m.failedServices.join(', ')}`)
  return parts.join(', ')
}

function serverLines(): string[] {
  const hosts = inventory.hosts.slice(0, MAX_LIST)
  if (!hosts.length) return ['Belum ada server di inventory.']
  return [
    `Server (${inventory.hosts.length}):`,
    ...hosts.map(
      (h) =>
        `- ${h.disabled ? `${h.name}: dinonaktifkan` : metricsLine(h.name, monitoring.metrics.get(h.id))} [${h.user || 'root'}@${h.address}:${h.port}]`
    )
  ]
}

function runLine(run: (typeof runs.items)[number]): string {
  const failed = (run.hosts ?? []).filter((h) => h.failed || h.unreachable)
  const problem = failed
    .map((h) => `${h.host}${h.problem ? `: ${h.problem.message}` : ''}`)
    .join('; ')
  return `run ${run.id} "${run.label ?? run.playbook}" ${run.status}${run.checkMode ? ' (check mode)' : ''}, target ${run.limit || 'semua'}${problem ? `, gagal di ${problem}` : ''}`
}

const STORE_DETAILS: Partial<Record<PageId, () => string[]>> = {
  dashboard: () => [
    ...serverLines(),
    'Run terakhir:',
    ...runs.items.slice(0, 5).map((r) => `- ${runLine(r)}`)
  ],
  inventory: () => [
    ...serverLines(),
    `Group: ${inventory.groups.map((g) => g.name).join(', ') || 'belum ada'}`
  ],
  monitoring: () => serverLines(),
  clone: () => {
    const lines: string[] = []
    const host = (id: string): string => inventory.hosts.find((h) => h.id === id)?.name ?? '-'
    lines.push(`Server lama: ${host(clone.sourceId)}, server baru: ${host(clone.targetId)}`)
    lines.push(`Dikerjakan oleh: ${clone.agentLabel}`)
    const plan = clone.plan
    if (plan) {
      lines.push(`Rencana AI: ${plan.summary}`)
      for (const c of plan.conflicts)
        lines.push(`Bentrokan (${c.severity}): ${c.title} — ${c.detail} Solusi: ${c.resolution}`)
      if (clone.excludes.length) lines.push(`Tidak ikut disalin: ${clone.excludes.join(', ')}`)
      for (const c of [...plan.before, ...plan.after])
        lines.push(
          `Perintah AI ${clone.commandIds.includes(c.id) ? '[x]' : '[ ]'} ${c.title}: ${c.command}`
        )
    }
    for (const d of clone.dbChoices)
      lines.push(
        `Database container ${d.container}: ${d.mode === 'native' ? 'dipilih pindah ke database server (bawaan) server baru' : 'tetap di Docker (default, mengikuti server lama)'}. ${d.note}${d.advice ? ` Saran AI: ${d.advice.mode === 'native' ? 'pakai database server' : 'tetap di Docker'} — ${d.advice.reason}` : ''}`
      )
    if (clone.planError) lines.push(`Rencana AI gagal: ${clone.planError}`)
    if (clone.scan)
      lines.push(
        `Hasil pindai ${clone.scan.host} (${clone.scan.os.pretty}): ${clone.scan.items.map((i) => `${clone.selected.includes(i.id) ? '[x]' : '[ ]'} ${i.label}: ${i.detail}`).join('; ')}`
      )
    if (clone.target)
      lines.push(
        `Server baru: ${clone.target.os.pretty}, ruang kosong ${clone.target.freeKb} KB, data yang sudah ada: ${clone.target.existingData.join(', ') || 'tidak ada'}`
      )
    for (const c of clone.checks) lines.push(`Peringatan: ${c.text}`)
    if (clone.scanError) lines.push(`Gagal memindai: ${clone.scanError}`)
    const job = clone.job
    if (job) {
      lines.push(`Clone ${job.source} -> ${job.target}: ${job.status}`)
      for (const s of job.steps)
        lines.push(
          `- ${s.label}: ${s.status}${s.detail ? ` (${s.detail})` : ''}${s.ai ? ` [AI: ${s.ai}]` : ''}${s.status === 'failed' || s.status === 'warning' ? `\n  log: ${(s.log ?? '').slice(-600)}` : ''}`
        )
    }
    return lines
  },
  database: () => {
    const host = database.host
    if (!host) return ['Belum ada data database yang dibaca.']
    const state = database.state
    const lines = [
      `Server terpilih: ${host.host}${host.reachable ? '' : ` (tidak terjangkau: ${host.error ?? ''})`}, engine ${database.engine}`
    ]
    if (database.instances.length > 1)
      lines.push(
        `Instance ${database.engine}: ${database.instances.map((i) => (i.state.container ? `container ${i.label} (${i.state.container.image})` : 'terpasang di server')).join(', ')}`
      )
    if (state?.container)
      lines.push(
        `Instance terpilih berjalan di container Docker ${state.container.name} (${state.container.image}); operasi halaman ini memakai docker exec.`
      )
    if (state) {
      if (!state.installed)
        lines.push(`${database.engine} belum terpasang di server ini, juga tidak ada di container.`)
      else {
        lines.push(
          `User: ${state.users.map((u) => u.name + (u.host ? `@${u.host}` : '')).join(', ') || 'tidak ada'}`,
          `Database: ${state.databases.map((d) => d.name).join(', ') || 'tidak ada'}`
        )
        if (state.connection) lines.push(`Koneksi: ${JSON.stringify(state.connection)}`)
        if (state.error) lines.push(`Error: ${state.error}`)
      }
    }
    if (database.error) lines.push(`Pesan error halaman: ${database.error}`)
    return lines
  },
  cloudflare: () => {
    const status = cloudflare.status
    if (!status?.connected) return ['Belum terhubung ke akun Cloudflare.']
    const lines = [
      `Akun: ${status.account?.name ?? '-'}`,
      `Tab: ${cloudflare.tab === 'domains' ? 'Domain & DNS' : 'Tunnel'}`,
      `Domain: ${cloudflare.zones.map((z) => `${z.name} (${z.status})`).join(', ') || 'belum ada'}`,
      `Tunnel: ${cloudflare.tunnels.map((t) => `${t.name} (${t.status})`).join(', ') || 'belum ada'}`
    ]
    const blocked = cloudflare.insight?.hidden.filter((h) => h.state === 'no-access') ?? []
    if (blocked.length)
      lines.push(
        `Peringatan: DNS memakai ${blocked.length} tunnel yang tidak bisa dibaca token (${cloudflare.insight?.accountAccess ? 'izin Cloudflare Tunnel belum ada' : 'Account Resources token belum mencakup akun'}). Domain: ${blocked
          .flatMap((h) => h.hostnames)
          .slice(0, 12)
          .join(', ')}`
      )
    if (cloudflare.tab === 'domains' && cloudflare.selectedZone) {
      const records = cloudflare.records
      lines.push(
        `Domain terpilih: ${cloudflare.selectedZone.name}, ${records.length} record DNS`,
        ...records
          .slice(0, 25)
          .map((r) => `- ${r.type} ${r.name} -> ${r.content}${r.proxied ? ' (proxy)' : ''}`),
        cloudflare.settings?.ssl ? `Mode SSL: ${cloudflare.settings.ssl}` : ''
      )
      return lines.filter(Boolean)
    }
    if (cloudflare.selected) {
      lines.push(
        `Tunnel terpilih: ${cloudflare.selected.name} (${cloudflare.selected.status})`,
        `Rute: ${cloudflare.routes.map((r) => `${r.hostname} -> ${r.service}`).join(', ') || 'belum ada'}`
      )
    }
    return lines
  },
  workflow: () => {
    const input = workflows.toInput()
    const flows = describeWorkflow(input).map(
      (flow) =>
        `- ${flow.target === 'all' ? 'semua server' : flow.target || '(server dipilih saat dijalankan)'}: ${flow.steps.map((s) => `${s.label} [${s.recipeId}]`).join(' -> ') || '(belum ada langkah)'}`
    )
    return [
      `Workflow terbuka: "${input.name}"${input.id ? ` (workflow_id ${input.id})` : ' (belum disimpan)'}${workflows.dirty ? ', ada perubahan yang belum disimpan' : ''}`,
      ...(flows.length ? flows : ['- (belum ada langkah)'])
    ]
  },
  provisioning: () => {
    const picked = Object.entries(provisioning.selected).map(
      ([id, options]) => `- ${id} ${JSON.stringify(options)}`
    )
    return [
      `Target: ${provisioning.limit || '(belum dipilih)'}${provisioning.checkMode ? ', check mode' : ''}`,
      picked.length ? 'Paket yang dicentang:' : 'Belum ada paket yang dicentang.',
      ...picked
    ]
  },
  commands: () => {
    const last = commands.history[0]
    return [
      `Perintah di kotak: ${commands.draft.command || '(kosong)'}`,
      `Target: ${commands.draft.limit || '(belum dipilih)'}${commands.draft.become ? ', sebagai root' : ''}`,
      last ? `Perintah terakhir: ${runLine(last)}` : ''
    ]
  },
  terminal: () => {
    const tab = terminals.active
    if (!tab) return ['Belum ada sesi terminal yang terbuka.']
    const buffer = tab.term.buffer.active
    const end = buffer.baseY + buffer.cursorY + 1
    const screen: string[] = []
    for (let y = Math.max(0, end - TERMINAL_LINES); y < end; y++) {
      screen.push(buffer.getLine(y)?.translateToString(true) ?? '')
    }
    return [
      `Sesi terminal aktif: ${tab.session.hostName} (${tab.session.target})${tab.closed ? ', sudah tertutup' : ''}`,
      `Sesi lain: ${
        terminals.tabs
          .filter((t) => t !== tab)
          .map((t) => t.session.hostName)
          .join(', ') || 'tidak ada'
      }`,
      `Tunnel port: ${terminals.tunnels.map((t) => `${hostName(t.hostId)}:${t.remotePort} -> ${t.url}`).join(', ') || 'tidak ada'}`,
      'Baris terakhir di layar terminal:',
      '```',
      screen.join('\n').trimEnd(),
      '```'
    ]
  },
  runs: () => {
    const run = runs.selected
    return run
      ? [`Run terpilih: ${runLine(run)}`]
      : ['Run terakhir:', ...runs.items.slice(0, 5).map((r) => `- ${runLine(r)}`)]
  },
  settings: () => {
    const s = settings.current
    if (!s) return []
    return [
      `Executor: ${s.executor}${s.executor === 'ssh' ? ` (control node ${s.ssh.username}@${s.ssh.host}:${s.ssh.port})` : ''}`,
      `Provider AI: ${s.ai.provider}`
    ]
  }
}

/** Potong teks panjang supaya konteks tidak membengkak. */
export function clip(text: string, max = MAX_FILE): string {
  return text.length > max ? `${text.slice(0, max)}\n...(dipotong, baca lengkap dengan tool)` : text
}
