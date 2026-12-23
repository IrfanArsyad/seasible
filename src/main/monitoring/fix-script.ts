import type { HostFixStep, SecurityFixId } from '@shared/types'
import { FIX_RUNNING, FIX_WORK_DIR, OTHER_FIREWALL, quote, rootPrelude } from './inspect'
import { t } from '../app/locale'

/**
 * Skrip perbaikan keamanan. Pekerjaannya dilepas di server (setsid, log ke file) lalu hanya
 * diikuti lewat SSH: update paket yang terputus di tengah jalan bisa merusak paket, jadi koneksi
 * yang mati atau aplikasi yang ditutup tidak boleh ikut menghentikannya.
 */

/** Salinan hasil sebelum restart; isi /run hilang saat server menyala lagi. */
const KEPT_DIR = '/var/lib/seasible-fix'

const HELPERS = String.raw`
LC_ALL=C; export LC_ALL
DEBIAN_FRONTEND=noninteractive; export DEBIAN_FRONTEND
UCF_FORCE_CONFFOLD=1; export UCF_FORCE_CONFFOLD
PATH="$PATH:/usr/local/sbin:/usr/sbin:/sbin"; export PATH
cd /
# File konfigurasi yang pernah diubah di server dipertahankan, dan apt tidak pernah bertanya.
APT="apt-get -q -y -o Dpkg::Use-Pty=0 -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold -o APT::Get::Upgrade-Allow-New=true"
has() { command -v "$1" >/dev/null 2>&1; }

# Jalankan perintah paket. Output perintah terakhir ada di $D/last. Bila apt/dpkg sedang dipakai
# proses lain (biasanya update otomatis), tunggu sampai 10 menit.
pkg() {
  local try=0 from rc
  while :; do
    from=$(wc -c <"$D/log")
    "$@" 2>&1; rc=$?
    tail -c +$((from + 1)) "$D/log" >"$D/last"
    [ "$rc" = 0 ] && return 0
    grep -qiE 'could not get lock|unable to acquire the dpkg|unable to lock|locked by another process' "$D/last" || return "$rc"
    try=$((try + 1))
    [ "$try" -gt 40 ] && { printf '\n@@locked\n'; return "$rc"; }
    [ "$try" = 1 ] && printf '\n@@waiting\n'
    sleep 15
  done
}
apt_install() {
  pkg $APT update
  pkg $APT install "$@"
}
sshd_config() { sshd -T 2>/dev/null | awk -v key="$1" '$1 == key { print $2 }'; }
# Port SSH menurut sshd dan menurut Seasible, yang bisa berbeda di balik NAT.
ssh_ports() { { sshd_config port; echo "$SSH_PORT"; } | sort -un; }
reload_sshd() { systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null || service ssh reload 2>/dev/null || service sshd reload; }
# Lalu lintas tanpa port (VRRP, IPsec, GRE, dan sejenisnya), yang tidak terlihat sebagai port terbuka.
raw_protocols() {
  local k
  [ -n "$(ip xfrm state 2>/dev/null)" ] && return 0
  for k in gre gretap ip6gre ipip sit; do
    [ -n "$(ip -o link show up type "$k" 2>/dev/null)" ] && return 0
  done
  ss -wlnH 2>/dev/null | awk '{
    for (i = 1; i <= NF; i++) if ($i ~ /:[^:]+$/) { p = $i; sub(/.*:/, "", p); if (p ~ /^(47|50|51|89|103|112|gre|esp|ah|ospf.*|pim|vrrp)$/) f = 1; break }
  } END { exit !f }'
}
${OTHER_FIREWALL}
`

const FIXES: Record<SecurityFixId, string> = {
  updates: String.raw`
  local rc stale=0 offline=0
  if has apt-get; then
    # Menyelesaikan pemasangan yang pernah terputus; tanpa itu apt menolak bekerja.
    pkg dpkg --configure -a --force-confdef --force-confold
    pkg $APT update || stale=1
    grep -qE '^(Err:|E: |W: Failed to fetch)' "$D/last" && stale=1
    grep -qE '^(Hit|Get):' "$D/last" || offline=1
    pkg $APT upgrade; rc=$?
    if [ "$rc" != 0 ] && grep -qiE 'unmet dependencies|fix-broken' "$D/last"; then
      # --no-remove: lebih baik gagal daripada menghapus paket yang dipakai.
      pkg $APT --no-remove -f install && { pkg $APT upgrade; rc=$?; }
    fi
    [ "$rc" = 0 ] || return "$rc"
    [ "$stale" = 1 ] || return 0
    # Tidak ada satu pun repo yang bisa diambil: "0 upgraded" bukan berarti sudah terbaru.
    [ "$offline" = 1 ] && grep -qE '^0 upgraded, 0 newly installed' "$D/last" && return 90
    printf '\n@@stale\n'
    return 0
  fi
  if has dnf; then pkg dnf -y upgrade --refresh; return $?; fi
  if has yum; then pkg yum -y update; return $?; fi
  return 91`,

  fail2ban: String.raw`
  local try=0 ports backend=
  has fail2ban-client || { has apt-get || return 91; apt_install fail2ban || return $?; }
  systemctl enable fail2ban 2>&1
  systemctl restart fail2ban 2>&1
  ports=$(ssh_ports | paste -sd, -)
  jail_ready() { try=0; while [ "$try" -lt 10 ]; do fail2ban-client status sshd 2>/dev/null && return 0; try=$((try + 1)); sleep 1; done; return 1; }
  # Setelan bawaannya hanya memblokir port 22.
  [ "$ports" = 22 ] && jail_ready && return 0
  # Debian 12 ke atas tidak punya /var/log/auth.log, sehingga fail2ban gagal jalan dengan
  # setelan bawaannya. Log SSH dibaca dari journal.
  if [ ! -f /var/log/auth.log ] && has journalctl; then
    has apt-get && pkg $APT install python3-systemd
    backend='backend = systemd'
  fi
  mkdir -p /etc/fail2ban/jail.d
  printf '[sshd]\nenabled = true\nport = %s\n%s\n' "$ports" "$backend" >/etc/fail2ban/jail.d/seasible-sshd.local || return 1
  systemctl restart fail2ban 2>&1
  jail_ready && return 0
  systemctl status fail2ban --no-pager -l -n 20 2>&1
  return 1`,

  'ssh-root': String.raw`
  local main=/etc/ssh/sshd_config dir=/etc/ssh/sshd_config.d own edited=0
  has sshd || return 91
  mkdir -p /run/sshd 2>/dev/null
  [ -n "$(sshd_config permitrootlogin)" ] || { sshd -t 2>&1; return 1; }
  own=$dir/00-seasible-root.conf
  if [ -d "$dir" ] && grep -qiE '^[[:space:]]*Include[[:space:]].*sshd_config\.d' "$main"; then
    printf 'PermitRootLogin prohibit-password\n' >"$own"
  fi
  if [ "$(sshd_config permitrootlogin)" = yes ]; then
    # Nilai pertama yang dipakai sshd, jadi barisnya ditaruh paling atas.
    rm -f "$own"
    cp -p "$main" "$main.seasible-bak" || return 1
    edited=1
    { echo 'PermitRootLogin prohibit-password'; cat "$main.seasible-bak"; } >"$main"
  fi
  if ! sshd -t 2>&1 || [ "$(sshd_config permitrootlogin)" = yes ]; then
    rm -f "$own"
    [ "$edited" = 1 ] && cat "$main.seasible-bak" >"$main"
    return 1
  fi
  reload_sshd 2>&1 || return 1
  echo "PermitRootLogin $(sshd_config permitrootlogin)"`,

  firewall: String.raw`
  local ports p
  has ufw || has apt-get || return 91
  ufw_active() { ufw status 2>/dev/null | grep -qi '^Status: active'; }
  ufw_active && { ufw status verbose; return 0; }
  other_firewall && return 94
  raw_protocols && return 95
  has ufw || apt_install ufw || return $?
  # Semua port yang sekarang dipakai layanan tetap dibuka, supaya tidak ada yang mendadak mati.
  ports=$(ss -tulnH | awk '$1 == "tcp" || $1 == "udp" {
    port = $5; sub(/.*:/, "", port)
    addr = $5; sub(/:[^:]*$/, "", addr)
    if (addr !~ /^(127\.|\[::1\]|\[::ffff:127\.)/ && addr !~ /%lo$/ && port ~ /^[0-9]+$/) print port "/" $1
  }' | sort -u)
  [ -n "$ports" ] || return 92
  # Dengan IPV6=no, UFW memutus semua koneksi IPv6, termasuk SSH.
  if [ -f /etc/default/ufw ] && ! grep -qi '^IPV6=yes' /etc/default/ufw && awk '$4 == "00" { f = 1 } END { exit !f }' /proc/net/if_inet6 2>/dev/null; then
    sed -i '/^IPV6=/d' /etc/default/ufw && echo IPV6=yes >>/etc/default/ufw || return 1
  fi
  for p in $(ssh_ports); do ufw allow "$p/tcp" || return 1; done
  for p in 80/tcp 443/tcp $ports; do ufw allow "$p" || return 1; done
  # Server yang meneruskan trafik (VPN, NAT) tetap meneruskannya.
  if [ "$(cat /proc/sys/net/ipv4/ip_forward 2>/dev/null)" = 1 ] && iptables -S FORWARD 2>/dev/null | grep -q '^-P FORWARD ACCEPT'; then
    ufw default allow routed
  fi
  # Kernel yang tidak lengkap (sebagian VPS) bisa memuat aturannya separuh: semua tertutup tanpa
  # izin SSH. Karena itu dipastikan dulu, dan dimatikan lagi bila tidak beres.
  ufw_ready() {
    ufw_active || return 1
    for p in $(ssh_ports); do
      iptables -S ufw-user-input 2>/dev/null | grep -qE -- "--dport $p .*ACCEPT" || return 1
    done
  }
  if ! ufw --force enable || ! ufw_ready; then
    ufw --force disable
    return 96
  fi
  ufw status verbose`,

  reboot: String.raw`
  [ "$bad" = 0 ] || return 93`
}

/** Isi pekerjaan yang dilepas di server. */
export function fixJob(ids: SecurityFixId[], sshPort: number): string {
  const name = (id: string): string => `fix_${id.replace(/-/g, '_')}`
  return [
    'D=$1',
    `SSH_PORT=${Math.trunc(sshPort)}`,
    HELPERS,
    ...ids.map((id) => `${name(id)}() {${FIXES[id]}\n}`),
    'bad=0',
    `printf '@@plan %s\\n' '${ids.join(' ')}'`,
    ...ids.map(
      (id) =>
        `printf '\\n@@step ${id}\\n'; ${name(id)}; code=$?; [ "$code" = 0 ] || bad=1; printf '\\n@@done ${id} %s\\n' "$code"`
    ),
    'echo "$bad" >"$D/code.new" && mv "$D/code.new" "$D/code"',
    // Jeda supaya hasilnya sempat diambil sebelum koneksi ikut putus.
    ids.includes('reboot')
      ? [
          'if [ "$bad" = 0 ]; then',
          `  [ "$D" = /run/seasible-fix ] && (umask 077; mkdir -p ${KEPT_DIR}) && cp "$D/id" "$D/at" "$D/log" "$D/code" ${KEPT_DIR}/`,
          '  sleep 5; systemctl reboot || shutdown -r now || reboot',
          'fi'
        ].join('\n')
      : '',
    ''
  ].join('\n')
}

/**
 * Lepas pekerjaan di server. Menjawab `@@started`, `@@busy`, atau `@@noroot`. Tanpa `@@exit` di
 * akhir berarti jawabannya terpotong dan pekerjaannya mungkin sudah berjalan.
 */
export function launchScript(
  job: string,
  ids: SecurityFixId[],
  sshPort: number,
  sudoPassword: string | null
): string {
  const launcher = [
    FIX_WORK_DIR,
    `if ${FIX_RUNNING}; then echo @@busy; exit 0; fi`,
    // Hanya root yang boleh masuk; umask-nya tidak ikut terbawa ke pekerjaan yang memasang file.
    `rm -rf "$D" ${KEPT_DIR}; (umask 077; mkdir "$D") || exit 1`,
    'printf "%s" "$1" >"$D/job"; echo "$2" >"$D/id"; date +%s >"$D/at"; : >"$D/log"',
    // HUP diabaikan sebelum fork, jadi sudo yang selesai lebih dulu tidak ikut mematikannya.
    "trap '' HUP",
    'S=; command -v setsid >/dev/null 2>&1 && S=setsid',
    '(exec $S sh "$D/job" "$D") </dev/null >>"$D/log" 2>&1 &',
    'echo $! >"$D/pid"; echo @@started'
  ].join('\n')
  return `${rootPrelude(sudoPassword)}\n[ "$ROOT" = 1 ] || { echo @@noroot; exit 0; }\nrun sh -c ${quote(launcher)} sh ${quote(fixJob(ids, sshPort))} ${quote(job)} 2>&1\necho; echo @@exit\n`
}

/** Kirim log dari awal lalu ikuti sampai selesai: ditutup `@@end 0|1`, `@@gone`, atau `@@none`. */
export function followScript(sudoPassword: string | null): string {
  const follow = [
    FIX_WORK_DIR,
    `[ -f "$D/log" ] || { D=${KEPT_DIR}; [ -f "$D/code" ] && echo @@restarted; }`,
    '[ -f "$D/log" ] || { echo @@none; exit 0; }',
    'echo "@@job $(cat "$D/id" 2>/dev/null)"',
    'echo "@@age $(($(date +%s) - $(cat "$D/at")))"',
    'o=0; end=',
    'while :; do',
    '  if [ -f "$D/code" ]; then end="@@end $(cat "$D/code")"',
    `  elif ! kill -0 "$(cat "$D/pid")" 2>/dev/null && [ ! -f "$D/code" ]; then end=@@gone; fi`,
    '  s=$(wc -c <"$D/log")',
    '  if [ "$s" -gt "$o" ]; then tail -c +$((o + 1)) "$D/log" | head -c $((s - o)); o=$s; fi',
    `  [ -n "$end" ] && { printf '\\n%s\\n' "$end"; exit 0; }`,
    '  sleep 1',
    'done'
  ].join('\n')
  return `${rootPrelude(sudoPassword)}\n[ "$ROOT" = 1 ] || { echo @@noroot; exit 0; }\nrun sh -c ${quote(follow)}\n`
}

/** Output yang disimpan per pekerjaan; bagian awal yang lebih lama dibuang. */
const MAX_OUTPUT = 60_000

/** Baris yang baru muncul setelah apt mendapat kuncinya; pesan "could not get lock" bukan. */
const PROGRESS = /^(Get:|Hit:|Preparing |Unpacking |Setting up |\d+ upgraded)/

export type FixEnd = 'success' | 'failed' | 'gone' | 'none' | 'noroot'

/** Membaca log pekerjaan sedikit demi sedikit: penanda `@@` menjadi langkah, sisanya output. */
export class FixLog {
  steps: HostFixStep[] = []
  output = ''
  waiting = false
  ageSeconds: number | null = null
  /** Pengenal pekerjaan yang log-nya sedang dibaca. */
  job: string | null = null
  /** Server sudah restart sejak pekerjaannya selesai. */
  restarted = false
  end: FixEnd | null = null

  private rest = ''
  private current: HostFixStep | null = null
  private stepOutput = ''
  private flags = new Set<string>()

  feed(chunk: string): void {
    const lines = (this.rest + chunk.replace(/\r/g, '')).split('\n')
    this.rest = lines.pop() ?? ''
    for (const line of lines) this.line(line)
    if (this.output.length > MAX_OUTPUT) {
      const cut = this.output.slice(-MAX_OUTPUT)
      this.output = cut.slice(cut.indexOf('\n') + 1)
    }
  }

  private line(line: string): void {
    const [, key, value = ''] = /^@@([a-z]+)(?: (.*))?$/.exec(line) ?? []
    if (!key) {
      if (this.waiting && PROGRESS.test(line)) this.waiting = false
      this.output += `${line}\n`
      this.stepOutput = (this.stepOutput + `${line}\n`).slice(-MAX_OUTPUT)
      return
    }
    // Baris kosong sebelum penanda hanya memastikan penanda berada di baris sendiri.
    this.output = this.output.replace(/\n\n$/, '\n')
    if (key === 'plan')
      this.steps = value
        .split(' ')
        .map((id) => ({ id: id as SecurityFixId, status: 'waiting', note: '' }))
    else if (key === 'step') {
      this.current = this.steps.find((s) => s.id === value) ?? null
      if (this.current) this.current.status = 'running'
      this.stepOutput = ''
      this.flags.clear()
    } else if (key === 'done') this.finish(Number(value.split(' ')[1]))
    else if (key === 'waiting') this.waiting = true
    else if (key === 'job') this.job = value.trim()
    else if (key === 'restarted') this.restarted = true
    else if (key === 'age') this.ageSeconds = Number(value) || 0
    else if (key === 'end') this.end = value.trim() === '0' ? 'success' : 'failed'
    else if (key === 'gone' || key === 'none' || key === 'noroot') this.end = key
    else this.flags.add(key)
  }

  private finish(code: number): void {
    this.waiting = false
    if (!this.current) return
    this.current.status = code === 0 ? 'success' : 'failed'
    this.current.note =
      code === 0
        ? successNote(this.current.id, this.stepOutput, this.flags)
        : failureNote(code, this.stepOutput, this.flags)
    this.current = null
  }
}

function successNote(id: SecurityFixId, output: string, flags: Set<string>): string {
  if (id !== 'updates') return ''
  const [, upgraded, added] = /^(\d+) upgraded, (\d+) newly installed/m.exec(output) ?? []
  const count = Number(upgraded ?? 0) + Number(added ?? 0)
  const done = upgraded === undefined ? '' : t('{n} paket terpasang.', { n: count })
  const partial = flags.has('stale')
    ? t('Sebagian repo tidak bisa diambil, jadi paket dari sana belum diperbarui.')
    : ''
  return [done, partial].filter(Boolean).join(' ')
}

/** Penyebab gagal dalam kalimat biasa, dari output langkah itu. */
function failureNote(code: number, output: string, flags: Set<string>): string {
  if (code === 91) return t('Belum didukung di sistem server ini.')
  if (code === 92)
    return t('Port yang sedang dipakai tidak bisa dibaca, jadi firewall tidak dinyalakan.')
  if (code === 93) return t('Dilewati karena langkah sebelumnya gagal.')
  if (code === 94)
    return t(
      'Firewall lain sudah aktif di server ini, jadi UFW tidak dinyalakan supaya aturannya tidak bentrok.'
    )
  if (code === 95)
    return t(
      'Server ini memakai VRRP, IPsec, atau tunnel yang bisa terputus oleh UFW, jadi firewall tidak dinyalakan. Atur aturannya sendiri dulu.'
    )
  if (code === 96)
    return t(
      'Firewall tidak bisa menyala dengan benar, jadi dimatikan lagi supaya server tetap bisa diakses.'
    )
  if (flags.has('locked'))
    return t(
      'Proses paket lain (biasanya update otomatis) masih berjalan setelah ditunggu 10 menit. Coba lagi nanti.'
    )
  if (
    /no space left on device|don't have enough free space|needs \S+ (more space )?on the/i.test(
      output
    )
  )
    return t('Disk server penuh. Kosongkan dulu lewat tab Penyimpanan, lalu coba lagi.')
  // Repo lain yang gagal diambil tidak menghentikan update, jadi bukan itu penyebabnya.
  const broken = /^dpkg: error processing (?:package|archive) (\S+)/m.exec(output)?.[1]
  if (broken) return t('Paket {name} gagal dipasang. Lihat output di bawah.', { name: broken })
  if (/unmet dependencies|held broken packages/i.test(output))
    return t('Ada paket yang saling bentrok di server. Lihat output di bawah.')
  if (
    /temporary failure resolving|could not resolve|could not connect to|unable to connect to|network is unreachable|connection timed out|cannot download repomd|failed to download metadata/i.test(
      output
    )
  )
    return t('Server tidak bisa mengunduh paket. Periksa koneksi internet dan DNS di server.')
  if (/NO_PUBKEY|EXPKEYSIG|is not signed/.test(output))
    return t('Kunci salah satu repo paket kedaluwarsa atau belum terpasang. Lihat output di bawah.')
  const last = output
    .split('\n')
    .filter((line) => /^(E:|Error:|ERROR:|sshd:|\/etc\/)/.test(line))
    .pop()
  return last?.trim() ?? t('Gagal (exit code {code}). Lihat output di bawah.', { code })
}
