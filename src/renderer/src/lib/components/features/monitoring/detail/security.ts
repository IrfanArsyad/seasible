import { FIX_ORDER } from '@shared/host-fix'
import { tk } from '@shared/i18n'
import type { Host, HostInspect, SecurityFixId } from '@shared/types'
import { t } from '../../../../i18n/index.svelte'
import type { IconName } from '../../../ui'

/** Pemeriksaan keamanan dasar dan perbaikan yang tersedia untuk masing-masing. */

export type Level = 'ok' | 'warn' | 'danger' | 'unknown'

export interface Check {
  id: string
  icon: IconName
  title: string
  level: Level
  detail: string
  fix?: SecurityFixId
}

interface FixInfo {
  label: string
  description: string
  /** Aman dijalankan kapan saja, jadi langsung tercentang. */
  safe: boolean
  /** Perintah utamanya, untuk dibaca sebelum dijalankan atau disalin ke halaman Perintah. */
  command: (pm: HostInspect['packageManager']) => string
}

/** Label dan keterangan ditampilkan dengan `t()`. */
export const FIXES: Record<SecurityFixId, FixInfo> = {
  updates: {
    label: tk('Perbarui paket'),
    description: tk(
      'Memasang semua pembaruan yang tersedia. File konfigurasi yang pernah Anda ubah tetap dipakai. Layanan yang diperbarui bisa restart sebentar.'
    ),
    safe: true,
    command: (pm) =>
      pm === 'dnf'
        ? 'dnf -y upgrade --refresh'
        : pm === 'yum'
          ? 'yum -y update'
          : 'export DEBIAN_FRONTEND=noninteractive\napt-get update\napt-get -y --with-new-pkgs -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold upgrade'
  },
  fail2ban: {
    label: tk('Pasang fail2ban'),
    description: tk('IP yang berulang kali gagal login SSH diblokir sementara.'),
    safe: true,
    command: () =>
      'export DEBIAN_FRONTEND=noninteractive\napt-get update\napt-get -y install fail2ban\nsystemctl enable --now fail2ban'
  },
  'ssh-root': {
    label: tk('Root hanya dengan key'),
    description: tk(
      'Login SSH sebagai root dengan password dimatikan. Login root dengan key dan login user lain tidak berubah.'
    ),
    safe: false,
    command: () =>
      "printf 'PermitRootLogin prohibit-password\\n' > /etc/ssh/sshd_config.d/00-seasible-root.conf\nsshd -t\nsystemctl reload ssh || systemctl reload sshd"
  },
  firewall: {
    label: tk('Nyalakan firewall (UFW)'),
    description: tk(
      'Port SSH, 80, 443, dan semua port yang sedang dipakai layanan tetap terbuka. Port lain tertutup sampai Anda mengizinkannya.'
    ),
    safe: false,
    command: () =>
      'command -v ufw >/dev/null || { apt-get update; apt-get -y install ufw; }\nfor p in $(sshd -T | awk \'$1=="port"{print $2}\') 80 443; do ufw allow "$p/tcp"; done\nss -tulnH | awk \'$5 !~ /^(127\\.|\\[::1\\])/ { p = $5; sub(/.*:/, "", p); print p "/" $1 }\' | sort -u | xargs -n1 ufw allow\nufw --force enable || { ufw --force disable; exit 1; }'
  },
  reboot: {
    label: tk('Restart server'),
    description: tk(
      'Semua layanan di server berhenti 1-2 menit. Dikerjakan paling akhir, dan hanya bila langkah lain berhasil.'
    ),
    safe: false,
    command: () => 'systemctl reboot'
  }
}

/** Perintah gabungan. `set -e`: berhenti di langkah yang gagal, jadi server tidak ikut di-restart. */
export function fixCommand(ids: SecurityFixId[], pm: HostInspect['packageManager']): string {
  const commands = FIX_ORDER.filter((id) => ids.includes(id)).map((id) => FIXES[id].command(pm))
  return (commands.length > 1 ? ['set -e', ...commands] : commands).join('\n\n')
}

/** Root lewat `su` butuh terminal, jadi perbaikannya dijalankan dari halaman Perintah. */
export const needsManualFix = (host: Host): boolean =>
  host.becomeMethod === 'su' && host.user !== 'root'

function updatesCheck(d: HostInspect): Pick<Check, 'level' | 'detail' | 'fix'> {
  const updates = d.updates?.length ?? 0
  const security = d.securityUpdates ?? 0
  if (updates)
    return {
      level: security ? 'danger' : 'warn',
      detail: security
        ? t('{n} paket bisa diperbarui, {security} di antaranya update keamanan.', {
            n: updates,
            security
          })
        : t('{n} paket bisa diperbarui.', { n: updates }),
      fix: 'updates'
    }
  if (d.updatesStaleDays !== undefined)
    return {
      level: 'warn',
      detail:
        d.updatesStaleDays < 0
          ? t('Daftar paket belum pernah diambil, jadi pembaruannya belum diketahui.')
          : t(
              'Daftar paket terakhir diambil {n} hari lalu, jadi pembaruan terbaru belum diketahui.',
              { n: d.updatesStaleDays }
            ),
      fix: 'updates'
    }
  if (d.updatesUnknown)
    return {
      level: 'unknown',
      detail: d.packageManager
        ? t('Daftar pembaruan tidak bisa dibaca dari {name}.', { name: d.packageManager })
        : t('Hanya bisa dicek di sistem yang memakai apt, dnf, atau yum.')
    }
  return {
    level: 'ok',
    detail: d.heldUpdates
      ? t('Sudah terbaru. {n} paket masih ditahan apt karena dirilis bertahap atau di-hold.', {
          n: d.heldUpdates
        })
      : t('Semua paket sudah terbaru.')
  }
}

function firewallCheck(d: HostInspect): Pick<Check, 'level' | 'detail' | 'fix'> {
  const fw = d.firewall ?? ''
  if (/Status: active/i.test(fw)) return { level: 'ok', detail: t('UFW aktif.') }
  if (d.otherFirewall)
    return { level: 'ok', detail: t('Firewall {name} aktif.', { name: d.otherFirewall }) }
  if (/Status: inactive/i.test(fw))
    return {
      level: 'danger',
      detail: t(
        'UFW terpasang tapi tidak aktif. Semua port yang mendengarkan bisa diakses dari luar.'
      ),
      fix: 'firewall'
    }
  if (!d.root) return { level: 'unknown', detail: t('Tidak bisa dicek tanpa root.') }
  return {
    level: 'warn',
    detail: t('Tidak ditemukan firewall (ufw/nftables).'),
    fix: d.packageManager === 'apt' ? 'firewall' : undefined
  }
}

function fail2banCheck(d: HostInspect): Pick<Check, 'level' | 'detail' | 'fix'> {
  const f2b = d.fail2ban ?? ''
  if (f2b)
    return {
      level: 'ok',
      detail: t('fail2ban aktif: {banned} IP sedang diblokir, {failed} percobaan gagal tercatat.', {
        banned: /Currently banned:\s*(\d+)/.exec(f2b)?.[1] ?? 0,
        failed: /Total failed:\s*(\d+)/.exec(f2b)?.[1] ?? 0
      })
    }
  if (!d.root) return { level: 'unknown', detail: t('Tidak bisa dicek tanpa root.') }
  return {
    level: 'warn',
    detail: t('fail2ban belum terpasang untuk SSH.'),
    fix: d.packageManager === 'apt' ? 'fail2ban' : undefined
  }
}

function sshChecks(host: Host, d: HostInspect): Check[] {
  const sshd = d.sshd ?? {}
  if (!Object.keys(sshd).length)
    return [
      {
        id: 'ssh',
        icon: 'key',
        title: t('Konfigurasi SSH'),
        level: 'unknown',
        detail: t('Tidak bisa dibaca tanpa root.')
      }
    ]
  const rootLogin = sshd.permitrootlogin ?? ''
  const rootOpen = rootLogin === 'yes'
  // Seasible sendiri masuk sebagai root dengan password: mematikannya akan mengunci diri sendiri.
  const lockout = (host.user || 'root') === 'root' && (host.authMethod ?? 'key') !== 'key'
  const password = sshd.passwordauthentication === 'yes'
  return [
    {
      id: 'ssh-root',
      icon: 'user',
      title: t('Login SSH sebagai root'),
      level: rootOpen ? 'warn' : 'ok',
      detail: rootOpen
        ? t('root boleh login dengan password. Sebaiknya hanya dengan key, atau dimatikan.')
        : `PermitRootLogin ${rootLogin || '–'}.`,
      fix: rootOpen && !lockout ? 'ssh-root' : undefined
    },
    {
      id: 'ssh-password',
      icon: 'key',
      title: t('Login SSH dengan password'),
      level: password ? 'warn' : 'ok',
      detail: password
        ? t(
            'Login password masih diizinkan, sasaran utama brute force. Pastikan semua user punya SSH key sebelum mematikannya.'
          )
        : t('Hanya login dengan key.')
    },
    {
      id: 'ssh-port',
      icon: 'plug',
      title: t('Port SSH'),
      level: 'ok',
      detail: t('SSH di port {port}, maks {tries} percobaan per koneksi.', {
        port: sshd.port ?? '22',
        tries: sshd.maxauthtries ?? '?'
      })
    }
  ]
}

export function securityChecks(host: Host, d: HostInspect): Check[] {
  return [
    { id: 'updates', icon: 'package', title: t('Pembaruan paket'), ...updatesCheck(d) },
    {
      id: 'reboot',
      icon: 'power',
      title: t('Restart server'),
      level: d.rebootRequired ? 'warn' : 'ok',
      detail: d.rebootRequired
        ? d.rebootPackages?.length
          ? t('Perlu restart untuk menerapkan update ({packages}).', {
              packages: d.rebootPackages.slice(0, 4).join(', ')
            })
          : t('Perlu restart untuk menerapkan update.')
        : t('Tidak ada update yang menunggu restart.'),
      fix: d.rebootRequired ? 'reboot' : undefined
    },
    { id: 'firewall', icon: 'shield', title: 'Firewall', ...firewallCheck(d) },
    {
      id: 'fail2ban',
      icon: 'lock',
      title: t('Proteksi brute force SSH'),
      ...fail2banCheck(d)
    },
    ...sshChecks(host, d)
  ]
}
