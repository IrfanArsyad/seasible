import type { AlertSettings, Host, HostMetrics, ServerAlert } from '@shared/types'

/** Token "@" untuk nama host, sama dengan aturan mention di chat. */
function mention(name: string): string {
  return /^[\w-]+(?:\.[\w-]+)*$/.test(name) ? `@${name}` : `@[${name}]`
}

const percent = (used: number, total: number): number =>
  total > 0 ? Math.round((used / total) * 100) : 0

/**
 * Masalah yang perlu diberitahukan dari satu hasil monitoring. Fungsi murni supaya mudah diuji:
 * kunci yang sama di pengecekan berikutnya berarti masalahnya masih yang sama (tidak diulang).
 */
export function evaluateHost(
  host: Pick<Host, 'id' | 'name'>,
  metrics: HostMetrics,
  config: AlertSettings,
  at = new Date().toISOString()
): ServerAlert[] {
  const at_ = mention(host.name)
  const base = { hostId: host.id, host: host.name, at }
  if (metrics.status !== 'online') {
    // Masalah login atau key tidak muncul sebagai notifikasi: itu urusan setelan, bukan server down.
    if (metrics.issue && metrics.issue !== 'network') return []
    return [
      {
        ...base,
        key: `${host.id}:offline`,
        kind: 'offline',
        title: `${host.name} tidak bisa dihubungi`,
        detail: metrics.error ?? 'Koneksi SSH gagal.',
        prompt: `Server ${at_} tidak bisa dihubungi dari aplikasi (${metrics.error ?? 'koneksi SSH gagal'}). Diagnosa penyebabnya dari sisi jaringan dan SSH, lalu sarankan langkah pemulihan.`
      }
    ]
  }

  const alerts: ServerAlert[] = []
  for (const disk of metrics.disks ?? []) {
    const used = percent(disk.usedKb, disk.totalKb)
    if (used < config.diskPercent) continue
    alerts.push({
      ...base,
      key: `${host.id}:disk:${disk.mount}`,
      kind: 'disk',
      title: `Disk ${disk.mount} di ${host.name} ${used}% terpakai`,
      detail: `Sisa ${Math.round((disk.totalKb - disk.usedKb) / 1024 / 1024)} GB dari ${Math.round(disk.totalKb / 1024 / 1024)} GB.`,
      prompt: `Disk ${disk.mount} di server ${at_} sudah ${used}% terpakai. Cari apa yang paling memakan ruang (folder terbesar, log, journal, cache paket, image/volume Docker), lalu tawarkan pembersihan yang aman. Jangan hapus apa pun sebelum saya setujui.`
    })
  }

  const mem = metrics.memory
  if (mem && mem.totalKb > 0) {
    const used = percent(mem.totalKb - mem.availableKb, mem.totalKb)
    if (used >= config.memoryPercent) {
      alerts.push({
        ...base,
        key: `${host.id}:memory`,
        kind: 'memory',
        title: `RAM ${host.name} ${used}% terpakai`,
        detail: `Tersisa ${Math.round(mem.availableKb / 1024)} MB.`,
        prompt: `RAM server ${at_} sudah ${used}% terpakai. Cari proses yang paling banyak memakai memori, cek apakah ada kebocoran atau OOM di log, lalu sarankan perbaikannya.`
      })
    }
  }

  for (const service of metrics.failedServices ?? []) {
    alerts.push({
      ...base,
      key: `${host.id}:service:${service}`,
      kind: 'service',
      title: `Service ${service} gagal di ${host.name}`,
      detail: 'systemd melaporkan service ini dalam keadaan failed.',
      prompt: `Service ${service} di server ${at_} dalam keadaan failed. Baca status dan log-nya (systemctl status, journalctl), temukan penyebabnya, lalu tawarkan perbaikan.`
    })
  }
  return alerts
}
