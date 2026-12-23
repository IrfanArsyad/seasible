import type { AlertSettings, Host, HostMetrics, ServerAlert } from '@shared/types'
import { t } from '../app/locale'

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
        title: t('{host} tidak bisa dihubungi', { host: host.name }),
        detail: metrics.error ?? t('Koneksi SSH gagal.'),
        prompt: t(
          'Server {host} tidak bisa dihubungi dari aplikasi ({error}). Diagnosa penyebabnya dari sisi jaringan dan SSH, lalu sarankan langkah pemulihan.',
          { host: at_, error: metrics.error ?? t('koneksi SSH gagal') }
        )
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
      title: t('Disk {mount} di {host} {used}% terpakai', {
        mount: disk.mount,
        host: host.name,
        used
      }),
      detail: t('Sisa {free} GB dari {total} GB.', {
        free: Math.round((disk.totalKb - disk.usedKb) / 1024 / 1024),
        total: Math.round(disk.totalKb / 1024 / 1024)
      }),
      prompt: t(
        'Disk {mount} di server {host} sudah {used}% terpakai. Cari apa yang paling memakan ruang (folder terbesar, log, journal, cache paket, image/volume Docker), lalu tawarkan pembersihan yang aman. Jangan hapus apa pun sebelum saya setujui.',
        { mount: disk.mount, host: at_, used }
      )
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
        title: t('RAM {host} {used}% terpakai', { host: host.name, used }),
        detail: t('Tersisa {free} MB.', { free: Math.round(mem.availableKb / 1024) }),
        prompt: t(
          'RAM server {host} sudah {used}% terpakai. Cari proses yang paling banyak memakai memori, cek apakah ada kebocoran atau OOM di log, lalu sarankan perbaikannya.',
          { host: at_, used }
        )
      })
    }
  }

  for (const service of metrics.failedServices ?? []) {
    alerts.push({
      ...base,
      key: `${host.id}:service:${service}`,
      kind: 'service',
      title: t('Service {service} gagal di {host}', { service, host: host.name }),
      detail: t('systemd melaporkan service ini dalam keadaan failed.'),
      prompt: t(
        'Service {service} di server {host} dalam keadaan failed. Baca status dan log-nya (systemctl status, journalctl), temukan penyebabnya, lalu tawarkan perbaikan.',
        { service, host: at_ }
      )
    })
  }
  return alerts
}
