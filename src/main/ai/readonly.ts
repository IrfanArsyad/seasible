/**
 * Pengenal perintah yang hanya membaca keadaan server (diagnosa). Perintah seperti ini boleh
 * dijalankan asisten tanpa menunggu persetujuan. Sengaja ketat: apa pun yang tidak dikenali,
 * memakai substitusi, atau menulis ke file dianggap bisa mengubah server.
 */

type Check = (args: string[]) => boolean

const any: Check = () => true
const none =
  (...bad: RegExp[]): Check =>
  (args) =>
    !args.some((a) => bad.some((re) => re.test(a)))
const first =
  (...ok: string[]): Check =>
  (args) =>
    ok.includes(args[0] ?? '')

const SYSTEMCTL_READ = [
  'status',
  'is-active',
  'is-enabled',
  'is-failed',
  'is-system-running',
  'list-units',
  'list-unit-files',
  'list-timers',
  'list-sockets',
  'list-dependencies',
  'show',
  'cat',
  'get-default'
]

const DOCKER_READ = [
  'ps',
  'logs',
  'inspect',
  'images',
  'version',
  'info',
  'top',
  'port',
  'events',
  'stats',
  'diff',
  'history'
]
const DOCKER_SUB: Record<string, string[]> = {
  container: ['ls', 'list', 'ps', 'inspect', 'logs', 'top', 'port', 'stats', 'diff'],
  image: ['ls', 'list', 'inspect', 'history'],
  network: ['ls', 'list', 'inspect'],
  volume: ['ls', 'list', 'inspect'],
  system: ['df', 'info', 'events'],
  compose: ['ps', 'ls', 'logs', 'config', 'images', 'top', 'version', 'port'],
  context: ['ls', 'show', 'inspect'],
  node: ['ls', 'inspect'],
  service: ['ls', 'ps', 'inspect', 'logs']
}

/** Lewati flag global (misalnya `docker --context x ps`, `docker compose -f a.yml ps`). */
function sub(args: string[], withValue: string[] = []): string[] {
  const out = [...args]
  while (out.length && out[0].startsWith('-')) {
    const flag = out.shift() ?? ''
    if (withValue.includes(flag) && !flag.includes('=')) out.shift()
  }
  return out
}

const docker: Check = (args) => {
  const rest = sub(args, ['--context', '-c', '-H', '--host', '--config', '-l', '--log-level'])
  const cmd = rest[0] ?? ''
  if (cmd === 'stats') return rest.includes('--no-stream')
  if (cmd === 'events') return rest.some((a) => a.startsWith('--until'))
  if (cmd === 'logs') return !rest.includes('-f') && !rest.includes('--follow')
  if (DOCKER_READ.includes(cmd)) return true
  const allowed = DOCKER_SUB[cmd]
  if (!allowed) return false
  const next = sub(rest.slice(1), [
    '-f',
    '--file',
    '-p',
    '--project-name',
    '--project-directory',
    '--env-file',
    '--profile'
  ])
  const action = next[0] ?? ''
  if (action === 'logs') return !next.includes('-f') && !next.includes('--follow')
  if (action === 'events') return false
  return allowed.includes(action)
}

const systemctl: Check = (args) => {
  const rest = args.filter((a) => !a.startsWith('-'))
  if (rest.length === 0)
    return args.every(
      (a) =>
        /^--(failed|no-pager|all|type=|state=|plain|no-legend|full)/.test(a) ||
        a === '-l' ||
        a === '-a'
    )
  return SYSTEMCTL_READ.includes(rest[0])
}

const curl: Check = (args) => {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    const key = arg.split('=')[0]
    if (key === '--output' || key === '-o') {
      const target = arg.includes('=') ? arg.split('=')[1] : args[++i]
      if (target !== '/dev/null') return false
      continue
    }
    if (
      /^--(request|data.*|form.*|upload-file|remote-name.*|config|cookie-jar|json|output-dir|dump-header|create-dirs)$/.test(
        key
      )
    )
      return false
    if (/^-[a-zA-Z]+$/.test(arg)) {
      if (/[XdFTOKcJD]/.test(arg.slice(1))) return false
      if (arg.includes('o')) {
        if (!arg.endsWith('o') || args[i + 1] !== '/dev/null') return false
        i++
      }
    }
  }
  return true
}

const wget: Check = (args) =>
  args.includes('--spider') ||
  args.some((a, i) => (a === '-O' || a === '-qO') && args[i + 1] === '-') ||
  args.some((a) => a === '-qO-' || a === '-O-')

const iptables: Check = (args) =>
  args.some(
    (a) => /^(-L|--list|-S|--list-rules)$/.test(a) || /^-[a-zA-Z]*[LS][a-zA-Z]*$/.test(a)
  ) &&
  !args.some((a) =>
    /^(-A|-D|-I|-R|-F|-Z|-N|-X|-P|-E|--append|--delete|--insert|--flush|--zero|--policy)$/.test(a)
  )

const COMMANDS: Record<string, Check> = {
  // Teks dan file
  cat: any,
  tac: any,
  head: any,
  tail: none(/^(-f|-F|--follow.*)$/),
  grep: any,
  egrep: any,
  fgrep: any,
  zgrep: any,
  zcat: any,
  rg: any,
  sort: none(/^(-o|--output.*)$/),
  uniq: (args) => args.filter((a) => !a.startsWith('-')).length <= 1,
  wc: any,
  cut: any,
  tr: any,
  column: any,
  nl: any,
  fold: any,
  jq: any,
  yq: none(/^(-i|--inplace)$/),
  diff: any,
  cmp: any,
  md5sum: any,
  sha256sum: any,
  base64: any,
  strings: any,
  awk: (args) => !args.some((a) => /system\s*\(|>|\|\s*"|getline/.test(a)),
  sed: (args) => {
    if (args.some((a) => /^(-i|--in-place)/.test(a) || /^-[a-zA-Z]*i/.test(a))) return false
    const at = args.indexOf('-e')
    const script = at >= 0 ? args[at + 1] : args.find((a) => !a.startsWith('-'))
    // Perintah w/W/e di skrip sed menulis file atau menjalankan perintah.
    return !/(^|[;{}\n\d$/]|\s)\s*[wWe](\s|$|;)/.test(script ?? '')
  },
  ls: any,
  cd: any,
  pwd: any,
  stat: any,
  file: any,
  readlink: any,
  realpath: any,
  basename: any,
  dirname: any,
  tree: none(/^-o$/),
  find: none(/^-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/),
  du: any,
  df: any,
  // Sistem dan proses
  free: any,
  uptime: any,
  uname: any,
  hostname: (args) => args.every((a) => a.startsWith('-') && !/^-(b|F|-file|-boot)/.test(a)),
  hostnamectl: (args) => args.length === 0 || args[0] === 'status',
  id: any,
  whoami: any,
  groups: any,
  w: any,
  who: any,
  last: any,
  lastb: any,
  lastlog: none(/^(-C|--clear|-S|--set)$/),
  ps: any,
  pgrep: any,
  pidof: any,
  pstree: any,
  top: (args) => args.some((a) => /^-[a-zA-Z]*b/.test(a)),
  lsof: any,
  vmstat: any,
  iostat: any,
  mpstat: any,
  pidstat: any,
  sar: none(/^-o$/),
  lscpu: any,
  lsmem: any,
  lspci: any,
  lsusb: any,
  nproc: any,
  lsblk: any,
  blkid: any,
  findmnt: any,
  mount: (args) => args.length === 0 || args.every((a) => a === '-l' || a.startsWith('-t')),
  swapon: (args) => args.every((a) => /^(--show|-s|--summary|--noheadings|--bytes)$/.test(a)),
  dmesg: none(/^(-c|-C|--clear|--read-clear|-n|--console-level|-D|-E)$/),
  journalctl: none(
    /^--(vacuum-.*|rotate|flush|sync|relinquish-var|smart-relinquish-var|setup-keys|update-catalog)$/,
    /^(-f|--follow)$/
  ),
  systemctl,
  service: (args) => args.length === 0 || args[1] === 'status' || args[0] === '--status-all',
  timedatectl: (args) =>
    args.length === 0 ||
    ['status', 'show', 'timesync-status', 'show-timesync', 'list-timezones'].includes(args[0]),
  loginctl: first(
    'list-sessions',
    'list-users',
    'show-session',
    'show-user',
    'session-status',
    'user-status'
  ),
  resolvectl: first('status', 'query', 'dns', 'domain', 'statistics'),
  sysctl: (args) =>
    !args.some((a) => /^(-w|--write|-p|--load|--system)$/.test(a) || a.includes('=')),
  getenforce: any,
  sestatus: any,
  ulimit: (args) => args.every((a) => a.startsWith('-') && !/\d/.test(a)),
  date: (args) => !args.some((a) => /^(-s|--set)/.test(a)),
  env: (args) => args.length === 0,
  printenv: any,
  echo: any,
  printf: any,
  test: any,
  '[': any,
  true: any,
  false: any,
  which: any,
  type: any,
  command: (args) => args[0] === '-v' || args[0] === '-V',
  getent: any,
  locale: any,
  crontab: (args) => args.includes('-l') && !args.some((a) => /^-[er]$/.test(a)),
  // Jaringan
  ss: none(/^(-K|--kill)$/),
  netstat: any,
  ip: (args) => {
    const rest = sub(args, ['-n', '-netns', '-f', '-family'])
    const words = rest.filter((a) => !a.startsWith('-'))
    return !words.some((w) =>
      [
        'add',
        'del',
        'delete',
        'set',
        'flush',
        'change',
        'replace',
        'append',
        'exec',
        'save',
        'restore'
      ].includes(w)
    )
  },
  ping: (args) => args.some((a) => /^-c$/.test(a) || /^-c\d+$/.test(a)),
  ping6: (args) => args.some((a) => /^-c$/.test(a) || /^-c\d+$/.test(a)),
  traceroute: any,
  tracepath: any,
  mtr: (args) => args.some((a) => /^(-r|--report|-w|--report-wide|-c)$/.test(a)),
  dig: any,
  nslookup: any,
  host: any,
  nc: (args) =>
    args.some((a) => /^-[a-zA-Z]*z/.test(a)) && !args.some((a) => /^-[a-zA-Z]*[le]/.test(a)),
  curl,
  wget,
  openssl: (args) =>
    ['s_client', 'x509', 'version', 'verify', 'crl', 'req'].includes(args[0] ?? '') &&
    !args.some((a) => /^-(out|keyout|new|newkey)$/.test(a)),
  iptables,
  ip6tables: iptables,
  'iptables-save': (args) => !args.some((a) => /^(-f|--file)$/.test(a)),
  nft: (args) => args[0] === 'list' || (args[0] === '-a' && args[1] === 'list'),
  ufw: (args) =>
    ['status', 'version', 'show'].includes(args[0] ?? '') ||
    (args[0] === 'app' && args[1] === 'list'),
  'firewall-cmd': (args) =>
    args.length > 0 &&
    args.every((a) => /^--(state|list-.*|get-.*|query-.*|info-.*|zone=.*|permanent)$/.test(a)),
  // Paket
  dpkg: (args) =>
    /^(-l|--list|-s|--status|-L|--listfiles|-S|--search|-p|--print-avail|--get-selections|--audit|-C|--print-architecture)$/.test(
      args[0] ?? ''
    ),
  'dpkg-query': any,
  'apt-cache': any,
  apt: first('list', 'show', 'policy', 'search', 'depends', 'rdepends', 'changelog'),
  'apt-mark': first('showhold', 'showmanual', 'showauto'),
  rpm: (args) =>
    args.some((a) => /^-q/.test(a)) &&
    !args.some((a) => /^(-e|-i|-U|-F|--erase|--install|--upgrade|--import)/.test(a)),
  dnf: first(
    'list',
    'info',
    'repolist',
    'search',
    'history',
    'check-update',
    'provides',
    'repoquery',
    'updateinfo'
  ),
  yum: first('list', 'info', 'repolist', 'search', 'history', 'check-update', 'provides'),
  snap: first('list', 'info', 'services', 'version', 'changes'),
  // Aplikasi dan layanan
  docker,
  podman: docker,
  'docker-compose': (args) => docker(['compose', ...args]),
  kubectl: (args) =>
    [
      'get',
      'describe',
      'logs',
      'top',
      'version',
      'cluster-info',
      'explain',
      'api-resources',
      'events',
      'auth'
    ].includes(sub(args, ['-n', '--namespace', '--context', '--kubeconfig'])[0] ?? '') &&
    !args.some((a) => /^(-f|--follow|-w|--watch)$/.test(a)),
  k3s: (args) => args[0] === 'kubectl' && COMMANDS.kubectl(args.slice(1)),
  helm: first('list', 'ls', 'status', 'history', 'get', 'version', 'show'),
  nginx: (args) =>
    args.length > 0 && args.every((a) => /^-(t|T|v|V|q)$/.test(a) || /^-[tTq]+$/.test(a)),
  apachectl: first('-t', '-S', '-M', 'configtest', '-v', '-V'),
  apache2ctl: first('-t', '-S', '-M', 'configtest', '-v', '-V'),
  httpd: first('-t', '-S', '-M', '-v', '-V'),
  'php-fpm': first('-t', '-v', '-i', '-m'),
  php: (args) =>
    args.length > 0 &&
    args.every(
      (a) =>
        /^(-v|-m|-i|--version|--ini|-r)$/.test(a) || /^(phpinfo\(\);|echo PHP_VERSION;)$/.test(a)
    ),
  node: (args) => args.length === 1 && /^(-v|--version)$/.test(args[0]),
  npm: (args) =>
    ['-v', '--version', 'ls', 'list', 'view', 'outdated'].includes(args[0] ?? '') ||
    (args[0] === 'config' && ['get', 'list', 'ls'].includes(args[1] ?? '')),
  pnpm: first('-v', '--version', 'ls', 'list'),
  yarn: first('-v', '--version'),
  python3: (args) => args.length === 1 && /^(-V|--version)$/.test(args[0]),
  python: (args) => args.length === 1 && /^(-V|--version)$/.test(args[0]),
  pip: first('list', 'show', 'freeze', '--version'),
  pip3: first('list', 'show', 'freeze', '--version'),
  java: (args) => args.length === 1 && /^(-version|--version)$/.test(args[0]),
  go: first('version', 'env'),
  composer: first('--version', '-V', 'show', 'diagnose'),
  pm2: first('list', 'ls', 'status', 'describe', 'show', 'info', 'jlist', 'prettylist', 'env'),
  supervisorctl: first('status', 'avail'),
  certbot: first('certificates', '--version'),
  git: (args) => {
    const rest = sub(args, ['-C', '-c'])
    const [cmd = '', ...more] = rest
    const positional = more.filter((a) => !a.startsWith('-'))
    if (
      ['status', 'log', 'show', 'diff', 'rev-parse', 'describe', 'shortlog', 'ls-files'].includes(
        cmd
      )
    )
      return true
    if (cmd === 'branch' || cmd === 'tag')
      return positional.length === 0 && !more.some((a) => /^-[a-zA-Z]*[dDmMfc]/.test(a))
    if (cmd === 'remote') return more.length === 0 || more[0] === '-v' || more[0] === 'show'
    if (cmd === 'config') return more.some((a) => /^(--get.*|--list|-l)$/.test(a))
    return false
  },
  'redis-cli': (args) => {
    const rest = sub(args, ['-h', '-p', '-n', '-a', '--user', '--pass', '-u'])
    const cmd = (rest[0] ?? '').toLowerCase()
    const next = (rest[1] ?? '').toLowerCase()
    if (['ping', 'info', 'dbsize', 'lastsave', 'time'].includes(cmd)) return true
    if (cmd === 'config') return next === 'get'
    if (cmd === 'client') return next === 'list' || next === 'info'
    if (cmd === 'memory') return ['stats', 'usage', 'doctor'].includes(next)
    if (cmd === 'slowlog') return next === 'get' || next === 'len'
    return false
  },
  pg_lsclusters: any,
  pg_isready: any,
  mysqladmin: first('status', 'version', 'ping', 'processlist', 'variables', 'extended-status'),
  zabbix_agent2: first('-V', '--version', '-t', '-p'),
  'fail2ban-client': (args) =>
    ['status', 'ping', 'version', '-V', 'get', 'banned'].includes(args[0] ?? ''),
  sleep: (args) => args.length === 1 && Number(args[0]) <= 10
}

/** Pecah satu baris perintah menjadi kata, menghormati kutip tunggal dan ganda. */
function words(segment: string): string[] | null {
  const out: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  let started = false
  for (let i = 0; i < segment.length; i++) {
    const c = segment[i]
    if (quote) {
      if (c === quote) quote = null
      else if (c === '\\' && quote === '"' && i + 1 < segment.length) current += segment[++i]
      else current += c
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      started = true
    } else if (c === '\\' && i + 1 < segment.length) {
      current += segment[++i]
      started = true
    } else if (/\s/.test(c)) {
      if (started) out.push(current)
      current = ''
      started = false
    } else {
      current += c
      started = true
    }
  }
  if (quote) return null
  if (started) out.push(current)
  return out
}

/** Pisahkan perintah di `|`, `||`, `&&`, `;`, dan baris baru di luar kutipan. */
function segments(command: string): string[] | null {
  const parts: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  for (let i = 0; i < command.length; i++) {
    const c = command[i]
    if (quote) {
      current += c
      if (c === '\\' && quote === '"') current += command[++i] ?? ''
      else if (c === quote) quote = null
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      current += c
    } else if (c === '\\') {
      current += c + (command[++i] ?? '')
    } else if (c === '|' || c === ';' || c === '\n' || c === '&') {
      // `&` tunggal menjalankan perintah di belakang layar; `2>&1` sudah dibuang sebelumnya.
      if (c === '&' && command[i + 1] !== '&') return null
      if ((c === '|' || c === '&') && command[i + 1] === c) i++
      parts.push(current)
      current = ''
    } else {
      current += c
    }
  }
  if (quote) return null
  parts.push(current)
  return parts.map((p) => p.trim()).filter(Boolean)
}

/** Buang pengalihan yang aman: ke /dev/null dan penggabungan stderr. */
function stripSafeRedirects(command: string): string {
  return command
    .replace(/\s\d?>&\d\b/g, ' ')
    .replace(/\s(\d|&)?>>?\s*\/dev\/null\b/g, ' ')
    .replace(/\s\d?<\s*\/dev\/null\b/g, ' ')
}

/** True bila perintah hanya membaca keadaan server, sehingga aman dijalankan tanpa izin. */
export function isReadOnlyCommand(command: string): boolean {
  const text = stripSafeRedirects(` ${command.replace(/\r/g, '')} `).trim()
  if (!text || text.length > 4000) return false
  // Substitusi perintah, proses, dan pengalihan ke file bisa melakukan apa saja.
  if (/`|\$\(|<\(|>\(|>|<<|\beval\b|\bexec\b|\bsource\b|^\.\s/.test(text)) return false
  const parts = segments(text)
  if (!parts?.length) return false
  for (const part of parts) {
    let argv = words(part)
    if (!argv?.length) return false
    // Variabel lingkungan di depan, misalnya `LC_ALL=C df -h`.
    while (argv.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(argv[0])) argv = argv.slice(1)
    // `sudo` polos atau `sudo -n` saja; `sudo -u x` dan sejenisnya ditolak.
    while (argv[0] === 'sudo') {
      argv = argv.slice(1)
      while (argv[0] === '-n' || argv[0] === '-E') argv = argv.slice(1)
      if (argv[0]?.startsWith('-')) return false
    }
    // `timeout 5 cmd` dan `nice cmd` tidak mengubah sifat perintahnya.
    if (argv[0] === 'timeout') argv = argv.slice(argv[1]?.startsWith('-') ? 3 : 2)
    if (argv[0] === 'nice' || argv[0] === 'ionice') argv = argv.slice(1)
    const name = (argv[0] ?? '').split('/').pop() ?? ''
    if (!name) return false
    const check =
      COMMANDS[
        /^php-fpm[\d.]*$/.test(name)
          ? 'php-fpm'
          : /^php[\d.]+$/.test(name)
            ? 'php'
            : /^python3\.\d+$/.test(name)
              ? 'python3'
              : name
      ]
    if (!check || !check(argv.slice(1))) return false
  }
  return true
}
