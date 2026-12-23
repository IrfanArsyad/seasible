import type {
  CloneDbContainer,
  CloneItem,
  CloneNativeDb,
  CloneOs,
  CloneScan,
  CloneTarget
} from '@shared/types'
import { tk } from '@shared/i18n'
import { t } from '../app/locale'

/**
 * Pemindaian server sumber untuk clone. Hanya membaca. Output dibagi per bagian `@@nama`.
 * Semua perintah berjalan sebagai root (lihat `rootShell`).
 */

/** Folder di /etc yang biasa berisi konfigurasi layanan buatan pengguna. */
export const ETC_DIRS = [
  'nginx',
  'apache2',
  'caddy',
  'haproxy',
  'php',
  'redis',
  'supervisor',
  'mysql',
  'postgresql',
  'mongod.conf',
  'fail2ban',
  'docker',
  'logrotate.d',
  'sysctl.d',
  'security/limits.d',
  'environment',
  'profile.d',
  'default',
  'wireguard',
  'openvpn',
  'netdata',
  'zabbix',
  'grafana',
  'prometheus',
  'node_exporter',
  'pm2',
  'varnish',
  'memcached.conf',
  'rabbitmq',
  'elasticsearch',
  'odoo',
  'gitlab',
  'n8n',
  'stalwart'
]

/**
 * Tidak pernah disalin: identitas mesin, jaringan, disk, akun (dibuat ulang lewat langkah user),
 * dan konfigurasi SSH (supaya akses ke server baru tidak terkunci).
 */
export const ETC_EXCLUDES = [
  'etc/ssh',
  'etc/machine-id',
  'etc/hostname',
  'etc/hosts',
  'etc/fstab',
  'etc/crypttab',
  'etc/mtab',
  'etc/netplan',
  'etc/network',
  'etc/NetworkManager',
  'etc/resolv.conf',
  'etc/systemd/network',
  'etc/systemd/resolved.conf',
  'etc/systemd/system/*.wants/ssh*',
  'etc/systemd/system/sshd.service',
  'etc/cloud',
  'etc/passwd*',
  'etc/shadow*',
  'etc/group*',
  'etc/gshadow*',
  'etc/subuid*',
  'etc/subgid*',
  'etc/default/grub*',
  'etc/apt',
  'etc/sudoers',
  'etc/sudoers.d',
  'etc/ufw'
]

/** Folder aplikasi yang diperiksa ukurannya. Folder lain di / yang tidak standar ikut dicari. */
const APP_DIRS = ['/var/www', '/srv', '/opt', '/usr/local', '/root', '/home']
const STANDARD_ROOT = new Set([
  'bin',
  'boot',
  'dev',
  'etc',
  'home',
  'lib',
  'lib32',
  'lib64',
  'libx32',
  'lost+found',
  'media',
  'mnt',
  'opt',
  'proc',
  'root',
  'run',
  'sbin',
  'snap',
  'srv',
  'sys',
  'tmp',
  'usr',
  'var',
  'swap.img',
  'swapfile'
])

const SYSTEM_UNITS =
  /^(ssh|sshd|systemd-|cloud-|getty|serial-getty|networking|network|snapd|apparmor|ufw|rsyslog|cron|dbus|polkit|unattended|apport|multipathd|open-iscsi|iscsid|lvm2|lxd|e2scrub|fstrim|logrotate|man-db|motd|apt-|dpkg|ua-|ubuntu-advantage|pollinate|secureboot|grub|keyboard-setup|console-setup|setvbuf|finalrd|blk-availability|irqbalance|thermald|rsync|vgauth|open-vm|qemu-guest|hv-|udisks2|ModemManager|wpa_supplicant|NetworkManager|accounts-daemon|plymouth|emergency|rescue|sysstat|chrony|ntp|tuned|vmtoolsd|google-|walinuxagent|amazon-|droplet-|do-agent|hetzner|qemu|kdump|smartd|mdmonitor|atd|nftables|iptables|netfilter|containerd|docker)\b/

export const SCAN_SCRIPT = String.raw`
sec() { echo "@@$1"; }
sec os
. /etc/os-release 2>/dev/null
echo "$ID|$VERSION_ID|$PRETTY_NAME|$(dpkg --print-architecture 2>/dev/null || uname -m)|$(hostname)"
sec timezone
cat /etc/timezone 2>/dev/null || timedatectl show -p Timezone --value 2>/dev/null
sec disk
df -kP / | tail -n 1
sec manual
apt-mark showmanual 2>/dev/null
sec repos
ls -1 /etc/apt/sources.list.d 2>/dev/null; ls -1 /etc/apt/keyrings 2>/dev/null | sed 's/^/key:/'
sec snaps
snap list 2>/dev/null | awk 'NR>1 && $1!~/^(core[0-9]*|snapd|bare|lxd|gtk-common-themes|gnome-.*)$/ {print $1" "$4" "$6}'
sec users
awk -F: '$3>=1000 && $3<60000 {print $1":"$3":"$4":"$6":"$7}' /etc/passwd
sec keys
for h in /root $(awk -F: '$3>=1000 && $3<60000 {print $6}' /etc/passwd); do
  [ -f "$h/.ssh/authorized_keys" ] && echo "$h $(grep -c '^[^#]' "$h/.ssh/authorized_keys" 2>/dev/null)"
done
sec pm2
for h in /root $(awk -F: '$3>=1000 && $3<60000 {print $6}' /etc/passwd); do
  [ -s "$h/.pm2/dump.pm2" ] && echo "$h"
done
sec sizes
for d in ${APP_DIRS.join(' ')}; do [ -d "$d" ] && du -sxk "$d" 2>/dev/null; done
for d in /*; do
  n=$(basename "$d"); [ -d "$d" ] && [ ! -L "$d" ] || continue
  case " ${[...STANDARD_ROOT].join(' ')} " in *" $n "*) continue ;; esac
  mountpoint -q "$d" 2>/dev/null && echo "mount $d"
  du -sxk "$d" 2>/dev/null
done
sec etc
for d in ${ETC_DIRS.join(' ')}; do [ -e "/etc/$d" ] && du -sk "/etc/$d" 2>/dev/null; done
sec conffiles
dpkg-query -W -f='${'$'}{Conffiles}\n' '*' 2>/dev/null | awk 'NF>=2 && $3!="obsolete" && $3!="remove-on-upgrade" {print $2"  "$1}' | md5sum -c 2>/dev/null | sed -n 's/: FAILED$//p'
sec units
find /etc/systemd/system -maxdepth 1 -type f \( -name '*.service' -o -name '*.timer' -o -name '*.socket' -o -name '*.path' \) -printf '%f\n' 2>/dev/null
sec enabled
systemctl list-unit-files --state=enabled --no-legend --no-pager 2>/dev/null | awk '$1 ~ /\.(service|timer|socket)$/ {print $1}'
sec cron
ls -1 /var/spool/cron/crontabs 2>/dev/null
sec letsencrypt
ls -1 /etc/letsencrypt/live 2>/dev/null | grep -v README
sec domains
grep -RhoE '^\s*server_name\s+[^;]+' /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | sed -E 's/^\s*server_name\s+//' | tr ' ' '\n'
grep -RhoiE '^\s*Server(Name|Alias)\s+.+' /etc/apache2/sites-enabled 2>/dev/null | awk '{for(i=2;i<=NF;i++) print $i}'
sec pg
if command -v psql >/dev/null 2>&1 && id postgres >/dev/null 2>&1; then
  PORT=$(pg_lsclusters -h 2>/dev/null | awk '$4=="online"{print $3; exit}')
  # Hanya bila servernya berjalan: klien psql saja (untuk database di Docker) tidak dihitung.
  if L=$(runuser -u postgres -- psql -p "${'$'}{PORT:-5432}" -XAtqc "select datname||'|'||pg_database_size(datname) from pg_database where not datistemplate and datname<>'postgres'" 2>/dev/null); then
    psql -V | awk '{print "version "$3}'
    [ -n "$L" ] && printf '%s\n' "$L" | sed 's/^/db /'
  fi
fi
sec mysql
if command -v mysql >/dev/null 2>&1 && mysql -N -B -e 'select 1' >/dev/null 2>&1; then
  mysql -V | sed 's/^/version /'
  mysql -N -B -e "select s.schema_name, coalesce(sum(t.data_length+t.index_length),0) from information_schema.schemata s left join information_schema.tables t on t.table_schema=s.schema_name where s.schema_name not in ('mysql','information_schema','performance_schema','sys') group by s.schema_name" 2>&1 | sed 's/^/db /'
fi
sec docker
if command -v docker >/dev/null 2>&1; then
  du -sxk /var/lib/docker 2>/dev/null | sed 's/^/total /'
  docker ps -a --format '{{.Names}}|{{.Image}}|{{.State}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.project.working_dir"}}|{{.Label "com.docker.compose.project.config_files"}}' 2>&1 | sed 's/^/ctr /'
  for v in $(docker volume ls -q 2>/dev/null); do
    p=$(docker volume inspect -f '{{.Mountpoint}}' "$v" 2>/dev/null)
    echo "vol $v $(du -sxk "$p" 2>/dev/null | awk '{print $1}')"
  done
  docker ps -a --format '{{.Names}}|{{.Image}}' 2>/dev/null | while IFS='|' read -r n i; do
    case "${'$'}{i##*/}" in
      *exporter*|*admin*|*backup*) ;;
      *postgres*|*postgis*|*timescaledb*|*mysql*|*mariadb*)
        echo "dbc $n|$i|$(docker inspect -f '{{.State.Running}}|{{index .Config.Labels "com.docker.compose.project"}}|{{index .Config.Labels "com.docker.compose.service"}}|{{range $p, $b := .HostConfig.PortBindings}}{{range $b}}{{.HostPort}},{{end}}{{end}}|{{range .Mounts}}{{if eq .Type "volume"}}{{.Name}},{{end}}{{end}}|{{range .Mounts}}{{if eq .Type "bind"}}{{.Source}},{{end}}{{end}}' "$n" 2>/dev/null)" ;;
    esac
  done
fi
sec ufw
if command -v ufw >/dev/null 2>&1; then ufw status 2>/dev/null | head -n 1; ufw show added 2>/dev/null | grep '^ufw '; fi
sec swap
swapon --show=NAME,SIZE --bytes --noheadings 2>/dev/null
sec end
`

export const TARGET_SCRIPT = String.raw`
sec() { echo "@@$1"; }
sec os
. /etc/os-release 2>/dev/null
echo "$ID|$VERSION_ID|$PRETTY_NAME|$(dpkg --print-architecture 2>/dev/null || uname -m)|$(hostname)"
sec disk
df -kP / | tail -n 1
sec manual
apt-mark showmanual 2>/dev/null | wc -l
sec data
for d in /var/www /srv /opt; do [ -d "$d" ] && [ -n "$(ls -A "$d" 2>/dev/null)" ] && echo "$d"; done
for h in $(awk -F: '$3>=1000 && $3<60000 {print $6}' /etc/passwd); do
  [ -d "$h" ] && [ "$(du -sxk "$h" 2>/dev/null | awk '{print $1}')" -gt 10240 ] 2>/dev/null && echo "$h"
done
command -v docker >/dev/null 2>&1 && [ -n "$(docker ps -aq 2>/dev/null)" ] && echo "container Docker"
sec ssh
sshd -T 2>/dev/null | awk '$1=="port"{print $2}'
sec dbs
if command -v pg_lsclusters >/dev/null 2>&1; then
  pg_lsclusters -h 2>/dev/null | while read -r v c p st rest; do
    case "$st" in online*)
      n=$(runuser -u postgres -- psql -p "$p" -XAtqc "select count(*) from pg_database where not datistemplate and datname<>'postgres'" 2>/dev/null)
      echo "postgresql $v $p ${'$'}{n:-0}" ;;
    esac
  done
fi
M=$(command -v mariadb || command -v mysql)
if [ -n "$M" ] && $M -N -B -e 'select 1' >/dev/null 2>&1; then
  echo "mysql $($M -N -B -e 'select version()' | cut -d- -f1) $($M -N -B -e 'select @@port') $($M -N -B -e "select count(*) from information_schema.schemata where schema_name not in ('mysql','information_schema','performance_schema','sys')")"
fi
sec end
`

export function sections(output: string): Map<string, string[]> {
  const map = new Map<string, string[]>()
  let current = ''
  for (const line of output.replace(/\r/g, '').split('\n')) {
    const marker = /^@@(\w+)$/.exec(line)
    if (marker) {
      current = marker[1]
      map.set(current, [])
    } else if (current && line.trim()) map.get(current)!.push(line)
  }
  return map
}

function parseOs(line = ''): { os: CloneOs; hostname: string } {
  const [id = '', version = '', pretty = '', arch = '', hostname = ''] = line.split('|')
  return { os: { id, version, pretty, arch }, hostname }
}

const dfUsed = (line = ''): number => Number(line.trim().split(/\s+/)[2]) || 0
const dfFree = (line = ''): number => Number(line.trim().split(/\s+/)[3]) || 0

/** Ukuran `du -sk`: path → KB. */
function sizes(lines: string[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const line of lines) {
    const match = /^(\d+)\s+(.+)$/.exec(line)
    if (match) map.set(match[2], Number(match[1]))
  }
  return map
}

/** Paket yang tidak dibawa: kernel dan bootloader milik mesin lama. */
const SKIP_PACKAGE =
  /^(linux-(image|headers|modules|generic|virtual|kvm|aws|azure|gcp|oracle)|grub|shim-signed|cloud-init$|ubuntu-server$|ubuntu-minimal$|ubuntu-standard$)/

export function packageList(manual: string[]): string[] {
  return manual.map((p) => p.trim()).filter((p) => p && !SKIP_PACKAGE.test(p))
}

const sample = (list: string[], max = 6): string =>
  list.length > max ? `${list.slice(0, max).join(', ')}, +${list.length - max}` : list.join(', ')

export interface ScanDetails {
  packages: string[]
  snaps: string[]
  users: { name: string; uid: number; gid: number; home: string; shell: string }[]
  pm2Homes: string[]
  units: string[]
  enabled: string[]
  conffiles: string[]
  etcDirs: string[]
  appDirs: string[]
  pgDatabases: string[]
  mysqlDatabases: string[]
  /** `running`: ada container project ini yang berjalan di server lama. */
  composeProjects: { name: string; dir: string; running: boolean; files?: string[] }[]
  volumes: string[]
  ufw: { active: boolean; rules: string[] }
  timezone: string
  swapBytes: number
  /** Database di container yang dipindah ke database bawaan server baru (ditentukan saat mulai). */
  dbNative: CloneDbContainer[]
  /** Database di container yang tetap di Docker. */
  dbDocker: CloneDbContainer[]
}

/** Ubah output pemindaian menjadi daftar pilihan clone dan detail untuk langkah-langkahnya. */
export function parseScan(
  output: string,
  host: { id: string; name: string }
): { scan: CloneScan; details: ScanDetails } {
  const s = sections(output)
  const get = (name: string): string[] => s.get(name) ?? []
  const { os, hostname } = parseOs(get('os')[0])
  const items: CloneItem[] = []
  const manual: string[] = []

  const repos = get('repos')
  const packages = packageList(get('manual'))
  const snaps = get('snaps').map((l) => l.split(' ')[0])
  const timezone = get('timezone')[0]?.trim() ?? ''
  const swapBytes = get('swap')
    .filter((l) => !l.startsWith('/dev/'))
    .reduce((sum, l) => sum + (Number(l.trim().split(/\s+/)[1]) || 0), 0)

  items.push({
    id: 'system',
    group: 'system',
    label: t('Zona waktu dan swap'),
    detail:
      [
        timezone && t('zona waktu {timezone}', { timezone }),
        swapBytes > 0 && `swapfile ${Math.round(swapBytes / 1024 ** 2)} MB`
      ]
        .filter(Boolean)
        .join(', ') || t('Pengaturan dasar sistem'),
    selected: true
  })
  if (repos.length)
    items.push({
      id: 'repos',
      group: 'system',
      label: t('Repository APT tambahan'),
      detail: sample(repos.filter((r) => !r.startsWith('key:'))) || t('Kunci repository'),
      selected: true
    })
  if (packages.length)
    items.push({
      id: 'packages',
      group: 'system',
      label: t('Paket yang dipasang'),
      detail: `${t('{n} paket', { n: packages.length })}: ${sample(packages, 8)}`,
      selected: true
    })
  if (snaps.length)
    items.push({
      id: 'snaps',
      group: 'system',
      label: t('Paket Snap'),
      detail: sample(snaps),
      selected: true
    })

  const users = get('users').map((line) => {
    const [name, uid, gid, home, shell] = line.split(':')
    return { name, uid: Number(uid), gid: Number(gid), home, shell }
  })
  const keyCount = get('keys').reduce((sum, l) => sum + (Number(l.split(' ')[1]) || 0), 0)
  if (users.length)
    items.push({
      id: 'users',
      group: 'users',
      label: t('User Linux, password, dan SSH key'),
      detail: `${sample(users.map((u) => u.name))}${keyCount ? ` · ${keyCount} SSH key` : ''}`,
      selected: true
    })

  // Konfigurasi database yang servernya tidak berjalan di server lama (hanya klien, atau
  // databasenya di Docker) tidak disalin: bisa menimpa konfigurasi database server baru.
  const idleDb = [
    !get('pg').some((l) => l.startsWith('version')) && '/etc/postgresql',
    !get('mysql').some((l) => l.startsWith('version')) && '/etc/mysql'
  ].filter((d): d is string => Boolean(d))
  const keep = (path: string): boolean => !idleDb.some((d) => path.startsWith(d))
  const etc = new Map([...sizes(get('etc'))].filter(([path]) => keep(path)))
  const conffiles = get('conffiles').filter(
    (f) =>
      f.startsWith('/etc/') && keep(f) && !ETC_EXCLUDES.some((x) => matchesExclude(f.slice(1), x))
  )
  const etcDirs = [...etc.keys()].map((p) => p.replace(/^\/etc\//, ''))
  const etcKb = [...etc.values()].reduce((a, b) => a + b, 0)
  if (etcDirs.length || conffiles.length)
    items.push({
      id: 'configs',
      group: 'config',
      label: t('Konfigurasi layanan (/etc)'),
      detail: [
        sample(etcDirs.filter((d) => !d.startsWith('cron') && d !== 'systemd/system')),
        conffiles.length && t('{n} file konfigurasi yang diubah', { n: conffiles.length })
      ]
        .filter(Boolean)
        .join(' · '),
      sizeKb: etcKb,
      selected: true,
      warning: t('Konfigurasi SSH, jaringan, hostname, dan fstab sengaja tidak disalin.')
    })

  const units = get('units')
  const enabled = get('enabled').filter((u) => !SYSTEM_UNITS.test(u))
  const crontabs = get('cron')
  if (units.length || enabled.length || crontabs.length)
    items.push({
      id: 'services',
      group: 'config',
      label: t('Service, timer, dan cron job'),
      detail: [
        units.length && `${t('{n} unit buatan sendiri', { n: units.length })}: ${sample(units, 4)}`,
        enabled.length && t('{n} service aktif', { n: enabled.length }),
        crontabs.length && `crontab ${sample(crontabs)}`
      ]
        .filter(Boolean)
        .join(' · '),
      selected: true
    })

  const certs = get('letsencrypt')
  if (certs.length)
    items.push({
      id: 'ssl',
      group: 'config',
      label: t("Sertifikat SSL (Let's Encrypt)"),
      detail: sample(certs),
      selected: true
    })

  const ufwLines = get('ufw')
  const ufw = {
    active: /Status:\s*active/i.test(ufwLines[0] ?? ''),
    rules: ufwLines.filter((l) => l.startsWith('ufw '))
  }
  if (ufw.rules.length || ufw.active)
    items.push({
      id: 'firewall',
      group: 'config',
      label: t('Aturan firewall (UFW)'),
      detail: ufw.active
        ? t('{n} aturan, aktif', { n: ufw.rules.length })
        : t('{n} aturan, tidak aktif', { n: ufw.rules.length }),
      selected: true,
      warning: t('Port SSH server baru selalu dibuka lebih dulu supaya akses tidak terkunci.')
    })

  const sizeLines = get('sizes')
  const appSizes = sizes(sizeLines.filter((l) => !l.startsWith('mount ')))
  const mounts = new Set(sizeLines.filter((l) => l.startsWith('mount ')).map((l) => l.slice(6)))
  const appDirs: string[] = []
  for (const [path, kb] of appSizes) {
    if (kb < 8 && path !== '/root') continue
    appDirs.push(path)
    items.push({
      id: `path:${path}`,
      group: 'apps',
      label: path,
      detail: t(
        APP_LABEL[path] ??
          (mounts.has(path) ? tk('Disk terpisah (mount)') : tk('Folder di luar standar'))
      ),
      sizeKb: kb,
      selected: true,
      warning: mounts.has(path)
        ? t('Folder ini disk terpisah di server lama. Di server baru isinya masuk ke disk utama.')
        : undefined
    })
  }

  const pm2Homes = get('pm2')
  const pgLines = get('pg')
  const pgDatabases = pgLines
    .filter((l) => l.startsWith('db ') && l.includes('|'))
    .map((l) => l.slice(3).split('|')[0])
  if (pgLines.some((l) => l.startsWith('version'))) {
    const kb =
      pgLines
        .filter((l) => l.startsWith('db ') && l.includes('|'))
        .reduce((sum, l) => sum + (Number(l.split('|')[1]) || 0), 0) / 1024
    items.push({
      id: 'postgresql',
      group: 'database',
      label: 'PostgreSQL',
      detail: `${pgLines.find((l) => l.startsWith('version'))?.slice(8)} · ${
        pgDatabases.length ? sample(pgDatabases) : t('hanya user dan database bawaan')
      } · ${t('semua user dan password ikut')}`,
      sizeKb: Math.round(kb),
      selected: true
    })
  }

  const myLines = get('mysql')
  const mysqlDatabases = myLines
    .filter((l) => l.startsWith('db ') && l.includes('\t'))
    .map((l) => l.slice(3).split('\t')[0])
  if (myLines.some((l) => l.startsWith('version'))) {
    const kb =
      myLines
        .filter((l) => l.startsWith('db ') && l.includes('\t'))
        .reduce((sum, l) => sum + (Number(l.split('\t')[1]) || 0), 0) / 1024
    items.push({
      id: 'mysql',
      group: 'database',
      label: 'MySQL / MariaDB',
      detail: `${mysqlDatabases.length ? sample(mysqlDatabases) : t('tidak ada database aplikasi')} · ${t('user dan hak akses ikut')}`,
      sizeKb: Math.round(kb),
      selected: true
    })
  }

  const dockerLines = get('docker')
  const containers = dockerLines
    .filter((l) => l.startsWith('ctr '))
    .map((l) => {
      const [name, image, state, project, dir, files] = l.slice(4).split('|')
      return {
        name,
        image,
        state,
        project,
        dir,
        files: (files ?? '').split(',').filter((f) => f.startsWith('/'))
      }
    })
  const composeProjects = [
    ...new Map(
      containers
        .filter((c) => c.project && c.dir)
        .map((c) => [
          c.project,
          {
            name: c.project,
            dir: c.dir,
            // File compose yang dipakai saat project dijalankan (bisa lebih dari satu, mis. -f a -f b).
            files: c.files,
            running: containers.some((o) => o.project === c.project && o.state === 'running')
          }
        ])
    ).values()
  ]
  const volumes = dockerLines.filter((l) => l.startsWith('vol ')).map((l) => l.split(' '))
  const loose = containers.filter((c) => !c.project)
  const dbContainers = parseDbContainers(dockerLines, containers)
  if (containers.length || volumes.length) {
    const volumeKb = volumes.reduce((sum, v) => sum + (Number(v[2]) || 0), 0)
    items.push({
      id: 'docker',
      group: 'docker',
      label: t('Docker: project compose dan volume'),
      detail: [
        composeProjects.length &&
          `${t('{n} project', { n: composeProjects.length })}: ${sample(composeProjects.map((p) => p.name))}`,
        volumes.length && t('{n} volume', { n: volumes.length }),
        t('{n} container', { n: containers.length })
      ]
        .filter(Boolean)
        .join(' · '),
      sizeKb: volumeKb,
      selected: true,
      warning: loose.length
        ? t(
            '{n} container dibuat tanpa compose ({names}): volumenya ikut disalin, tetapi containernya perlu dibuat ulang dengan docker run.',
            {
              n: loose.length,
              names: sample(
                loose.map((c) => c.name),
                4
              )
            }
          )
        : undefined
    })
    for (const c of loose)
      manual.push(
        t(
          'Container {name} ({image}) dibuat tanpa docker compose. Buat ulang dengan perintah docker run yang sama di server baru.',
          { name: c.name, image: c.image }
        )
      )
  }

  if (pm2Homes.length)
    manual.push(
      t(
        'PM2 dipakai di {homes}: daftar proses dipulihkan otomatis (pm2 resurrect) bila folder home ikut disalin.',
        { homes: pm2Homes.join(', ') }
      )
    )
  for (const path of mounts)
    manual.push(
      t(
        '{path} adalah disk terpisah di server lama. Tambahkan disk serupa di server baru bila datanya besar.',
        { path }
      )
    )
  manual.push(
    t('Alamat IP berubah: arahkan DNS domain ke IP server baru setelah clone selesai dan dicek.')
  )

  const domains = [
    ...new Set(
      get('domains')
        .map((d) => d.trim().replace(/;$/, ''))
        .filter((d) => /^[a-z0-9*][a-z0-9.*-]*\.[a-z]{2,}$/i.test(d) && d !== 'localhost')
    )
  ].sort()

  const scan: CloneScan = {
    hostId: host.id,
    host: host.name,
    hostname,
    os,
    usedKb: dfUsed(get('disk')[0]),
    root: true,
    items,
    manual,
    domains,
    dbContainers,
    scannedAt: new Date().toISOString()
  }
  return {
    scan,
    details: {
      packages,
      snaps,
      users,
      pm2Homes,
      units,
      enabled,
      conffiles,
      etcDirs,
      appDirs,
      pgDatabases,
      mysqlDatabases,
      composeProjects,
      volumes: volumes.map((v) => v[1]),
      ufw,
      timezone,
      swapBytes,
      dbNative: [],
      dbDocker: dbContainers
    }
  }
}

const APP_LABEL: Record<string, string> = {
  '/var/www': tk('Website dan aplikasi web'),
  '/srv': tk('Data layanan'),
  '/opt': tk('Aplikasi yang dipasang manual'),
  '/usr/local': tk('Program dan skrip buatan sendiri (/usr/local/bin, npm global)'),
  '/root': tk('Home root: skrip, .env, kredensial Docker, project'),
  '/home': tk('Home semua user: project, .env, nvm, PM2')
}

/** Pola exclude tar sederhana: `etc/passwd*` atau `etc/ssh`. */
export function matchesExclude(path: string, pattern: string): boolean {
  if (pattern.includes('*')) {
    const re = new RegExp(
      '^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '(/|$)'
    )
    return re.test(path)
  }
  return path === pattern || path.startsWith(pattern + '/')
}

export function parseTarget(output: string, host: { id: string; name: string }): CloneTarget {
  const s = sections(output)
  const get = (name: string): string[] => s.get(name) ?? []
  const { os, hostname } = parseOs(get('os')[0])
  return {
    hostId: host.id,
    host: host.name,
    hostname,
    os,
    freeKb: dfFree(get('disk')[0]),
    root: true,
    manualPackages: Number(get('manual')[0]) || 0,
    existingData: get('data'),
    sshPort: Number(get('ssh')[0]) || 22,
    databases: parseNativeDbs(get('dbs'))
  }
}

const csv = (value = ''): string[] => [...new Set(value.split(',').filter(Boolean))]

/** Baris `dbc nama|image|running|project|service|port,|volume,|bind,` dari pemindai. */
export function parseDbContainers(
  lines: string[],
  containers: { name: string; project: string }[]
): CloneDbContainer[] {
  return lines
    .filter((l) => l.startsWith('dbc '))
    .map((l) => {
      const [name, image, running, project, service, ports, volumes, binds] = l.slice(4).split('|')
      const base = (image ?? '').split('/').pop() ?? ''
      return {
        name,
        engine: /mysql|mariadb/i.test(base) ? ('mysql' as const) : ('postgresql' as const),
        image,
        running: running === 'true',
        project: project || undefined,
        service: service || undefined,
        ports: csv(ports)
          .map(Number)
          .filter((p) => p > 0),
        volumes: csv(volumes),
        binds: csv(binds).filter((b) => b.startsWith('/')),
        neighbors: project
          ? containers.filter((c) => c.project === project && c.name !== name).map((c) => c.name)
          : []
      }
    })
    .filter((c) => c.name && c.image)
}

/** Baris `postgresql 16 5432 3` / `mysql 10.11.6 3306 0` dari pemeriksaan server baru. */
export function parseNativeDbs(lines: string[]): CloneNativeDb[] {
  return lines
    .map((l) => l.trim().split(/\s+/))
    .filter(
      ([engine, , port]) => (engine === 'postgresql' || engine === 'mysql') && Number(port) > 0
    )
    .map(([engine, version, port, count]) => ({
      engine: engine as CloneNativeDb['engine'],
      version: version ?? '',
      port: Number(port),
      databases: Number(count) || 0
    }))
}
