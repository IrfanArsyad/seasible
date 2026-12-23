import { tk } from '@shared/i18n'
import type { ServiceDiagnosis, ServiceFixStep } from '@shared/types'
import { t } from '../app/locale'

/**
 * Diagnosa service systemd yang gagal: skrip pengumpul (hanya membaca) dan pembaca hasilnya.
 * Pola yang dikenali diberi penjelasan dan, bila aman, perbaikan satu klik.
 */

/** Service bawaan Ubuntu/Debian yang gagalnya tidak memengaruhi aplikasi. */
const HARMLESS: Record<string, string> = {
  'motd-news.service': tk(
    'Service ini mengambil berita Ubuntu untuk pesan saat login SSH. Biasanya gagal karena server tidak bisa menghubungi motd.ubuntu.com (DNS atau internet keluar diblokir) atau layanan beritanya sedang error. Aplikasi Anda tidak terpengaruh sama sekali.'
  ),
  'apt-daily.service': tk(
    'Service ini mengunduh daftar update paket secara otomatis. Biasanya gagal karena mirror atau internet sedang bermasalah, lalu dicoba lagi sendiri pada jadwal berikutnya.'
  ),
  'apt-daily-upgrade.service': tk(
    'Service ini memasang update keamanan otomatis. Biasanya gagal karena ada proses apt lain yang sedang berjalan, lalu dicoba lagi sendiri pada jadwal berikutnya.'
  ),
  'fwupd-refresh.service': tk(
    'Service ini mengecek update firmware. Di VPS tidak ada firmware yang bisa di-update, jadi aman diabaikan.'
  ),
  'esm-cache.service': tk(
    'Service ini menyimpan cache info Ubuntu Pro (ESM). Gagal tidak memengaruhi server.'
  ),
  'ua-timer.service': tk('Service ini mengecek status Ubuntu Pro. Gagal tidak memengaruhi server.'),
  'ubuntu-advantage.service': tk(
    'Service ini mengecek status Ubuntu Pro. Gagal tidak memengaruhi server.'
  ),
  'systemd-networkd-wait-online.service': tk(
    'Service ini menunggu semua kartu jaringan online saat boot. Gagal bila ada interface yang memang tidak dipakai; koneksi server tetap normal.'
  ),
  'man-db.service': tk(
    'Service ini memperbarui indeks halaman manual (man). Tidak penting untuk server.'
  ),
  'e2scrub_reap.service': tk('Service ini membersihkan snapshot pemeriksaan disk. Tidak penting.'),
  'dpkg-db-backup.service': tk('Service ini mencadangkan database paket harian. Tidak penting.'),
  'plymouth-quit-wait.service': tk(
    'Service ini mengatur layar boot grafis. Tidak dipakai di server.'
  )
}

/** Timer yang memicu service tidak penting; dimatikan supaya status gagal tidak muncul lagi. */
const HARMLESS_TIMER: Record<string, string> = { 'motd-news.service': 'motd-news.timer' }

/** Service web/proxy yang boleh dimatikan untuk membebaskan port, bila memang bentrok. */
const PORT_HOLDERS = /^(apache2|httpd|lighttpd|caddy|nginx|haproxy|traefik)\.service$/

/** Service yang tidak boleh dimatikan otomatis (koneksi ke server bisa hilang). */
export const PROTECTED_UNITS =
  /^(ssh|sshd|networking|systemd-networkd|systemd-resolved|NetworkManager|dbus|systemd-logind)\.(service|socket)$/

const label = (unit: string): string => unit.replace(/\.service$/, '')

/** Skrip pengumpul data diagnosa. `root` mendefinisikan fungsi `run` (lihat `serviceScript`). */
export function diagnoseScript(unit: string, root: string): string {
  const u = `'${unit}'`
  return [
    root,
    'if run true >/dev/null 2>&1; then R=run; else R=; fi',
    'echo "@@show"',
    `systemctl show ${u} -p ActiveState -p SubState -p Result -p ExecMainStatus -p NRestarts -p LoadState --no-pager 2>&1`,
    'echo "@@journal"',
    `$R journalctl -u ${u} -n 60 --no-pager -o cat 2>&1 | tail -n 60`,
    'echo "@@configtest"',
    `case ${u} in`,
    '  nginx*) $R nginx -t 2>&1 | tail -n 20 ;;',
    '  apache2*) $R apache2ctl configtest 2>&1 | tail -n 20 ;;',
    '  httpd*) $R httpd -t 2>&1 | tail -n 20 ;;',
    '  caddy*) $R caddy validate --config /etc/caddy/Caddyfile 2>&1 | tail -n 20 ;;',
    '  ssh*) $R sshd -t 2>&1 | tail -n 20 ;;',
    '  haproxy*) $R haproxy -c -f /etc/haproxy/haproxy.cfg 2>&1 | tail -n 20 ;;',
    'esac',
    'echo "@@listen"',
    '$R ss -ltnpH 2>/dev/null',
    'echo "@@units"',
    "for p in $($R ss -ltnpH 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do",
    '  echo "$p $(ps -o unit= -p "$p" 2>/dev/null)"',
    'done',
    'echo "@@end"'
  ].join('\n')
}

interface Sections {
  show: Record<string, string>
  journal: string[]
  configtest: string[]
  listen: string[]
  units: Map<string, string>
}

function sections(output: string): Sections {
  const parts: Record<string, string[]> = {}
  let current = ''
  for (const line of output.split(/\r?\n/)) {
    const marker = /^@@(show|journal|configtest|listen|units|end)$/.exec(line)
    if (marker) {
      current = marker[1]
      parts[current] = []
    } else if (current) parts[current].push(line)
  }
  const lines = (key: string): string[] => (parts[key] ?? []).filter((l) => l.trim())
  const show: Record<string, string> = {}
  for (const line of lines('show')) {
    const eq = line.indexOf('=')
    if (eq > 0) show[line.slice(0, eq)] = line.slice(eq + 1)
  }
  const units = new Map<string, string>()
  for (const line of lines('units')) {
    const [pid, unit] = line.trim().split(/\s+/)
    if (pid && unit) units.set(pid, unit)
  }
  return {
    show,
    journal: lines('journal'),
    configtest: lines('configtest'),
    listen: lines('listen'),
    units
  }
}

const ERROR_LINE =
  /error|fail|fatal|emerg|denied|cannot|can't|unable|invalid|not found|no such|refused|abort/i

/** Baris log terakhir yang paling mungkin menjelaskan error. */
function errorLines(journal: string[], max = 4): string[] {
  const relevant = journal.filter(
    (l) => ERROR_LINE.test(l) && !/^(Started|Starting|Stopped|Stopping) /.test(l)
  )
  const picked = (relevant.length ? relevant : journal).slice(-max)
  return [...new Set(picked)].map((l) => (l.length > 300 ? `${l.slice(0, 300)}…` : l))
}

/** Port yang gagal di-bind menurut log, misalnya `bind() to 0.0.0.0:80 failed (98: ...)`. */
function conflictPorts(journal: string[]): number[] {
  const ports = new Set<number>()
  for (const line of journal) {
    if (!/address already in use|98:|EADDRINUSE|could not bind/i.test(line)) continue
    for (const match of line.matchAll(/(?:[\d.]+|\[[0-9a-f:]*\]|\*|):(\d{1,5})\b/gi)) {
      const port = Number(match[1])
      if (port > 0 && port <= 65535) ports.add(port)
    }
    const word = /port (\d{1,5})/i.exec(line)
    if (word) ports.add(Number(word[1]))
  }
  return [...ports]
}

interface PortOwner {
  process: string
  pid: string
  unit?: string
}

function portOwner(s: Sections, port: number): PortOwner | null {
  const line = s.listen.find((l) => new RegExp(`:${port}\\s`).test(l))
  if (!line) return null
  const match = /users:\(\("([^"]+)",pid=(\d+)/.exec(line)
  if (!match) return { process: t('proses lain'), pid: '' }
  return { process: match[1], pid: match[2], unit: s.units.get(match[2]) }
}

const retry = (unit: string): ServiceFixStep[] => [
  { unit, action: 'reset' },
  { unit, action: 'start' }
]

/** Baca hasil `diagnoseScript` menjadi penyebab, bukti, dan perbaikan. */
export function parseDiagnosis(unit: string, output: string): ServiceDiagnosis {
  const s = sections(output)
  const name = label(unit)
  const result = s.show.Result ?? ''
  const exitCode = s.show.ExecMainStatus

  if (s.show.ActiveState === 'active') {
    return {
      unit,
      active: true,
      cause: t(
        '{name} sekarang sudah berjalan normal. Status gagal berasal dari percobaan sebelumnya.',
        { name }
      ),
      evidence: [],
      fix: {
        label: t('Hapus status gagal'),
        description: t('Hanya membersihkan catatan gagal lama.'),
        steps: [{ unit, action: 'reset' }]
      }
    }
  }

  const harmless = HARMLESS[unit]
  if (harmless) {
    const timer = HARMLESS_TIMER[unit]
    return {
      unit,
      harmless: true,
      cause: t(harmless),
      evidence: errorLines(s.journal, 3),
      fix: timer
        ? {
            label: t('Matikan & abaikan'),
            description: t('Matikan {timer} supaya tidak gagal lagi, lalu hapus status gagalnya.', {
              timer
            }),
            steps: [
              { unit: timer, action: 'disable' },
              { unit, action: 'reset' }
            ]
          }
        : {
            label: t('Abaikan'),
            description: t(
              'Hapus status gagalnya. Service ini akan dicoba lagi sendiri sesuai jadwal.'
            ),
            steps: [{ unit, action: 'reset' }]
          }
    }
  }

  // IPv6 dimatikan di kernel, tetapi konfigurasi masih mendengarkan [::]:port.
  const ipv6 = [...s.journal, ...s.configtest].filter((l) =>
    /\(97: Address family not supported|address family not supported/i.test(l)
  )
  if (ipv6.length) {
    const listen = /\[::\]:(\d+)/.exec(ipv6.join('\n'))?.[1]
    return {
      unit,
      cause: t(
        'IPv6 dimatikan di server ini, tetapi konfigurasi {name} masih mendengarkan alamat IPv6{listen}. Jadikan baris "listen [::]:..." sebagai komentar (atau aktifkan lagi IPv6), lalu jalankan {name} lagi. Minta Asisten AI bila ingin dikerjakan otomatis.',
        { name, listen: listen ? ` [::]:${listen}` : '' }
      ),
      evidence: [...new Set(ipv6)].slice(-3)
    }
  }

  const configErrors = s.configtest.filter((l) =>
    /\[emerg\]|test failed|syntax error|error|invalid|AH\d+:/i.test(l)
  )
  if (
    configErrors.length &&
    !s.configtest.some((l) => /syntax is ok|test is successful/i.test(l))
  ) {
    return {
      unit,
      cause: t(
        'Konfigurasi {name} salah, jadi {name} menolak menyala. Perbaiki baris yang disebut di bawah (file dan nomor barisnya tertulis di pesan), lalu jalankan lagi.',
        { name }
      ),
      evidence: configErrors.slice(-4)
    }
  }

  const ports = conflictPorts(s.journal)
  for (const port of ports) {
    const owner = portOwner(s, port)
    if (!owner) {
      return {
        unit,
        cause: t(
          '{name} gagal karena port {port} sedang dipakai saat itu. Sekarang port {port} sudah kosong, jadi {name} bisa dijalankan lagi.',
          { name, port }
        ),
        evidence: errorLines(s.journal, 3),
        fix: {
          label: t('Jalankan {name}', { name }),
          description: t('Port sudah bebas.'),
          steps: retry(unit)
        }
      }
    }
    const holder = owner.unit ?? ''
    const docker = owner.process === 'docker-proxy' || holder === 'docker.service'
    const who = docker
      ? t('container Docker')
      : holder && label(holder) !== owner.process
        ? `${owner.process} (${label(holder)})`
        : owner.process
    const canFree = holder !== unit && PORT_HOLDERS.test(holder)
    return {
      unit,
      cause: `${t('Port {port} sudah dipakai {who}, jadi {name} tidak bisa menyala di port yang sama.', { port, who, name })} ${
        canFree
          ? t(
              'Biasanya {holder} ikut terpasang tanpa sengaja. Matikan {holder} bila memang {name} yang dipakai.',
              { holder: label(holder), name }
            )
          : docker
            ? t('Ubah port container itu (tab Docker), atau ubah port {name}.', { name })
            : t('Ubah port salah satunya, atau hentikan {process} bila tidak dipakai.', {
                process: owner.process
              })
      }`,
      evidence: errorLines(s.journal, 3),
      fix: canFree
        ? {
            label: t('Matikan {holder}, jalankan {name}', { holder: label(holder), name }),
            description: t(
              '{holder} dihentikan dan tidak dinyalakan lagi saat boot, lalu {name} dijalankan.',
              { holder: label(holder), name }
            ),
            steps: [{ unit: holder, action: 'disable' }, ...retry(unit)]
          }
        : undefined
    }
  }

  if (
    result === 'oom-kill' ||
    s.journal.some((l) => /out of memory|oom-kill|killed process/i.test(l))
  ) {
    return {
      unit,
      cause: t(
        '{name} dihentikan kernel karena RAM server habis. Kurangi aplikasi lain, tambah swap, atau upgrade RAM.',
        { name }
      ),
      evidence: errorLines(s.journal, 3),
      fix: {
        label: t('Jalankan lagi {name}', { name }),
        description: t('Menyalakan ulang service.'),
        steps: retry(unit)
      }
    }
  }

  const evidence = errorLines(s.journal)
  const text = evidence.join('\n')
  let cause: string
  if (/permission denied/i.test(text))
    cause = t(
      '{name} tidak punya izin membaca atau menulis file yang dibutuhkan (permission denied). Cek pemilik dan izin file yang disebut di log.',
      { name }
    )
  else if (/no such file|not found/i.test(text))
    cause = t(
      'Ada file atau program yang dibutuhkan {name} tetapi tidak ada. Biasanya paket belum lengkap atau path di konfigurasi salah.',
      { name }
    )
  else if (/certificate|ssl|tls|pem/i.test(text))
    cause = t('{name} gagal membaca sertifikat SSL/TLS. Cek path dan masa berlaku sertifikat.', {
      name
    })
  else if (result === 'timeout')
    cause = t('{name} terlalu lama menyala sehingga dihentikan systemd (timeout).', { name })
  else if (result === 'start-limit-hit')
    cause = t(
      '{name} crash berulang kali sehingga systemd berhenti mencoba. Penyebab aslinya ada di log di bawah.',
      { name }
    )
  else if (s.show.LoadState === 'not-found')
    cause = t('{name} sudah tidak terpasang, tetapi status gagalnya masih tercatat.', { name })
  else
    cause =
      exitCode && exitCode !== '0'
        ? t('{name} berhenti dengan error (kode {code}). Penjelasannya ada di log di bawah.', {
            name,
            code: exitCode
          })
        : t('{name} berhenti dengan error. Penjelasannya ada di log di bawah.', { name })

  return {
    unit,
    cause,
    evidence,
    fix:
      s.show.LoadState === 'not-found'
        ? {
            label: t('Hapus status gagal'),
            description: t('Service sudah tidak ada.'),
            steps: [{ unit, action: 'reset' }]
          }
        : {
            label: t('Coba jalankan lagi'),
            description: t(
              'Menyalakan ulang service. Bila penyebabnya belum diperbaiki, akan gagal lagi.'
            ),
            steps: retry(unit)
          }
  }
}
