import type {
  ContainerAction,
  HostInspect,
  InspectContainer,
  InspectFilesystem,
  InspectInterface,
  InspectLogin,
  InspectPort,
  InspectProcess,
  InspectSection,
  InspectService
} from '@shared/types'

/**
 * Skrip dan parser untuk detail server. Semua skrip hanya membaca, kecuali aksi yang
 * diminta pengguna secara eksplisit (service, proses, container). Akses root dipakai bila
 * tersedia tanpa interaksi (root, sudo NOPASSWD, atau password sudo tersimpan); tanpa root
 * data tetap diambil sebisanya.
 */

export const quote = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`

/**
 * Menyiapkan fungsi `run` (naik ke root bila bisa) dan mencetak `@@root 1|0`.
 * Password tidak pernah muncul di argumen proses karena `printf` adalah builtin shell.
 */
export function rootPrelude(sudoPassword: string | null): string {
  return [
    'LC_ALL=C; export LC_ALL',
    sudoPassword ? `PW=${quote(sudoPassword)}` : 'PW=',
    'if [ "$(id -u)" = 0 ]; then run() { "$@"; }; ROOT=1',
    'elif command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then run() { sudo -n "$@"; }; ROOT=1',
    'elif [ -n "$PW" ] && command -v sudo >/dev/null 2>&1 && printf \'%s\\n\' "$PW" | sudo -S -p \'\' true 2>/dev/null; then run() { printf \'%s\\n\' "$PW" | sudo -S -p \'\' "$@"; }; ROOT=1',
    'else run() { "$@"; }; ROOT=0; fi',
    'echo "@@root $ROOT"'
  ].join('\n')
}

/**
 * Folder kerja perbaikan yang dilepas di server (lihat `fix-script.ts`), hanya bisa dibaca root.
 * Isi /run hilang sendiri saat server restart.
 */
export const FIX_WORK_DIR =
  'D=/run; [ -d "$D" ] && [ -w "$D" ] || D=${HOME:-/root}; D=$D/seasible-fix'
/** Benar bila perbaikan itu masih berjalan. */
export const FIX_RUNNING =
  '[ -f "$D/pid" ] && [ ! -f "$D/code" ] && kill -0 "$(cat "$D/pid")" 2>/dev/null'

/** Fungsi shell: mencetak nama firewall selain UFW yang sedang menyaring koneksi masuk. */
export const OTHER_FIREWALL = String.raw`other_firewall() {
  # UFW yang menyala juga memakai iptables, jadi bukan "firewall lain".
  ufw status 2>/dev/null | grep -qi '^Status: active' && return 1
  for fw in firewalld csf shorewall; do
    [ "$(systemctl is-active "$fw" 2>/dev/null)" = active ] && { echo "$fw"; return 0; }
  done
  if nft list ruleset 2>/dev/null | awk '
    /hook input/ { i = 1; if (/policy drop/) f = 1 }
    /^\t}/ { i = 0 }
    i && /^\t\t(counter packets [0-9]+ bytes [0-9]+ )?(drop|reject)/ { f = 1 }
    END { exit !f }'; then echo nftables; return 0; fi
  { iptables -S INPUT; ip6tables -S INPUT; } 2>/dev/null | grep -qE '^-(P INPUT DROP|A INPUT -j (DROP|REJECT))' || return 1
  echo iptables
}`

const SCRIPTS: Record<InspectSection, string> = {
  processes: [
    'echo @@top',
    "top -bcn2 -d0.5 -w512 2>/dev/null | awk '/^ *PID /{n++; next} n==2' | head -n 200",
    'echo @@ps',
    'ps -eo pid=,user=,pcpu=,pmem=,rss=,stat=,etime=,args= --sort=-pcpu 2>/dev/null | head -n 400'
  ].join('\n'),
  services: [
    'echo @@units',
    'systemctl list-units --type=service --all --no-legend --plain --no-pager 2>/dev/null',
    'echo @@files',
    'systemctl list-unit-files --type=service --no-legend --plain --no-pager 2>/dev/null'
  ].join('\n'),
  network: [
    'echo @@ss',
    'run ss -tulpnH 2>/dev/null || ss -tulnH 2>/dev/null',
    'echo @@addr',
    'ip -o addr show 2>/dev/null',
    'echo @@link',
    'ip -o link show 2>/dev/null',
    'echo @@dev',
    'tail -n +3 /proc/net/dev',
    'echo @@route',
    'ip route show default 2>/dev/null | head -n 3',
    'echo @@dns',
    "resolvectl dns 2>/dev/null || grep '^nameserver' /etc/resolv.conf 2>/dev/null",
    'echo @@est',
    'ss -tnH state established 2>/dev/null | wc -l'
  ].join('\n'),
  storage: [
    'echo @@df',
    'df -PTk 2>/dev/null | tail -n +2',
    'echo @@ro',
    "awk '$4 ~ /(^|,)ro(,|$)/ {print $2}' /proc/mounts",
    'echo @@inode',
    'df -Pi 2>/dev/null | tail -n +2',
    'echo @@lsblk',
    'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT,MODEL 2>/dev/null | head -n 60'
  ].join('\n'),
  logs: [
    'echo @@errors',
    'run journalctl -p err -b -n 150 --no-pager -o short-iso 2>/dev/null',
    'echo @@kernel',
    'run journalctl -k -p warning -b -n 60 --no-pager -o short-iso 2>/dev/null',
    'echo @@auth',
    "run journalctl -u ssh -u sshd --since -24h --no-pager -o short-iso 2>/dev/null | grep -E 'Failed password|Invalid user|authentication failure|Connection closed by invalid' | tail -n 80"
  ].join('\n'),
  security: [
    // Simulasi apt menunjukkan yang benar-benar akan dipasang; `apt list` juga memuat paket yang
    // ditahan, sehingga daftarnya tidak pernah kosong walau sudah diperbarui.
    'if command -v apt-get >/dev/null 2>&1; then echo "@@pm apt"; echo @@updates; apt list --upgradable 2>/dev/null | tail -n +2 | head -n 400',
    "  echo @@sim; apt-get -s -o APT::Get::Upgrade-Allow-New=true upgrade 2>/dev/null | grep -E '^(Inst |[0-9]+ upgraded)' | head -n 800",
    // Jumlah daftar paket, kapan terakhir diambil, dan jam server: daftar lama terlihat "terbaru".
    '  echo @@lists; [ -d /var/lib/apt/lists ] && { ls /var/lib/apt/lists | grep -c _Packages; stat -c %Y /var/lib/apt/lists /var/lib/apt/lists/partial /var/lib/apt/periodic/update-success-stamp 2>/dev/null | sort -n | tail -n 1; date +%s; }',
    // check-update: 0 tidak ada, 100 ada update, selain itu gagal dibaca.
    'else for pm in dnf yum; do command -v $pm >/dev/null 2>&1 || continue; echo "@@pm $pm"',
    '  out=$(run timeout 35 $pm -q check-update 2>/dev/null); code=$?; echo @@updates; printf "%s\\n" "$out" | head -n 400; echo "@@pmcode $code"; break; done; fi',
    'echo @@reboot',
    'if [ -f /var/run/reboot-required ]; then echo yes; cat /var/run/reboot-required.pkgs 2>/dev/null',
    'elif command -v needs-restarting >/dev/null 2>&1; then needs-restarting -r >/dev/null 2>&1; [ $? = 1 ] && echo yes; fi',
    'echo @@fix',
    `run sh -c ${quote(`${FIX_WORK_DIR}; ${FIX_RUNNING} && echo yes`)} 2>/dev/null`,
    'echo @@ufw',
    'run ufw status verbose 2>/dev/null | head -n 80',
    'echo @@nft',
    'command -v ufw >/dev/null 2>&1 || run nft list ruleset 2>/dev/null | head -n 60',
    'echo @@otherfw',
    `run sh -c ${quote(`${OTHER_FIREWALL}\nother_firewall`)} 2>/dev/null`,
    'echo @@f2b',
    'run fail2ban-client status sshd 2>/dev/null',
    'echo @@sshd',
    "run sshd -T 2>/dev/null | grep -Ei '^(port|permitrootlogin|passwordauthentication|pubkeyauthentication|maxauthtries|x11forwarding|allowusers) '",
    'echo @@last',
    'last -n 20 -w -i 2>/dev/null | head -n 20',
    'echo @@users',
    "getent passwd | awk -F: '($3>=1000 || $3==0) && $7 !~ /(nologin|false)$/ {print $1}'",
    'echo @@sudo',
    'getent group sudo wheel admin 2>/dev/null | cut -d: -f4'
  ].join('\n'),
  docker: [
    'if command -v docker >/dev/null 2>&1; then',
    '  echo @@installed',
    '  if docker ps >/dev/null 2>&1; then dk() { docker "$@"; }; else dk() { run docker "$@"; }; fi',
    '  if dk ps >/dev/null 2>&1; then echo @@access; fi',
    '  echo @@ps',
    "  dk ps -a --format '{{json .}}' 2>/dev/null",
    '  echo @@stats',
    "  dk stats --no-stream --format '{{json .}}' 2>/dev/null",
    'fi'
  ].join('\n')
}

export function inspectScript(section: InspectSection, sudoPassword: string | null): string {
  return `${rootPrelude(sudoPassword)}\n${SCRIPTS[section]}\necho @@end\n`
}

/** Pisahkan output berdasarkan penanda `@@nama`. */
export function sections(output: string): Map<string, string[]> {
  const parts = new Map<string, string[]>()
  let current = ''
  for (const raw of output.replace(/\r/g, '').split('\n')) {
    const marker = /^@@(\w+)(?: (.*))?$/.exec(raw)
    if (marker) {
      current = marker[1]
      if (!parts.has(current)) parts.set(current, marker[2] !== undefined ? [marker[2]] : [])
      continue
    }
    if (current) parts.get(current)?.push(raw)
  }
  return parts
}

const lines = (parts: Map<string, string[]>, key: string): string[] =>
  (parts.get(key) ?? []).filter((l) => l.trim() !== '')
const num = (value: string | undefined): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

/* ---------- Parser per bagian ---------- */

export function parseProcesses(parts: Map<string, string[]>): InspectProcess[] {
  const live = new Map<number, number>()
  for (const line of lines(parts, 'top')) {
    const f = line.trim().split(/\s+/)
    if (f.length >= 12) live.set(num(f[0]), num(f[8].replace(',', '.')))
  }
  const rows: InspectProcess[] = []
  for (const line of lines(parts, 'ps')) {
    const f = line.trim().split(/\s+/)
    if (f.length < 8) continue
    const command = f.slice(7).join(' ')
    if (/^(ps|top|sh -s|awk|head|sort)(\s|$)/.test(command)) continue
    const pid = num(f[0])
    rows.push({
      pid,
      user: f[1],
      cpu: live.get(pid) ?? num(f[2]),
      memory: num(f[3]),
      rssKb: num(f[4]),
      state: f[5],
      elapsed: f[6],
      command
    })
  }
  return rows.sort((a, b) => b.cpu - a.cpu || b.memory - a.memory).slice(0, 150)
}

export function parseServices(parts: Map<string, string[]>): InspectService[] {
  const enabled = new Map<string, string>()
  for (const line of lines(parts, 'files')) {
    const [unit, state] = line.trim().split(/\s+/)
    if (unit) enabled.set(unit, state ?? '')
  }
  const rows: InspectService[] = []
  for (const line of lines(parts, 'units')) {
    const f = line.trim().split(/\s+/)
    if (f.length < 4 || !f[0].endsWith('.service')) continue
    const [unit, load, active, sub] = f
    if (load === 'not-found') continue
    rows.push({
      unit,
      active,
      sub,
      description: f.slice(4).join(' '),
      enabled: enabled.get(unit) ?? ''
    })
  }
  const rank = (s: InspectService): number =>
    s.active === 'failed' ? 0 : s.active === 'active' ? 1 : 2
  return rows.sort((a, b) => rank(a) - rank(b) || a.unit.localeCompare(b.unit))
}

function splitHostPort(value: string): { address: string; port: number } {
  const at = value.lastIndexOf(':')
  if (at < 0) return { address: value, port: 0 }
  return {
    address: value
      .slice(0, at)
      .replace(/^\[|\]$/g, '')
      .replace(/%\w+$/, ''),
    port: num(value.slice(at + 1))
  }
}

export function parsePorts(parts: Map<string, string[]>): InspectPort[] {
  const seen = new Set<string>()
  const rows: InspectPort[] = []
  for (const line of lines(parts, 'ss')) {
    const f = line.trim().split(/\s+/)
    if (f.length < 5) continue
    const { address, port } = splitHostPort(f[4])
    const proc = /users:\(\("([^"]+)",pid=(\d+)/.exec(line)
    const key = `${f[0]}:${address}:${port}`
    if (!port || seen.has(key)) continue
    seen.add(key)
    rows.push({
      proto: f[0],
      address: address === '*' ? '0.0.0.0' : address,
      port,
      process: proc?.[1] ?? '',
      pid: proc ? num(proc[2]) : null,
      local: /^(127\.|::1$|localhost)/.test(address)
    })
  }
  return rows.sort((a, b) => Number(a.local) - Number(b.local) || a.port - b.port)
}

export function parseInterfaces(parts: Map<string, string[]>): InspectInterface[] {
  const map = new Map<string, InspectInterface>()
  const get = (name: string): InspectInterface => {
    let row = map.get(name)
    if (!row) {
      row = { name, state: '', addresses: [], rxBytes: 0, txBytes: 0 }
      map.set(name, row)
    }
    return row
  }
  for (const line of lines(parts, 'link')) {
    const name = /^\d+:\s+([^:@\s]+)/.exec(line)?.[1]
    if (!name || name === 'lo') continue
    get(name).state = /\bstate (\S+)/.exec(line)?.[1] ?? ''
  }
  for (const line of lines(parts, 'addr')) {
    const f = line.trim().split(/\s+/)
    const name = f[1]?.replace(/@.*$/, '')
    if (!name || name === 'lo' || line.includes('scope link')) continue
    if (f[2] === 'inet' || f[2] === 'inet6') get(name).addresses.push(f[3])
  }
  for (const line of lines(parts, 'dev')) {
    const [name, rest] = line.split(':')
    const key = name?.trim()
    if (!key || key === 'lo' || !map.has(key)) continue
    const f = rest.trim().split(/\s+/)
    const row = get(key)
    row.rxBytes = num(f[0])
    row.txBytes = num(f[8])
  }
  return [...map.values()].sort(
    (a, b) => Number(b.state === 'UP') - Number(a.state === 'UP') || a.name.localeCompare(b.name)
  )
}

export function parseFilesystems(parts: Map<string, string[]>): InspectFilesystem[] {
  const inodes = new Map<string, number>()
  for (const line of lines(parts, 'inode')) {
    const f = line.trim().split(/\s+/)
    if (f.length >= 6) inodes.set(f.slice(5).join(' '), num(f[4].replace('%', '')))
  }
  // Mount read-only (snap, header kernel WSL) selalu "penuh" dan tidak bisa diisi, jadi dilewati.
  const readOnly = new Set(lines(parts, 'ro').map((l) => l.trim()))
  const rows: InspectFilesystem[] = []
  for (const line of lines(parts, 'df')) {
    const f = line.trim().split(/\s+/)
    if (f.length < 7) continue
    const [device, type, size, used] = f
    const mount = f.slice(6).join(' ')
    if (!device.startsWith('/dev/') || device.startsWith('/dev/loop') || mount.startsWith('/snap/'))
      continue
    if (mount !== '/' && readOnly.has(mount)) continue
    rows.push({
      device,
      type,
      mount,
      sizeKb: num(size),
      usedKb: num(used),
      inodePercent: inodes.has(mount) ? (inodes.get(mount) ?? null) : null
    })
  }
  return rows.sort((a, b) =>
    a.mount === '/' ? -1 : b.mount === '/' ? 1 : a.mount.localeCompare(b.mount)
  )
}

export function parseLogins(parts: Map<string, string[]>): InspectLogin[] {
  const rows: InspectLogin[] = []
  for (const line of lines(parts, 'last')) {
    const f = line.trim().split(/\s+/)
    if (f.length < 4 || f[0] === 'reboot' || f[0] === 'wtmp' || line.startsWith('wtmp')) continue
    rows.push({ user: f[0], from: f[2], when: f.slice(3).join(' ') })
  }
  return rows
}

function parseJsonLines<T>(input: string[]): T[] {
  const out: T[] = []
  for (const line of input) {
    try {
      out.push(JSON.parse(line) as T)
    } catch {
      // Baris yang bukan JSON (peringatan docker) dilewati.
    }
  }
  return out
}

export function parseContainers(parts: Map<string, string[]>): InspectContainer[] {
  type Ps = {
    ID: string
    Names: string
    Image: string
    State: string
    Status: string
    Ports: string
  }
  type Stats = {
    ID?: string
    Container?: string
    Name?: string
    CPUPerc?: string
    MemUsage?: string
  }
  const stats = new Map<string, Stats>()
  for (const s of parseJsonLines<Stats>(lines(parts, 'stats'))) {
    if (s.Name) stats.set(s.Name, s)
  }
  const rank = (state: string): number => (state === 'running' ? 0 : state === 'restarting' ? 1 : 2)
  const rows = parseJsonLines<Ps>(lines(parts, 'ps')).map((c) => ({
    id: c.ID,
    name: c.Names,
    image: c.Image,
    state: c.State,
    status: c.Status,
    ports: c.Ports,
    cpu: stats.get(c.Names)?.CPUPerc ?? '',
    memory: stats.get(c.Names)?.MemUsage ?? ''
  }))
  return rows.sort((a, b) => rank(a.state) - rank(b.state) || a.name.localeCompare(b.name))
}

type Updates = Pick<
  HostInspect,
  | 'packageManager'
  | 'updatesUnknown'
  | 'updatesStaleDays'
  | 'updates'
  | 'securityUpdates'
  | 'heldUpdates'
>

/** Daftar paket apt yang lebih lama dari ini tidak dipercaya; biasanya diperbarui tiap hari. */
const STALE_DAYS = 7

export function parseUpdates(parts: Map<string, string[]>): Updates {
  const pm = (lines(parts, 'pm')[0]?.trim() ?? '') as NonNullable<Updates['packageManager']>
  const listed = lines(parts, 'updates')
  const count = (rows: string[]): Pick<Updates, 'updates' | 'securityUpdates'> => ({
    updates: rows.map((l) => l.replace(/^Inst /, '').split(/[/\s]/)[0]).filter(Boolean),
    securityUpdates: rows.filter((l) => /security/i.test(l)).length
  })
  if (pm !== 'apt') {
    const code = lines(parts, 'pmcode')[0]?.trim()
    // Setelah "Obsoleting Packages" isinya paket pengganti, bukan update.
    const end = listed.findIndex((l) => /^Obsoleting/i.test(l))
    const rows = (end < 0 ? listed : listed.slice(0, end)).filter((l) => /^\S+\.\S+\s+\S/.test(l))
    return {
      packageManager: pm,
      updatesUnknown: !pm || (code !== '0' && code !== '100'),
      ...count(rows)
    }
  }
  const [lists, updated, now] = lines(parts, 'lists').map(Number)
  const age = lists === 0 ? -1 : Math.floor((now - updated) / 86_400)
  const stale = age === -1 || age > STALE_DAYS ? { updatesStaleDays: age } : {}
  const sim = lines(parts, 'sim')
  if (!sim.some((l) => /^\d+ upgraded/.test(l)))
    return { packageManager: pm, ...stale, ...count(listed) }
  // `Inst nama [versi lama] (versi baru ...)`; tanpa versi lama berarti paket tambahan.
  const planned = count(sim.filter((l) => /^Inst \S+ \[/.test(l)))
  return {
    packageManager: pm,
    ...stale,
    ...planned,
    heldUpdates: Math.max(0, listed.length - (planned.updates?.length ?? 0))
  }
}

/** Rakit hasil satu bagian dari output skrip. */
export function parseInspect(section: InspectSection, output: string): HostInspect {
  const parts = sections(output)
  const base: HostInspect = {
    section,
    collectedAt: new Date().toISOString(),
    root: (parts.get('root')?.[0] ?? '0').trim() === '1'
  }
  const text = (key: string): string => lines(parts, key).join('\n')
  switch (section) {
    case 'processes':
      return { ...base, processes: parseProcesses(parts) }
    case 'services':
      return { ...base, services: parseServices(parts) }
    case 'network':
      return {
        ...base,
        ports: parsePorts(parts),
        interfaces: parseInterfaces(parts),
        gateway: /via (\S+)/.exec(text('route'))?.[1] ?? '',
        dns: [
          ...new Set(
            text('dns').match(/\b(?:\d{1,3}\.){3}\d{1,3}\b|\b[0-9a-f]*:[0-9a-f:]+\b/gi) ?? []
          )
        ],
        connections: num(lines(parts, 'est')[0]?.trim())
      }
    case 'storage':
      return { ...base, filesystems: parseFilesystems(parts), blockDevices: text('lsblk') }
    case 'logs':
      return {
        ...base,
        errors: text('errors'),
        kernel: text('kernel'),
        authFailures: lines(parts, 'auth')
      }
    case 'security': {
      const reboot = lines(parts, 'reboot')
      const sshd: Record<string, string> = {}
      for (const line of lines(parts, 'sshd')) {
        const [key, ...value] = line.trim().split(/\s+/)
        sshd[key.toLowerCase()] = value.join(' ')
      }
      return {
        ...base,
        ...parseUpdates(parts),
        fixRunning: lines(parts, 'fix')[0]?.trim() === 'yes',
        rebootRequired: reboot[0]?.trim() === 'yes',
        rebootPackages: reboot.slice(1).map((l) => l.trim()),
        firewall: text('ufw') || text('nft'),
        otherFirewall: text('otherfw').trim(),
        fail2ban: text('f2b'),
        sshd,
        logins: parseLogins(parts),
        shellUsers: lines(parts, 'users').map((l) => l.trim()),
        sudoers: [
          ...new Set(
            lines(parts, 'sudo')
              .flatMap((l) => l.split(','))
              .map((u) => u.trim())
              .filter(Boolean)
          )
        ]
      }
    }
    case 'docker':
      return {
        ...base,
        docker: {
          installed: parts.has('installed'),
          accessible: parts.has('access'),
          containers: parseContainers(parts)
        }
      }
  }
}

/* ---------- Aksi ---------- */

/** Path folder yang aman dipakai di skrip. */
export const SAFE_PATH = /^\/[\w@.+/ -]*$/

export function killScript(pid: number, force: boolean, sudoPassword: string | null): string {
  return `${rootPrelude(sudoPassword)}\nrun kill -${force ? 'KILL' : 'TERM'} ${pid} 2>&1; echo "@@code $?"\n`
}

export const CONTAINER_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/

export function containerScript(
  id: string,
  action: ContainerAction,
  sudoPassword: string | null
): string {
  const pick =
    'if docker ps >/dev/null 2>&1; then dk() { docker "$@"; }; else dk() { run docker "$@"; }; fi'
  const body =
    action === 'logs'
      ? `echo @@out\ndk logs --tail 200 --timestamps ${quote(id)} 2>&1`
      : `echo @@out\ndk ${action} ${quote(id)} 2>&1; echo "@@code $?"`
  return `${rootPrelude(sudoPassword)}\n${pick}\n${body}\n`
}
