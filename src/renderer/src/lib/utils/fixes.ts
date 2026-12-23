import type { Host, HostMetrics, RunHostResult, RunProblem, RunSummary } from '@shared/types'
import type { IconName } from '../components/ui'
import { confirmDialog } from '../stores/confirm.svelte'
import { dialogs } from '../stores/dialogs.svelte'
import { monitoring } from '../stores/monitoring.svelte'
import { router } from '../stores/router.svelte'
import { t } from '../i18n/index.svelte'
import { attempt } from './action'

/** Satu tombol perbaikan yang ditampilkan di samping pesan error. */
export interface Fix {
  label: string
  icon: IconName
  run: () => void
  /** Membuka form host. Panel samping harus ditutup dulu supaya form tidak tertutup panel. */
  opensForm?: boolean
}

/**
 * Fingerprint yang berubah dan tersimpan di Seasible boleh dilupakan dari aplikasi.
 * Yang berasal dari ~/.ssh/known_hosts harus dihapus lewat ssh-keygen, sesuai pesannya.
 * Pesan dari main process bisa berbahasa Indonesia atau Inggris, jadi keduanya dicocokkan.
 */
export function canForgetHostKey(metrics: HostMetrics | undefined): boolean {
  return metrics?.issue === 'hostKey' && /berubah|\bchanged\b/i.test(metrics.error ?? '')
}

/** false: pengguna membatalkan. */
export async function forgetHostKey(host: Host): Promise<boolean> {
  const ok = await confirmDialog.ask({
    title: t('Lupakan fingerprint lama?'),
    message: t(
      'Lakukan hanya bila Anda yakin {name} memang diinstal ulang atau host key-nya diganti. Fingerprint baru akan diingat pada koneksi berikutnya.',
      { name: host.name }
    ),
    confirmLabel: t('Lupakan'),
    danger: true
  })
  if (ok) await attempt(() => monitoring.forgetHostKey(host.id), t('Fingerprint lama dilupakan.'))
  return ok
}

/** Langkah perbaikan untuk host yang belum bisa dihubungi, atau null bila tidak ada. */
export function hostFix(host: Host, metrics: HostMetrics | undefined): Fix | null {
  if (host.keyLocked || metrics?.issue === 'passphrase') {
    return {
      label: t('Isi passphrase'),
      icon: 'lock',
      run: () => dialogs.editHost(host, 'passphrase'),
      opensForm: true
    }
  }
  if (!metrics || metrics.status === 'online') return null

  switch (metrics.issue) {
    case 'auth':
      return {
        label:
          host.authMethod === 'password' ? t('Periksa user & password') : t('Periksa user & key'),
        icon: 'pencil',
        run: () => dialogs.editHost(host, host.authMethod === 'password' ? 'password' : undefined),
        opensForm: true
      }
    case 'hostKey':
      return canForgetHostKey(metrics)
        ? { label: t('Lupakan fingerprint'), icon: 'shield', run: () => void forgetHostKey(host) }
        : null
    case 'network':
      return { label: t('Coba lagi'), icon: 'refresh', run: () => monitoring.retry(host.id) }
    default:
      return {
        label: t('Edit host'),
        icon: 'pencil',
        run: () => dialogs.editHost(host),
        opensForm: true
      }
  }
}

/**
 * Host bisa dihubungi, tetapi password untuk menjadi root belum disimpan: sudo yang meminta
 * password, atau "su ke root" yang selalu butuh password root.
 */
export function needsSudoPassword(host: Host, metrics: HostMetrics | undefined): boolean {
  if (metrics?.status !== 'online' || metrics.sudo === 'root' || host.hasSudoPassword) return false
  return host.becomeMethod === 'su' || metrics.sudo === 'password'
}

export function sudoFix(host: Host): Fix {
  return {
    label: t('Atur akses root'),
    icon: 'shield',
    run: () => dialogs.editHost(host, 'sudo'),
    opensForm: true
  }
}

/** Penjelasan singkat untuk setiap jenis kegagalan host pada run. */
/**
 * Penjelasan masalah host pada run. `controlNode` adalah tempat Ansible berjalan saat run itu:
 * `user@host:port` untuk SSH, atau kosong untuk WSL di komputer ini.
 */
export function runProblemHint(
  kind: RunProblem,
  run: Pick<RunSummary, 'executor' | 'controlNode'>
): string {
  const wsl = run.executor === 'wsl'
  if (run.executor === 'direct') {
    switch (kind) {
      case 'unreachable':
        return t(
          'Seasible tidak bisa SSH dari komputer ini ke host ini. Periksa alamat, port SSH, dan firewall host. Monitoring memakai jalur yang sama, jadi statusnya terlihat di Monitoring.'
        )
      case 'hostKey':
        return t(
          'Fingerprint SSH host ini berubah atau belum dipercaya. Buka Monitoring, detail host, lalu "Lupakan fingerprint lama" bila server memang diinstal ulang.'
        )
      case 'auth':
        return t(
          'Host menolak login dari komputer ini. Periksa user SSH, private key, dan passphrase host ini.'
        )
      default:
        break
    }
  }
  const from = wsl ? t('WSL di komputer ini') : `Control node ${run.controlNode ?? ''}`.trim()
  const via = wsl ? 'WSL' : 'control node'
  switch (kind) {
    case 'unreachable':
      return wsl
        ? t('{from} tidak bisa SSH ke host ini. Periksa alamat, port SSH, dan firewall host.', {
            from
          })
        : t(
            '{from} tidak bisa SSH ke host ini. Monitoring terhubung dari komputer ini, sedangkan run dari control node, jadi alamat yang hanya bisa dijangkau dari komputer ini (misalnya IP VPN atau LAN rumah) tidak bisa dipakai saat run.',
            { from }
          )
    case 'hostKey':
      return t(
        '{from} menolak fingerprint SSH host ini (Host key verification failed). Matikan "Host key checking" di Settings, atau SSH sekali dari {via} ke host ini supaya fingerprint-nya tersimpan.',
        { from, via }
      )
    case 'auth':
      return t('Host menolak login dari {via}. Periksa user SSH dan private key host ini.', { via })
    case 'sudo':
      return t(
        'Task butuh akses root, tetapi host ini menolak: sudo meminta password, user tidak punya hak sudo, atau password root salah. Buka Edit host, atur "Cara menjadi root" (sudo atau su ke root), lalu isi passwordnya.'
      )
    case 'python':
      return t(
        'Ansible butuh Python di host target. Pasang python3 di host ini lalu jalankan ulang.'
      )
    case 'failed':
      return t('Task gagal di host ini. Lihat log di bawah untuk detailnya.')
  }
}

/** Tombol perbaikan untuk host yang gagal pada run, bila ada. */
export function runHostFix(result: RunHostResult, hosts: Host[]): Fix | null {
  const host = hosts.find((h) => h.name === result.host)
  if (!host || !result.problem) return null
  if (result.problem.kind === 'sudo') return sudoFix(host)
  if (result.problem.kind === 'hostKey') {
    return {
      label: t('Buka Settings'),
      icon: 'settings',
      run: () => router.go('settings', 'executor')
    }
  }
  if (result.problem.kind === 'auth') {
    return {
      label: t('Edit host'),
      icon: 'pencil',
      run: () => dialogs.editHost(host),
      opensForm: true
    }
  }
  return null
}

/**
 * Langkah perbaikan untuk run yang gagal sebelum Ansible sempat berjalan.
 * Pesannya berasal dari main process Seasible sendiri, jadi pola teksnya stabil (Indonesia atau
 * Inggris, sesuai bahasa antarmuka).
 */
export function runFix(error: string | undefined): Fix | null {
  if (!error) return null
  if (/Inventory, menu Edit host/.test(error)) {
    return { label: t('Buka Inventory'), icon: 'server', run: () => router.go('inventory') }
  }
  if (
    /control node|Settings|ansible-playbook (tidak ditemukan|(was )?not found)|Gagal terhubung|failed to connect|connection failed/i.test(
      error
    )
  ) {
    return {
      label: t('Atur control node'),
      icon: 'settings',
      run: () => router.go('settings', 'executor')
    }
  }
  return null
}
