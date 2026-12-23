import type {
  DiskAnalysis,
  DiskBrowse,
  DiskCleanup,
  DiskDeletedFile,
  DiskHog,
  DiskLargeFile
} from '@shared/types'
import { tk } from '@shared/i18n'
import { t } from '../app/locale'
import { quote, rootPrelude, sections } from './inspect'

/**
 * Analisa pemakaian disk lewat SSH. Semua skrip hanya membaca, kecuali `cleanupScript` yang
 * menjalankan pembersihan aman atas permintaan pengguna. Skrip dijalankan sebagai root bila
 * bisa (`run sh -c`), supaya folder milik user lain ikut terhitung.
 */

const TAB = '"$(printf \'\\t\')"'

/** Isi satu folder (subfolder dan file) beserta total folder itu. */
export function browseScript(path: string, sudoPassword: string | null): string {
  const body = [
    'P="$1"',
    `du -xak --max-depth=1 -- "$P" 2>/dev/null | sort -rn | head -n 41 | while IFS=${TAB} read -r s p; do`,
    '  if [ -d "$p" ]; then t=d; else t=f; fi',
    '  printf \'%s\\t%s\\t%s\\n\' "$s" "$t" "$p"',
    'done'
  ].join('\n')
  return `${rootPrelude(sudoPassword)}\necho @@du\nrun sh -c ${quote(body)} sh ${quote(path)}\necho @@end\n`
}

export function parseBrowse(output: string, path: string): DiskBrowse {
  const parts = sections(output)
  let totalKb = 0
  const entries: DiskBrowse['entries'] = []
  for (const line of parts.get('du') ?? []) {
    const [size, kind, ...rest] = line.split('\t')
    const p = rest.join('\t').trim()
    if (!p) continue
    if (p === path) totalKb = num(size)
    else entries.push({ path: p, sizeKb: num(size), kind: kind === 'd' ? 'dir' : 'file' })
  }
  return { path, totalKb, entries, root: (parts.get('root') ?? [])[0]?.trim() === '1' }
}

/** Tempat yang sering memenuhi disk. Diukur hanya bila berada di filesystem yang sama. */
const HOG_DIRS = [
  '/var/log/journal',
  '/var/log',
  '/var/cache/apt',
  '/var/lib/docker',
  '/var/lib/containerd',
  '/var/lib/snapd',
  '/var/crash',
  '/var/lib/systemd/coredump',
  '/tmp',
  '/var/tmp',
  '/var/lib/mysql',
  '/var/lib/postgresql',
  '/var/backups',
  '/root/.cache'
]

export function analyzeScript(mount: string, sudoPassword: string | null): string {
  const sameDev = '[ "$(stat -c %d -- "$d" 2>/dev/null)" = "$DEV" ]'
  const body = [
    'M="$1"',
    'DEV=$(stat -c %d -- "$M")',
    'echo @@df',
    'df -Pk -- "$M" | tail -n 1',
    'echo @@files',
    'find "$M" -xdev -type f -size +20M -printf \'%s\\t%T@\\t%p\\n\' 2>/dev/null | sort -rn | head -n 40',
    'echo @@deleted',
    `find /proc/[0-9]*/fd -maxdepth 1 -lname '*(deleted)' -printf '%p\\t%l\\n' 2>/dev/null | while IFS=${TAB} read -r fd target; do`,
    '  info=$(stat -Lc \'%s %d %i\' -- "$fd" 2>/dev/null) || continue',
    '  set -- $info',
    '  [ "$2" = "$DEV" ] || continue',
    '  [ "$1" -ge 1048576 ] || continue',
    '  pid=${fd#/proc/}; pid=${pid%%/*}',
    '  comm=$(cat /proc/$pid/comm 2>/dev/null)',
    "  unit=$(grep -o '[^/]*\\.service' /proc/$pid/cgroup 2>/dev/null | tail -n 1)",
    '  printf \'%s\\t%s\\t%s\\t%s\\t%s\\t%s\\n\' "$1" "$3" "$pid" "$comm" "$unit" "${target% (deleted)}"',
    'done',
    'echo @@hogs',
    `for d in ${HOG_DIRS.join(' ')}; do`,
    `  [ -e "$d" ] && ${sameDev} || continue`,
    '  printf \'%s\\t%s\\n\' "$(du -xsk -- "$d" 2>/dev/null | cut -f1)" "$d"',
    'done',
    'c=0; for d in /home/*/.cache; do',
    `  [ -d "$d" ] && ${sameDev} && c=$((c + $(du -xsk -- "$d" 2>/dev/null | cut -f1)))`,
    'done; printf \'%s\\t%s\\n\' "$c" /home/.cache',
    't=0; for d in /root/.local/share/Trash /home/*/.local/share/Trash; do',
    `  [ -d "$d" ] && ${sameDev} && t=$((t + $(du -xsk -- "$d" 2>/dev/null | cut -f1)))`,
    'done; printf \'%s\\t%s\\n\' "$t" /trash',
    'for d in /swapfile /swap.img; do',
    `  if [ -f "$d" ] && ${sameDev}; then printf '%s\\t%s\\n' "$(( $(stat -c %s -- "$d") / 1024 ))" "$d"; fi`,
    'done',
    'echo @@reserved',
    'src=$(df -P -- "$M" | awk \'NR==2{print $1}\')',
    'command -v tune2fs >/dev/null 2>&1 && tune2fs -l "$src" 2>/dev/null | awk -F: \'/^Reserved block count/{r=$2} /^Block size/{b=$2} END{if(r!="")print int(r*b/1024)}\'',
    'echo @@kernels',
    'if [ "$M" = / ] || [ "$M" = /boot ]; then ls /boot/vmlinuz-* 2>/dev/null | wc -l; uname -r; fi'
  ].join('\n')
  return `${rootPrelude(sudoPassword)}\nrun sh -c ${quote(body)} sh ${quote(mount)}\necho @@end\n`
}

interface HogInfo {
  id: string
  label: string
  hint: string
  cleanup?: DiskCleanup
}

const HOGS: Record<string, HogInfo> = {
  '/var/log/journal': {
    id: 'journal',
    label: tk('Journal systemd'),
    hint: tk('Log sistem dari journald. Aman dipangkas ke 200 MB; log terbaru tetap ada.'),
    cleanup: 'journal'
  },
  '/var/log': {
    id: 'logs',
    label: tk('Log lain di /var/log'),
    hint: tk(
      'Log aplikasi dan sistem selain journal. Log hasil rotasi lama (.gz, .1) aman dihapus; cek juga file besar di daftar file terbesar.'
    ),
    cleanup: 'rotated-logs'
  },
  '/var/cache/apt': {
    id: 'apt',
    label: tk('Cache paket apt'),
    hint: tk('File .deb yang sudah terpasang. Aman dihapus, akan diunduh lagi bila perlu.'),
    cleanup: 'apt'
  },
  '/var/lib/docker': {
    id: 'docker',
    label: 'Docker',
    hint: tk(
      'Image, container, volume, dan cache build. Image tanpa tag dan cache build aman dibersihkan; container dan volume tidak disentuh.'
    ),
    cleanup: 'docker'
  },
  '/var/lib/containerd': {
    id: 'containerd',
    label: 'containerd',
    hint: tk('Data runtime container (dipakai Docker atau Kubernetes).')
  },
  '/var/lib/snapd': {
    id: 'snap',
    label: 'Snap',
    hint: tk(
      'Snap menyimpan beberapa revisi lama tiap aplikasi. Revisi yang nonaktif aman dihapus.'
    ),
    cleanup: 'snap'
  },
  '/var/crash': {
    id: 'crash',
    label: tk('Laporan crash'),
    hint: tk('Dump aplikasi yang crash. Aman dihapus setelah tidak diperlukan untuk diagnosa.'),
    cleanup: 'crash'
  },
  '/var/lib/systemd/coredump': {
    id: 'coredump',
    label: tk('Core dump systemd'),
    hint: tk('Dump memori proses yang crash. Aman dihapus.'),
    cleanup: 'crash'
  },
  '/tmp': {
    id: 'tmp',
    label: tk('File sementara /tmp'),
    hint: tk('Dibersihkan otomatis saat reboot.')
  },
  '/var/tmp': {
    id: 'vartmp',
    label: tk('File sementara /var/tmp'),
    hint: tk('Tidak hilang saat reboot. Periksa isinya sebelum menghapus.')
  },
  '/var/lib/mysql': {
    id: 'mysql',
    label: tk('Data MySQL/MariaDB'),
    hint: tk('Isi database. Jangan dihapus; cek binlog lama bila sangat besar.')
  },
  '/var/lib/postgresql': {
    id: 'postgresql',
    label: tk('Data PostgreSQL'),
    hint: tk('Isi database. Jangan dihapus; cek WAL atau database yang tidak dipakai.')
  },
  '/var/backups': {
    id: 'backups',
    label: tk('Backup sistem'),
    hint: tk('Cadangan bawaan Debian/Ubuntu, biasanya kecil.')
  },
  '/root/.cache': {
    id: 'rootcache',
    label: tk('Cache user root'),
    hint: tk('Cache pip, npm, dan lainnya.')
  },
  '/home/.cache': {
    id: 'homecache',
    label: tk('Cache user di /home'),
    hint: tk('Jumlah folder ~/.cache semua user (pip, npm, browser, dan lainnya).')
  },
  '/trash': {
    id: 'trash',
    label: tk('Tempat sampah'),
    hint: tk('File yang "dihapus" lewat desktop masih memakan disk sampai sampah dikosongkan.')
  }
}

const SWAP: HogInfo = {
  id: 'swap',
  label: 'Swapfile',
  hint: tk('Ruang swap yang dialokasikan. Normal, bukan sampah.')
}

/** Hanya tampilkan yang cukup berarti. */
const MIN_HOG_KB = 50 * 1024

export function parseAnalysis(output: string, mount: string): DiskAnalysis {
  const parts = sections(output)
  const df = (parts.get('df') ?? [])[0]?.trim().split(/\s+/) ?? []

  const largeFiles: DiskLargeFile[] = (parts.get('files') ?? []).flatMap((line) => {
    const [size, mtime, ...rest] = line.split('\t')
    const path = rest.join('\t').trim()
    if (!path) return []
    const seconds = Number(mtime)
    return [
      {
        path,
        sizeKb: Math.round(num(size) / 1024),
        modified: Number.isFinite(seconds) ? new Date(seconds * 1000).toISOString() : ''
      }
    ]
  })

  // Satu file bisa dibuka beberapa proses: hitung sekali per inode.
  const byInode = new Map<string, DiskDeletedFile>()
  for (const line of parts.get('deleted') ?? []) {
    const [size, inode, pid, comm, unit, ...rest] = line.split('\t')
    const path = rest.join('\t').trim()
    if (!path || byInode.has(inode)) continue
    byInode.set(inode, {
      path,
      sizeKb: Math.round(num(size) / 1024),
      pid: num(pid),
      process: comm?.trim() || '?',
      ...(unit?.trim() ? { unit: unit.trim() } : {})
    })
  }
  const deleted = [...byInode.values()].sort((a, b) => b.sizeKb - a.sizeKb)

  const sizes = new Map<string, number>()
  for (const line of parts.get('hogs') ?? []) {
    const [size, path] = line.split('\t')
    if (path) sizes.set(path.trim(), num(size))
  }
  // /var/log sudah termasuk journal: tampilkan sisanya saja supaya tidak terhitung dua kali.
  if (sizes.has('/var/log') && sizes.has('/var/log/journal')) {
    sizes.set('/var/log', Math.max(0, sizes.get('/var/log')! - sizes.get('/var/log/journal')!))
  }
  const hogs: DiskHog[] = []
  for (const [path, sizeKb] of sizes) {
    const info = path.startsWith('/swap') ? SWAP : HOGS[path]
    if (!info || sizeKb < MIN_HOG_KB) continue
    hogs.push({
      ...info,
      label: t(info.label),
      hint: t(info.hint),
      path: path === '/home/.cache' ? '/home/*/.cache' : path,
      sizeKb
    })
  }
  hogs.sort((a, b) => b.sizeKb - a.sizeKb)

  const reserved = num((parts.get('reserved') ?? [])[0])
  const kernels = parts.get('kernels') ?? []
  return {
    mount,
    device: df[0] ?? '',
    sizeKb: num(df[1]),
    usedKb: num(df[2]),
    root: (parts.get('root') ?? [])[0]?.trim() === '1',
    hogs,
    largeFiles,
    deleted,
    ...(reserved > 0 ? { reservedKb: reserved } : {}),
    ...(kernels.length >= 2
      ? { kernels: { installed: num(kernels[0]), running: kernels[1].trim() } }
      : {})
  }
}

/** Perintah pembersihan. Semuanya hanya menghapus data yang bisa dibuat ulang. */
export const CLEANUPS: Record<DiskCleanup, { label: string; command: string }> = {
  journal: {
    label: tk('Pangkas journal ke 200 MB'),
    command: 'journalctl --vacuum-size=200M'
  },
  'rotated-logs': {
    label: tk('Hapus log hasil rotasi lama'),
    command:
      "find /var/log -xdev -type f \\( -name '*.gz' -o -name '*.[0-9]' -o -name '*.old' \\) -print -delete | wc -l | sed 's/$/ file dihapus/'"
  },
  apt: { label: tk('Kosongkan cache apt'), command: 'apt-get clean && echo selesai' },
  docker: {
    label: tk('Hapus image tanpa tag dan cache build Docker'),
    command: 'docker image prune -f && docker builder prune -f'
  },
  snap: {
    label: tk('Hapus revisi snap yang nonaktif'),
    command:
      'snap list --all | awk \'/disabled/{print $1, $3}\' | while read -r n r; do snap remove "$n" --revision="$r"; done; echo selesai'
  },
  crash: {
    label: tk('Hapus laporan crash dan core dump'),
    command:
      "find /var/crash /var/lib/systemd/coredump -xdev -type f -print -delete 2>/dev/null | wc -l | sed 's/$/ file dihapus/'"
  },
  autoremove: {
    label: tk('Hapus kernel lama dan paket yang tidak dipakai'),
    command: 'DEBIAN_FRONTEND=noninteractive apt-get -y autoremove --purge'
  }
}

export function cleanupScript(
  action: DiskCleanup,
  mount: string,
  sudoPassword: string | null
): string {
  const body = [
    'M="$1"',
    'avail() { df -Pk -- "$M" | awk \'NR==2{print $4}\'; }',
    'before=$(avail)',
    'echo @@out',
    `out=$( { ${CLEANUPS[action].command}; } 2>&1 ); code=$?`,
    'printf \'%s\\n\' "$out" | tail -n 40',
    'echo "@@code $code"',
    'echo "@@freed $(( $(avail) - before ))"'
  ].join('\n')
  return `${rootPrelude(sudoPassword)}\n[ "$ROOT" = 1 ] || { echo "@@noroot"; exit 0; }\nrun sh -c ${quote(body)} sh ${quote(mount)}\n`
}

function num(value: string | undefined): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}
