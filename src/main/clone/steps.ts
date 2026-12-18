import { ETC_EXCLUDES, type ScanDetails } from './scan'
import { sq } from './remote'

/**
 * Perintah shell untuk tiap langkah clone. Semua dijalankan sebagai root lewat `rootShell`.
 * Perintah sumber hanya membaca; perintah tujuan menulis ke server baru.
 */

const GZIP = '(command -v pigz >/dev/null 2>&1 && pigz -1 || gzip -1)'
const GUNZIP = '(command -v pigz >/dev/null 2>&1 && pigz -dc || gzip -dc)'

/** File yang tidak pernah ikut di folder home: cache dan kunci akses (digabung terpisah). */
export const HOME_EXCLUDES = [
  '*/.ssh/authorized_keys',
  '*/.cache',
  '*/.local/share/Trash',
  '*/.npm/_cacache',
  '*/.vscode-server',
  '*/.cursor-server',
  '*/snap/*/common/.cache'
]

/**
 * Tar dari server sumber, dikompresi. Kode keluar tar dicetak di stderr (`@@tar N`): 1 berarti
 * ada file yang berubah saat dibaca, yang wajar di server yang sedang berjalan.
 */
export function tarSource(
  paths: string[],
  excludes: string[] = [],
  base = '/',
  numeric = false
): string {
  const rel = paths.map((p) => sq(p.replace(/^\/+/, '') || '.'))
  const ex = excludes.map((e) => `--exclude=${sq(e)}`).join(' ')
  const num = numeric ? ' --numeric-owner' : ''
  return [
    `cd ${sq(base)} || exit 1`,
    `( tar -cpf - --ignore-failed-read --warning=no-file-changed --warning=no-file-removed --warning=no-file-ignored --acls --xattrs${num} ${ex} ${rel.join(' ')}; echo "@@tar $?" >&2 ) | ${GZIP}`
  ].join('\n')
}

/**
 * Ekstrak di server tujuan. Pemilik file dipetakan lewat nama user (user dibuat lebih dulu
 * dengan UID yang sama bila bisa). `skipExisting` tidak menimpa file yang sudah ada.
 * `exact`: UID angka apa adanya dan folder yang sudah ada ikut diberi pemilik/izin dari sumber
 * (untuk volume Docker, yang isinya dipakai container dengan UID-nya sendiri).
 */
export function tarTarget(base = '/', skipExisting = false, exact = false): string {
  const mode = exact
    ? '--numeric-owner --overwrite-dir'
    : skipExisting
      ? '--skip-old-files'
      : '--no-overwrite-dir'
  return [
    `mkdir -p ${sq(base)} && cd ${sq(base)} || exit 1`,
    `${GUNZIP} | tar -xpf - --acls --xattrs --keep-directory-symlink ${mode}`,
    'echo "@@untar $?" >&2'
  ].join('\n')
}

export const REPO_PATHS = [
  '/etc/apt/sources.list.d',
  '/etc/apt/keyrings',
  '/etc/apt/trusted.gpg.d',
  '/etc/apt/preferences.d',
  '/etc/apt/auth.conf.d',
  '/usr/share/keyrings'
]

export const SERVICE_PATHS = [
  '/etc/systemd/system',
  '/var/spool/cron/crontabs',
  '/etc/cron.d',
  '/etc/cron.daily',
  '/etc/cron.hourly',
  '/etc/cron.weekly',
  '/etc/cron.monthly'
]

export const SERVICE_EXCLUDES = [
  'etc/systemd/system/*.wants/ssh*',
  'etc/systemd/system/sshd.service',
  'etc/systemd/system/*.wants/cloud-*',
  'etc/systemd/system/cloud-*',
  'etc/systemd/system/*.wants/snap-*',
  'etc/systemd/system/snap-*',
  'etc/systemd/system/snap.*',
  'etc/systemd/system/*.wants/snap.*',
  'etc/systemd/system/dbus-org.*',
  'etc/systemd/system/getty*',
  'etc/systemd/system/*.wants/getty*',
  'etc/systemd/system/*.wants/systemd-networkd*',
  'etc/systemd/system/*.wants/networkd-*',
  'etc/systemd/system/*.wants/systemd-resolved*',
  'etc/systemd/system/*.wants/open-vm-tools*',
  'etc/systemd/system/*.wants/qemu-guest*',
  'etc/systemd/system/*.wants/hv-*'
]

export function configPaths(details: ScanDetails): string[] {
  return [
    ...details.etcDirs.map((d) => `/etc/${d}`),
    ...details.conffiles.filter((f) => !SERVICE_PATHS.some((p) => f === p || f.startsWith(p + '/')))
  ]
}

export const CONFIG_EXCLUDES = [...ETC_EXCLUDES, ...SERVICE_EXCLUDES]

/** IPv6 aktif atau tidak di server lama. */
export const IPV6_SOURCE =
  'if [ -d /proc/sys/net/ipv6 ] && [ "$(cat /proc/sys/net/ipv6/conf/all/disable_ipv6 2>/dev/null)" != 1 ]; then echo @@ipv6on; else echo @@ipv6off; fi'

/**
 * Aktifkan IPv6 di server baru seperti di server lama: hapus `ipv6.disable=1` dari GRUB (berlaku
 * setelah reboot, ditandai `@@reboot`) dan matikan `disable_ipv6 = 1` di sysctl. Semua file
 * yang diubah dibackup.
 */
export const IPV6_ENABLE_TARGET = String.raw`if [ -d /proc/sys/net/ipv6 ] && [ "$(cat /proc/sys/net/ipv6/conf/all/disable_ipv6)" != 1 ]; then echo "IPv6 sudah aktif"; exit 0; fi
TS=$(date +%Y%m%d-%H%M%S); NEED=0
for f in /etc/default/grub /etc/default/grub.d/*.cfg; do
  [ -f "$f" ] && grep -q "ipv6.disable=1" "$f" || continue
  cp -a "$f" "/root/$(basename "$f").bak-$TS"
  sed -i -E "s/[[:space:]]*ipv6\.disable=1//g" "$f" && NEED=1 && echo "ipv6.disable=1 dihapus dari $f"
done
for f in /etc/sysctl.conf /etc/sysctl.d/*.conf; do
  [ -f "$f" ] && grep -qE "^[^#]*disable_ipv6[[:space:]]*=[[:space:]]*1" "$f" || continue
  cp -a "$f" "/root/$(basename "$f").bak-$TS"
  sed -i -E "s/^([^#]*disable_ipv6[[:space:]]*=[[:space:]]*1)/# \1/" "$f" && echo "disable_ipv6 dimatikan di $f"
done
[ -d /proc/sys/net/ipv6 ] && sysctl -w net.ipv6.conf.all.disable_ipv6=0 net.ipv6.conf.default.disable_ipv6=0 >/dev/null 2>&1
if [ "$NEED" = 1 ]; then
  update-grub >/dev/null 2>&1 || grub2-mkconfig -o /boot/grub2/grub.cfg >/dev/null 2>&1
  echo "@@reboot"
fi
exit 0`

export function systemScript(timezone: string, swapBytes: number): string {
  const tz = /^[A-Za-z0-9_+\-/]+$/.test(timezone) ? timezone : ''
  const mb = Math.min(Math.round(swapBytes / 1024 ** 2), 64 * 1024)
  return [
    tz
      ? `timedatectl set-timezone ${sq(tz)} 2>/dev/null || ln -sf ${sq(`/usr/share/zoneinfo/${tz}`)} /etc/localtime; echo "zona waktu: ${tz}"`
      : '',
    mb > 0
      ? [
          `if [ -z "$(swapon --noheadings 2>/dev/null)" ]; then`,
          `  fallocate -l ${mb}M /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=${mb} status=none`,
          '  chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile',
          "  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab",
          `  echo "swapfile ${mb} MB dibuat"`,
          'else echo "swap sudah ada, dilewati"; fi'
        ].join('\n')
      : ''
  ]
    .filter(Boolean)
    .join('\n')
}

/** Pasang paket; paket yang tidak tersedia di server baru dilewati dan dilaporkan (`@@skip`). */
export function packagesScript(packages: string[]): string {
  const safe = packages.filter((p) => /^[a-z0-9][a-z0-9+.\-:]*$/.test(p))
  return [
    'apt-get update -q 2>&1 | tail -n 20',
    `L=${sq(' ' + safe.join(' ') + ' ')}`,
    'OPTS="-y -q -o Dpkg::Options::=--force-confold -o Dpkg::Options::=--force-confdef --no-install-recommends"',
    'for i in 1 2 3 4 5 6; do',
    '  out=$(apt-get install $OPTS $L 2>&1); code=$?',
    '  [ $code = 0 ] && break',
    `  bad=$(printf '%s\\n' "$out" | sed -n "s/^E: Unable to locate package \\(.*\\)$/\\1/p; s/^E: Package '\\(.*\\)' has no installation candidate$/\\1/p; s/^E: Couldn't find any package by .* '\\(.*\\)'$/\\1/p; s/^E: Version '.*' for '\\(.*\\)' was not found$/\\1/p")`,
    '  [ -z "$bad" ] && break',
    '  for b in $bad; do L=$(printf "%s" "$L" | sed "s/ $b / /"); echo "@@skip $b"; done',
    'done',
    `printf '%s\\n' "$out" | tail -n 25`,
    'echo "@@code $code"'
  ].join('\n')
}

export function snapsScript(snaps: string[]): string {
  const safe = snaps.filter((s) => /^[a-z0-9][a-z0-9-]*$/.test(s))
  return [
    'command -v snap >/dev/null 2>&1 || apt-get install -y -q snapd >/dev/null 2>&1',
    `for s in ${safe.join(' ')}; do`,
    '  snap list "$s" >/dev/null 2>&1 && { echo "$s sudah ada"; continue; }',
    '  snap install "$s" >/dev/null 2>&1 || snap install --classic "$s" >/dev/null 2>&1 && echo "$s terpasang" || echo "@@skip $s"',
    'done'
  ].join('\n')
}

/**
 * Sumber: data user dalam baris bertab. U = user, K = SSH key, S = file sudoers (base64).
 * Hash password ikut supaya login dengan password tetap sama; tidak pernah dicetak ke log.
 */
export const USERS_SOURCE = String.raw`
awk -F: '$3>=1000 && $3<60000 {print $1"\t"$3"\t"$4"\t"$6"\t"$7}' /etc/passwd | while IFS='	' read -r name uid gid home shell; do
  gname=$(getent group "$gid" | cut -d: -f1)
  hash=$(getent shadow "$name" | cut -d: -f2)
  groups=$(id -nG "$name" 2>/dev/null | tr ' ' ',')
  printf 'U\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$name" "$uid" "$gname" "$gid" "$home" "$shell" "$hash" "$groups"
done
for h in /root $(awk -F: '$3>=1000 && $3<60000 {print $6}' /etc/passwd); do
  [ -f "$h/.ssh/authorized_keys" ] || continue
  grep -v '^\s*#' "$h/.ssh/authorized_keys" | grep -v '^\s*$' | while IFS= read -r key; do printf 'K\t%s\t%s\n' "$h" "$key"; done
done
for f in /etc/sudoers.d/*; do
  [ -f "$f" ] || continue
  case "$(basename "$f")" in README|*~|*.*) continue ;; esac
  printf 'S\t%s\t%s\n' "$(basename "$f")" "$(base64 -w0 "$f")"
done
`

/**
 * Tujuan: buat user yang belum ada (UID sama bila bebas), gabungkan SSH key, pasang sudoers baru.
 * User yang sudah ada di server baru tidak diubah sama sekali (password, group, home), termasuk
 * user login server baru. User login server lama tidak dibuat bila server baru login dengan user
 * lain: miliknya dialihkan ke user login server baru (lihat `loginMapScript`). File sudoers yang
 * sudah ada tidak ditimpa; bila akses sudo user login tetap berkurang, backup dipulihkan.
 */
export function usersTarget(loginUser: string, sourceLogin = ''): string {
  const skip =
    loginUser !== 'root' && sourceLogin && sourceLogin !== 'root' && sourceLogin !== loginUser
      ? sourceLogin
      : ''
  return String.raw`
LOGIN=${sq(loginUser)}
SKIP=${sq(skip)}
BK=$(mktemp -d)
cp -a /etc/sudoers.d "$BK/" 2>/dev/null
SUDO_BEFORE=$(sudo -l -U "$LOGIN" -n 2>/dev/null | grep -c 'NOPASSWD')
while IFS='	' read -r kind a b c d e f g h; do
  case "$kind" in
  U)
    name=$a; uid=$b; gname=$c; gid=$d; home=$e; shell=$f; hash=$g; groups=$h
    if [ -n "$SKIP" ] && [ "$name" = "$SKIP" ]; then
      echo "user login server lama $name tidak dibuat; miliknya dialihkan ke $LOGIN"
      continue
    fi
    if id "$name" >/dev/null 2>&1; then
      echo "user $name sudah ada di server baru, tidak diubah"
      continue
    fi
    [ -n "$gname" ] || gname=$name
    if ! getent group "$gname" >/dev/null; then
      if getent group "$gid" >/dev/null; then groupadd "$gname"; else groupadd -g "$gid" "$gname"; fi
    fi
    [ -x "$shell" ] || shell=/bin/bash
    if getent passwd "$uid" >/dev/null; then useradd -M -d "$home" -s "$shell" -g "$gname" "$name"
    else useradd -M -u "$uid" -d "$home" -s "$shell" -g "$gname" "$name"; fi || { echo "@@skip user $name gagal dibuat"; continue; }
    echo "user $name dibuat"
    [ -n "$hash" ] && usermod -p "$hash" "$name"
    for gr in $(echo "$groups" | tr ',' ' '); do
      [ "$gr" = "$gname" ] && continue
      getent group "$gr" >/dev/null && usermod -aG "$gr" "$name"
    done
    if [ ! -d "$home" ]; then mkdir -p "$home"; cp -rT /etc/skel "$home" 2>/dev/null; chown -R "$name:$gname" "$home"; chmod 750 "$home"; fi
    ;;
  K)
    home=$a; key=$b
    [ -d "$home" ] || continue
    owner=$(stat -c %U "$home"); grp=$(stat -c %G "$home")
    # Hanya home user yang baru dibuat atau milik user lain; home user login server baru tidak diubah.
    [ "$owner" = "$LOGIN" ] && continue
    mkdir -p "$home/.ssh"; touch "$home/.ssh/authorized_keys"
    grep -qxF "$key" "$home/.ssh/authorized_keys" || { printf '%s
' "$key" >> "$home/.ssh/authorized_keys"; echo "SSH key ditambahkan di $home"; }
    chown -R "$owner:$grp" "$home/.ssh"; chmod 700 "$home/.ssh"; chmod 600 "$home/.ssh/authorized_keys"
    ;;
  S)
    file=$a
    if [ -e "/etc/sudoers.d/$file" ]; then echo "sudoers $file sudah ada di server baru, tidak ditimpa"; continue; fi
    tmp=$(mktemp)
    printf '%s' "$b" | base64 -d > "$tmp" 2>/dev/null
    if visudo -cf "$tmp" >/dev/null 2>&1; then install -m 440 -o root -g root "$tmp" "/etc/sudoers.d/$file"; echo "sudoers $file dipasang"
    else echo "@@skip sudoers $file (tidak valid)"; fi
    rm -f "$tmp"
    ;;
  esac
done
# Pengaman: akses sudo user login server baru tidak boleh berkurang.
SUDO_AFTER=$(sudo -l -U "$LOGIN" -n 2>/dev/null | grep -c 'NOPASSWD')
if [ "$LOGIN" != root ] && { [ "$SUDO_AFTER" -lt "$SUDO_BEFORE" ] || ! visudo -c >/dev/null 2>&1; }; then
  rm -rf /etc/sudoers.d && cp -a "$BK/sudoers.d" /etc/sudoers.d
  echo "@@fail sudoers dipulihkan karena akses sudo $LOGIN berkurang"
fi
rm -rf "$BK"
echo "@@code 0"
`
}

/**
 * Alihkan milik user login server lama ke user login server baru: file di folder yang disalin,
 * crontab (digabung), dan unit systemd dengan User=/Group=. Tidak dijalankan bila user lama
 * ternyata ada di server baru.
 */
export function loginMapScript(
  from: { name: string; uid: number; gid: number },
  to: string,
  paths: string[],
  groups: string[] = []
): string {
  return [
    loginFilesScript(from, to, paths),
    loginGroupsScript(to, groups),
    'C=/var/spool/cron/crontabs',
    'if [ -f "$C/$SRC" ]; then',
    `  { crontab -u "$DST" -l 2>/dev/null; grep -v '^#' "$C/$SRC"; } | awk 'NF && !seen[$0]++' | crontab -u "$DST" - && rm -f "$C/$SRC" && echo "cron $SRC digabung ke crontab $DST"`,
    'fi',
    'for u in /etc/systemd/system/*.service; do',
    '  [ -f "$u" ] || continue',
    '  if grep -qE "^(User|Group)=$SRC$" "$u"; then',
    '    sed -i -E "s/^User=$SRC$/User=$DST/; s/^Group=$SRC$/Group=$G/" "$u" && echo "$(basename "$u") sekarang berjalan sebagai $DST"',
    '  fi',
    'done',
    'command -v systemctl >/dev/null 2>&1 && systemctl daemon-reload 2>/dev/null',
    'exit 0'
  ].join('\n')
}

/**
 * File milik user lama di `paths` dialihkan ke user baru. UID lama sering juga dipakai container
 * (misalnya `user: "1000:1000"` di compose, yang di server lama kebetulan sama dengan user login),
 * jadi UID itu tetap diberi akses lewat ACL, termasuk ACL bawaan folder supaya file baru dari
 * container bisa diubah user baru dan sebaliknya. Hanya bila UID lama tidak dipakai user lain.
 */
export function loginFilesScript(
  from: { name: string; uid: number; gid: number },
  to: string,
  paths: string[]
): string {
  const list = paths.map(sq).join(' ')
  return [
    `SRC=${sq(from.name)}; DST=${sq(to)}; SUID=${from.uid}; SGID=${from.gid}`,
    'if id "$SRC" >/dev/null 2>&1; then echo "user $SRC ada di server baru, tidak dialihkan"; exit 0; fi',
    'G=$(id -gn "$DST")',
    'OWNER=$(getent passwd "$SUID" | cut -d: -f1)',
    'if [ -z "$OWNER" ] && ! command -v setfacl >/dev/null 2>&1; then',
    '  { apt-get install -y -q acl || dnf install -y -q acl || yum install -y -q acl; } >/dev/null 2>&1',
    'fi',
    'ACL=0; command -v setfacl >/dev/null 2>&1 && ACL=1',
    `for p in ${list}; do`,
    '  [ -e "$p" ] || continue',
    '  if [ -z "$OWNER" ]; then',
    '    if [ $ACL = 1 ]; then',
    '      find "$p" -xdev -uid "$SUID" ! -type l -exec setfacl -m "u:$SUID:rwX" {} + 2>/dev/null',
    '      find "$p" -xdev -uid "$SUID" -type d -exec setfacl -m "d:u:$SUID:rwX,d:u:$DST:rwX" {} + 2>/dev/null',
    '    fi',
    '    find "$p" -xdev -uid "$SUID" -exec chown -h "$DST:$G" {} + 2>/dev/null',
    '  elif [ "$OWNER" != "$DST" ]; then echo "@@skip UID $SUID di server baru dipakai $OWNER; file milik $SRC di $p tidak dialihkan otomatis"; fi',
    '  getent group "$SGID" >/dev/null || find "$p" -xdev -gid "$SGID" -exec chgrp -h "$G" {} + 2>/dev/null',
    'done',
    'echo "file milik $SRC di folder yang disalin sekarang milik $DST"',
    '[ -z "$OWNER" ] && [ $ACL = 1 ] && echo "UID $SUID (dipakai container seperti di server lama) tetap bisa menulis lewat ACL"',
    '[ -z "$OWNER" ] && [ $ACL = 0 ] && echo "@@skip setfacl tidak ada: container yang berjalan dengan UID $SUID mungkin tidak bisa menulis ke folder project"',
    'true'
  ].join('\n')
}

/** User baru ikut masuk grup tambahan user lama yang ada di server baru (docker, adm, ...). */
export function loginGroupsScript(to: string, groups: string[]): string {
  if (!groups.length) return ''
  return [
    `for g in ${groups.map(sq).join(' ')}; do`,
    '  getent group "$g" >/dev/null || continue',
    `  id -nG ${sq(to)} | tr ' ' '\\n' | grep -qxF "$g" && continue`,
    `  usermod -aG "$g" ${sq(to)} && echo "${to} masuk grup $g seperti user lama"`,
    'done'
  ].join('\n')
}

/** Grup tambahan user di server lama (tanpa grup utamanya sendiri). */
export const userGroupsSource = (name: string): string =>
  `id -nG ${sq(name)} 2>/dev/null | tr ' ' '\\n' | grep -vxF ${sq(name)}`

/** Port PostgreSQL cluster yang sedang online. */
const PG_PORT = `PORT=$(pg_lsclusters -h 2>/dev/null | awk '$4=="online"{print $3; exit}'); PORT=\${PORT:-5432}`

export const PG_SOURCE = `${PG_PORT}\nrunuser -u postgres -- pg_dumpall --clean --if-exists -p "$PORT" | ${GZIP}`

/**
 * Pastikan PostgreSQL di server baru punya cluster dan menyala. Paket yang sudah terpasang tanpa
 * cluster (misalnya image container) dibuatkan cluster; tanpa systemd cluster dinyalakan langsung.
 */
export const PG_PREPARE = [
  'if ! command -v psql >/dev/null 2>&1; then apt-get install -y -q postgresql 2>&1 | tail -n 5; fi',
  'if command -v pg_lsclusters >/dev/null 2>&1 && [ -z "$(pg_lsclusters -h 2>/dev/null)" ]; then',
  '  V=$(ls /usr/lib/postgresql 2>/dev/null | sort -n | tail -n 1)',
  '  [ -n "$V" ] && pg_createcluster "$V" main 2>&1 | tail -n 3',
  'fi',
  'systemctl restart postgresql 2>&1 || true',
  'pg_lsclusters -h 2>/dev/null | while read -r v c p s rest; do',
  '  case "$s" in online*) ;; *) pg_ctlcluster "$v" "$c" start 2>&1 | tail -n 3 ;; esac',
  'done',
  'sleep 2',
  'pg_lsclusters 2>/dev/null'
].join('\n')

/** Dump tidak dipulihkan bila server tidak bisa dihubungi; stdin tetap dihabiskan supaya sumber tidak putus. */
const noDb = (check: string, name: string): string =>
  `if ! ${check} >/dev/null 2>&1; then echo "@@nodb ${name} di server baru tidak berjalan atau tidak bisa dihubungi."; cat >/dev/null; exit 0; fi`

export const PG_TARGET = [
  PG_PORT,
  noDb(`runuser -u postgres -- psql -X -p "$PORT" -d postgres -Atc 'select 1'`, 'PostgreSQL'),
  `${GUNZIP} | runuser -u postgres -- psql -X -q -p "$PORT" -d postgres 2>&1 >/dev/null | grep -iE '^(psql:.*)?(error|fatal)' | grep -vE 'already exists|current user cannot be dropped|cannot drop the currently open database' | head -n 40`,
  'echo "@@code 0"'
].join('\n')

const MYSQL_SKIP_USERS =
  "user not in ('root','mysql.sys','mysql.session','mysql.infoschema','mariadb.sys','debian-sys-maint','') and user not like 'mysql.%'"
const MYSQL_SYSTEM_DBS = "('mysql','information_schema','performance_schema','sys')"

/** Isi dump MySQL: user, grant, lalu semua database aplikasi. `$M` dan `$D` sudah diisi. */
const MYSQL_DUMP = [
  '{',
  `  { echo 'SET SESSION print_identified_with_as_hex=1;'; $M -N -B -e "select concat('SHOW CREATE USER ', quote(user), '@', quote(host), ';') from mysql.user where ${MYSQL_SKIP_USERS}"; } | $M -N -B --force 2>/dev/null | sed 's/^CREATE USER /CREATE USER IF NOT EXISTS /; s/$/;/'`,
  `  $M -N -B -e "select concat('SHOW GRANTS FOR ', quote(user), '@', quote(host), ';') from mysql.user where ${MYSQL_SKIP_USERS}" | $M -N -B --force 2>/dev/null | sed 's/$/;/'`,
  `  DBS=$($M -N -B -e "select schema_name from information_schema.schemata where schema_name not in ${MYSQL_SYSTEM_DBS}")`,
  '  [ -n "$DBS" ] && $D --single-transaction --quick --routines --triggers --events --databases $DBS',
  '  echo "FLUSH PRIVILEGES;"',
  '}'
].join('\n')

export const MYSQL_SOURCE = [
  'M=$(command -v mariadb || command -v mysql); D=$(command -v mariadb-dump || command -v mysqldump)',
  `${MYSQL_DUMP} | ${GZIP}`
].join('\n')

/**
 * Dump database yang berjalan di container server lama, lewat docker exec (hanya membaca).
 * Kredensial diambil dari variabel lingkungan container itu sendiri.
 */
export function containerDumpSource(c: { name: string; engine: 'postgresql' | 'mysql' }): string {
  const inner =
    c.engine === 'postgresql'
      ? [
          'U="${POSTGRES_USER:-postgres}"',
          'export PGPASSWORD="${POSTGRES_PASSWORD:-$PGPASSWORD}"',
          'pg_dumpall --clean --if-exists -U "$U"'
        ].join('\n')
      : [
          'export MYSQL_PWD="${MYSQL_ROOT_PASSWORD:-${MARIADB_ROOT_PASSWORD:-}}"',
          'M="$(command -v mariadb || command -v mysql) -uroot"; D="$(command -v mariadb-dump || command -v mysqldump) -uroot"',
          MYSQL_DUMP
        ].join('\n')
  return `docker exec -i ${sq(c.name)} sh -c ${sq(inner)} | ${GZIP}`
}

export const MYSQL_PREPARE = [
  'if ! command -v mysql >/dev/null 2>&1 && ! command -v mariadb >/dev/null 2>&1; then apt-get install -y -q mariadb-server 2>&1 | tail -n 5; fi',
  '(systemctl restart mariadb || systemctl restart mysql) >/dev/null 2>&1 || (service mariadb start || service mysql start) 2>&1 | tail -n 3 || true',
  'sleep 2'
].join('\n')

export const MYSQL_TARGET = [
  'M=$(command -v mariadb || command -v mysql)',
  noDb(`$M -e 'select 1'`, 'MySQL/MariaDB'),
  `${GUNZIP} | $M --force 2>&1 | grep -v 'already exists' | head -n 40`,
  'echo "@@code 0"'
].join('\n')

export const DOCKER_INSTALL = [
  'if ! command -v docker >/dev/null 2>&1; then',
  '  apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-compose-plugin >/dev/null 2>&1 ||',
  '  apt-get install -y -q docker.io docker-compose-v2 >/dev/null 2>&1 ||',
  '  apt-get install -y -q docker.io docker-compose >/dev/null 2>&1 ||',
  '  (curl -fsSL https://get.docker.com | sh) 2>&1 | tail -n 5',
  'fi',
  'systemctl enable --now docker 2>&1 | tail -n 2',
  'docker --version'
].join('\n')

/** Label tiap volume di server sumber (supaya docker compose mengenali volumenya). */
export function volumeLabelsSource(volumes: string[]): string {
  return volumes
    .map(
      (v) =>
        `printf '%s\\t%s\\n' ${sq(v)} "$(docker volume inspect -f '{{range $k, $v := .Labels}}{{$k}}={{$v}};{{end}}' ${sq(v)} 2>/dev/null)"`
    )
    .join('\n')
}

export function volumesCreateTarget(volumes: { name: string; labels: string[] }[]): string {
  return volumes
    .map((v) => {
      const labels = v.labels
        .filter((l) => /^[\w.-]+=[^'\n]*$/.test(l))
        .map((l) => `--label ${sq(l)}`)
        .join(' ')
      return `docker volume inspect ${sq(v.name)} >/dev/null 2>&1 || docker volume create ${labels} ${sq(v.name)} >/dev/null`
    })
    .join('\n')
}

/** Tar volume di sumber; bila diminta, container dihentikan dulu dan selalu dinyalakan lagi. */
export function volumesSource(volumes: string[], stop: boolean): string {
  const paths = volumes.map((v) => `${v}/_data`)
  return [
    'ROOT=$(docker info -f "{{.DockerRootDir}}" 2>/dev/null); ROOT=${ROOT:-/var/lib/docker}',
    stop
      ? [
          'IDS=$(docker ps -q)',
          `trap '[ -n "$IDS" ] && docker start $IDS >/dev/null 2>&1' EXIT HUP INT TERM`,
          '[ -n "$IDS" ] && docker stop -t 30 $IDS >/dev/null 2>&1'
        ].join('\n')
      : '',
    tarSource(paths, [], '$ROOT/volumes', true).replace(`cd '$ROOT/volumes'`, 'cd "$ROOT/volumes"')
  ]
    .filter(Boolean)
    .join('\n')
}

export function volumesTarget(): string {
  return [
    'ROOT=$(docker info -f "{{.DockerRootDir}}" 2>/dev/null); ROOT=${ROOT:-/var/lib/docker}',
    tarTarget('$ROOT/volumes', false, true).replace(/'\$ROOT\/volumes'/g, '"$ROOT/volumes"')
  ].join('\n')
}

/**
 * docker compose up per project. Service di `skip` (database yang dipindah ke bawaan) tidak
 * dijalankan; service lain dinyalakan dengan --no-deps supaya service itu tidak ikut naik.
 */
export function composeUpScript(
  projects: { name: string; dir: string; files?: string[] }[],
  skip: Record<string, string[]> = {}
): string {
  // Pilih perintah compose sekali; status yang dilaporkan milik compose, bukan milik `tail`.
  const head = [
    'if docker compose version >/dev/null 2>&1; then DC="docker compose"',
    'elif command -v docker-compose >/dev/null 2>&1; then DC=docker-compose',
    'else echo "@@nocompose"; DC="docker compose"; fi'
  ]
  const run = (name: string, args: string): string[] => [
    `  OUT=$($DC -p ${sq(name)} $F ${args} 2>&1); RC=$?`,
    `  printf '%s\\n' "$OUT" | tail -n 8`,
    `  echo "@@project ${name} $RC"`
  ]
  const body = projects.map((p) => {
    const skipped = skip[p.name] ?? []
    const up = skipped.length
      ? [
          `  S=$($DC -p ${sq(p.name)} $F config --services 2>/dev/null | grep -vxF ${skipped.map((s) => `-e ${sq(s)}`).join(' ')} | tr '\\n' ' ')`,
          '  if [ -n "$S" ]; then',
          ...run(p.name, 'up -d --no-deps $S').map((l) => '  ' + l),
          `  else echo "${p.name}: hanya berisi database yang dipindah, tidak dijalankan"; echo "@@project ${p.name} 0"; fi`
        ]
      : run(p.name, 'up -d')
    // Pakai file compose yang sama seperti di server lama, bila semuanya ada.
    const files = p.files ?? []
    // File override yang hanya ada di server baru (penyesuaian lokal) tetap ikut dipakai.
    const overrides = [
      'docker-compose.override.yml',
      'docker-compose.override.yaml',
      'compose.override.yml',
      'compose.override.yaml'
    ].filter((name) => !files.some((f) => f.endsWith('/' + name)))
    const pick = files.length
      ? [
          `  if ${files.map((f) => `[ -f ${sq(f)} ]`).join(' && ')}; then`,
          `    F=${sq(files.map((f) => `-f ${f}`).join(' '))}`,
          `    for o in ${overrides.join(' ')}; do [ -f "$o" ] && F="$F -f $PWD/$o"; done`,
          '  else F=""; fi'
        ]
      : ['  F=""']
    return [
      `if [ -d ${sq(p.dir)} ]; then`,
      `  cd ${sq(p.dir)}`,
      ...pick,
      ...up,
      `else echo "@@missing ${p.name} ${p.dir}"; fi`
    ].join('\n')
  })
  return [...head, ...body].join('\n')
}

/**
 * Image yang dipakai container project compose, ditambah image bertag tanpa asal registry
 * (misalnya base image `app:local` di Dockerfile).
 */
export function projectImagesSource(projects: string[]): string {
  return [
    '{',
    `  for p in ${projects.map(sq).join(' ')}; do`,
    `    docker ps -a --filter "label=com.docker.compose.project=$p" --format '{{.Image}}'`,
    '  done',
    "  docker images --format '{{.Repository}}:{{.Tag}}' | grep -v '<none>' | while read -r i; do",
    `    [ "$(docker image inspect -f '{{len .RepoDigests}}' "$i" 2>/dev/null)" = 0 ] && echo "$i"`,
    '  done',
    '} | grep -v "^sha256:" | sort -u'
  ].join('\n')
}

/**
 * Image yang belum ada di server baru dan tidak bisa di-pull dari registry: itu yang harus
 * disalin dari server lama. Yang bisa di-pull langsung di-pull di sini.
 */
export function missingImagesTarget(images: string[]): string {
  return [
    `for i in ${images.map(sq).join(' ')}; do`,
    '  docker image inspect "$i" >/dev/null 2>&1 && continue',
    '  docker pull -q "$i" >/dev/null 2>&1 || echo "$i"',
    'done'
  ].join('\n')
}

export function imagesSaveSource(images: string[]): string {
  return `docker save ${images.map(sq).join(' ')} | gzip -1`
}

export const IMAGES_LOAD_TARGET = 'gunzip | docker load'

/**
 * Network Docker buatan sendiri (bukan buatan compose) di server lama, yang dipakai project
 * compose sebagai `external`. Format: nama|driver|subnet|gateway.
 */
export const NETWORKS_SOURCE = [
  "docker network ls --filter type=custom --format '{{.Name}}' | while read -r n; do",
  `  [ -n "$(docker network inspect -f '{{index .Labels "com.docker.compose.network"}}' "$n" 2>/dev/null)" ] && continue`,
  `  docker network inspect -f '{{.Name}}|{{.Driver}}|{{range .IPAM.Config}}{{.Subnet}}|{{.Gateway}}{{end}}' "$n" 2>/dev/null | head -n 1`,
  'done'
].join('\n')

/**
 * Buat network yang dipakai project sebagai `external`, dengan subnet yang sama seperti di server
 * lama (container dengan IP tetap membutuhkannya). Network kosong yang memegang subnet itu
 * dilepas; network dengan subnet berbeda dibuat ulang lalu containernya disambungkan kembali.
 */
export function networksTarget(
  networks: { name: string; driver: string; subnet: string; gateway: string }[]
): string {
  const fn = [
    'subnet_of() { docker network inspect -f \'{{range .IPAM.Config}}{{.Subnet}}{{end}}\' "$1" 2>/dev/null; }',
    'ensure_net() {',
    '  N=$1; D=$2; SUB=$3; GW=$4',
    '  if docker network inspect "$N" >/dev/null 2>&1 && { [ -z "$SUB" ] || [ "$(subnet_of "$N")" = "$SUB" ]; }; then return 0; fi',
    '  if [ -n "$SUB" ]; then',
    "    for o in $(docker network ls --filter type=custom --format '{{.Name}}'); do",
    '      [ "$o" = "$N" ] && continue',
    '      [ "$(subnet_of "$o")" = "$SUB" ] || continue',
    '      if [ "$(docker network inspect -f \'{{len .Containers}}\' "$o")" = 0 ]; then',
    '        docker network rm "$o" >/dev/null 2>&1 && echo "network $o (kosong) dilepas dari subnet $SUB"',
    '      else echo "@@fail network $N: subnet $SUB dipakai network $o yang berisi container"; fi',
    '    done',
    '  fi',
    '  ATT=""',
    '  if docker network inspect "$N" >/dev/null 2>&1; then',
    '    ATT=$(docker network inspect -f \'{{range $k, $v := .Containers}}{{$v.Name}} {{end}}\' "$N")',
    '    for c in $ATT; do docker network disconnect -f "$N" "$c" >/dev/null 2>&1; done',
    '    docker network rm "$N" >/dev/null 2>&1 && echo "network $N dibuat ulang dengan subnet $SUB"',
    '  fi',
    '  if [ -n "$SUB" ]; then',
    '    if [ -n "$GW" ]; then docker network create --driver "$D" --subnet "$SUB" --gateway "$GW" "$N" >/dev/null 2>&1',
    '    else docker network create --driver "$D" --subnet "$SUB" "$N" >/dev/null 2>&1; fi',
    '  fi',
    '  docker network inspect "$N" >/dev/null 2>&1 || { docker network create --driver "$D" "$N" >/dev/null 2>&1 && [ -n "$SUB" ] && echo "@@fail network $N dibuat tanpa subnet $SUB (bentrok)"; }',
    '  docker network inspect "$N" >/dev/null 2>&1 && echo "network $N siap ($(subnet_of "$N"))" || echo "@@fail network $N"',
    '  for c in $ATT; do',
    '    A=$(docker inspect -f \'{{index .Config.Labels "com.docker.compose.service"}}\' "$c" 2>/dev/null)',
    '    if [ -n "$A" ]; then docker network connect --alias "$A" "$N" "$c" >/dev/null 2>&1; else docker network connect "$N" "$c" >/dev/null 2>&1; fi',
    '  done',
    '}'
  ]
  return [
    ...fn,
    ...networks.map(
      (n) => `ensure_net ${sq(n.name)} ${sq(n.driver || 'bridge')} ${sq(n.subnet)} ${sq(n.gateway)}`
    )
  ].join('\n')
}

/**
 * Database bawaan server baru yang memakai port container database (tetap di Docker).
 * Yang masih kosong dimatikan dan tidak dinyalakan saat boot (paket dan datanya tetap ada);
 * yang sudah berisi data dibiarkan dan dilaporkan.
 */
export function freeDbPortsScript(
  clashes: { container: string; engine: 'postgresql' | 'mysql'; port: number; empty: boolean }[]
): string {
  return clashes
    .map((c) => {
      if (!c.empty)
        return `echo "@@skip port ${c.port} dipakai ${c.engine === 'postgresql' ? 'PostgreSQL' : 'MySQL/MariaDB'} bawaan yang berisi data; container ${c.container} tidak bisa memakai port ini"`
      return c.engine === 'postgresql'
        ? [
            `pg_lsclusters -h 2>/dev/null | awk '$3==${c.port} {print $1" "$2}' | while read -r v n; do`,
            '  [ -f "/etc/postgresql/$v/$n/start.conf" ] && echo manual > "/etc/postgresql/$v/$n/start.conf"',
            '  pg_ctlcluster "$v" "$n" stop 2>&1 | tail -n 2',
            '  systemctl disable "postgresql@$v-$n" >/dev/null 2>&1',
            `  echo "PostgreSQL bawaan $v/$n (port ${c.port}, kosong) dimatikan supaya container ${c.container} bisa memakai port ini"`,
            'done'
          ].join('\n')
        : [
            '(systemctl disable --now mariadb || systemctl disable --now mysql) >/dev/null 2>&1 || (service mariadb stop || service mysql stop) >/dev/null 2>&1',
            `echo "MySQL/MariaDB bawaan (port ${c.port}, kosong) dimatikan supaya container ${c.container} bisa memakai port ini"`
          ].join('\n')
    })
    .join('\n')
}

/**
 * Aktifkan dan nyalakan ulang service yang aktif di server lama. systemd dipakai bila systemctl
 * benar-benar bisa dipakai; tanpa systemd, service dinyalakan lewat skrip /etc/init.d bila ada.
 */
export function servicesScript(units: string[]): string {
  const safe = units.filter((u) => /^[A-Za-z0-9@_.:-]+\.(service|timer|socket)$/.test(u))
  return [
    'if systemctl list-units --no-legend --no-pager >/dev/null 2>&1; then',
    '  systemctl daemon-reload',
    `  for u in ${safe.join(' ')}; do`,
    '    systemctl cat "$u" >/dev/null 2>&1 || { echo "@@skip $u (tidak ada di server baru)"; continue; }',
    '    systemctl enable "$u" >/dev/null 2>&1',
    '    case "$u" in *.service) systemctl restart "$u" >/dev/null 2>&1 ;; *) systemctl start "$u" >/dev/null 2>&1 ;; esac',
    '    if systemctl is-active --quiet "$u"; then echo "$u aktif"',
    // Service sekali jalan (oneshot) yang selesai dengan sukses memang tidak aktif lagi.
    '    elif [ "$(systemctl show -p Result --value "$u" 2>/dev/null)" = success ] && [ "$(systemctl show -p Type --value "$u" 2>/dev/null)" = oneshot ]; then echo "$u selesai (sekali jalan)"',
    '    else echo "@@fail $u"; journalctl -u "$u" -n 3 --no-pager 2>/dev/null | tail -n 3; fi',
    '  done',
    'else',
    '  echo "@@nosystemd $(cat /proc/1/comm 2>/dev/null || echo ?)"',
    '  systemctl list-units --no-pager 2>&1 | head -n 2',
    `  for u in ${safe.filter((u) => u.endsWith('.service')).join(' ')}; do`,
    '    n=${u%.service}; n=${n%@}',
    '    [ -x "/etc/init.d/$n" ] || { echo "@@skip $u (tanpa systemd dan tanpa skrip /etc/init.d/$n)"; continue; }',
    '    command -v update-rc.d >/dev/null 2>&1 && update-rc.d "$n" defaults >/dev/null 2>&1',
    '    "/etc/init.d/$n" restart >/dev/null 2>&1 || "/etc/init.d/$n" start >/dev/null 2>&1',
    '    if "/etc/init.d/$n" status >/dev/null 2>&1; then echo "$u aktif (init.d)"; else echo "@@fail $u"; fi',
    '  done',
    'fi'
  ].join('\n')
}

/** Path home untuk disisipkan di dalam kutip ganda; selain karakter aman memakai $HOME. */
const safeHome = (home: string): string => (/^[A-Za-z0-9._/-]+$/.test(home) ? home : '$HOME')

export function pm2Script(homes: string[]): string {
  return homes
    .map((home) =>
      [
        `if [ -s ${sq(home + '/.pm2/dump.pm2')} ]; then`,
        `  u=$(stat -c %U ${sq(home)})`,
        // NVM dan PM2 dari folder home yang disalin: pemiliknya bisa user lain (user login server baru).
        `  INIT='export NVM_DIR="${safeHome(home)}/.nvm" PM2_HOME="${safeHome(home)}/.pm2"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"; export PATH="$PATH:/usr/local/bin"'`,
        '  P=$(runuser -l "$u" -c "$INIT; command -v pm2" 2>/dev/null)',
        '  if [ -n "$P" ]; then',
        '    runuser -l "$u" -c "$INIT; pm2 resurrect && pm2 save" 2>&1 | tail -n 4',
        `    env PATH="$(dirname "$P"):$PATH" "$P" startup systemd -u "$u" --hp ${sq(home)} 2>&1 | tail -n 2`,
        '    echo "@@pm2 $u ok"',
        '  else echo "@@fail PM2 belum terpasang untuk $u"; fi',
        'fi'
      ].join('\n')
    )
    .join('\n')
}

/** Aturan UFW yang aman dijalankan ulang (tanpa karakter shell). */
export function ufwRules(rules: string[]): string[] {
  return rules
    .map((r) => r.replace(/\s+comment\s+'[^']*'\s*$/, '').trim())
    .filter((r) => /^ufw (allow|deny|limit|reject)( [A-Za-z0-9./:,_-]+)+$/.test(r))
}

export function firewallScript(rules: string[], active: boolean, sshPort: number): string {
  return [
    'command -v ufw >/dev/null 2>&1 || apt-get install -y -q ufw >/dev/null 2>&1',
    `ufw allow ${sshPort}/tcp >/dev/null && echo "port SSH ${sshPort} dibuka"`,
    ...ufwRules(rules).map(
      (r) => `${r} >/dev/null 2>&1 && echo ${sq(r)} || echo ${sq('@@skip ' + r)}`
    ),
    active
      ? 'ufw --force enable && echo "UFW aktif"'
      : 'echo "UFW di server lama tidak aktif, dibiarkan"',
    'ufw status | head -n 30'
  ].join('\n')
}

export const VERIFY_SCRIPT = [
  'echo @@failed',
  'if systemctl list-units --no-legend --no-pager >/dev/null 2>&1; then',
  "  systemctl --failed --no-legend --plain --no-pager 2>/dev/null | awk '{print $1}'",
  'else',
  '  echo @@nosystemd',
  'fi',
  'echo @@ports',
  'if command -v ss >/dev/null 2>&1; then',
  "  ss -ltnH 2>/dev/null | awk '{print $4}' | sed -E 's/.*:([0-9]+)$/\\1/' | sort -un",
  // Tanpa iproute2: port LISTEN (status 0A) dibaca langsung dari kernel.
  'else',
  `  awk 'FNR>1 && $4=="0A" {split($2,a,":"); print a[2]}' /proc/net/tcp /proc/net/tcp6 2>/dev/null | while read -r h; do printf '%d\\n' "0x$h"; done | sort -un`,
  'fi'
].join('\n')

/**
 * Pulihkan sudo user login server baru yang tertimpa sudoers server lama (clone versi lama).
 * Dijalankan sebagai root lewat user login server lama, yang ikut dibuat di server baru. Aturan
 * untuk user lama dipindahkan ke user login baru; bila sudoers tidak valid, backup dikembalikan.
 */
export function sudoRepairScript(login: string, old: string): string {
  return [
    `LOGIN=${sq(login)}; OLD=${sq(old)}`,
    'BK=$(mktemp -d); cp -a /etc/sudoers.d "$BK/"',
    'for f in /etc/sudoers.d/*; do',
    '  [ -f "$f" ] || continue',
    '  if grep -qE "^$OLD[[:space:]]" "$f"; then',
    '    sed -i -E "s/^$OLD([[:space:]])/$LOGIN\\1/" "$f" && echo "$(basename "$f"): aturan sudo dikembalikan ke $LOGIN"',
    '  fi',
    'done',
    'if ! sudo -l -U "$LOGIN" -n 2>/dev/null | grep -q NOPASSWD; then',
    '  printf \'%s ALL=(ALL) NOPASSWD:ALL\\n\' "$LOGIN" > /etc/sudoers.d/90-seasible-login && chmod 440 /etc/sudoers.d/90-seasible-login',
    '  echo "aturan sudo tanpa password untuk $LOGIN ditambahkan"',
    'fi',
    'if ! visudo -c >/dev/null 2>&1; then rm -rf /etc/sudoers.d && cp -a "$BK/sudoers.d" /etc/sudoers.d; echo "@@fail sudoers tidak valid, dikembalikan seperti semula"; fi',
    'rm -rf "$BK"',
    'sudo -l -U "$LOGIN" -n 2>/dev/null | grep -q NOPASSWD && echo "@@ok"',
    'exit 0'
  ].join('\n')
}

/**
 * Hapus user login server lama yang terlanjur dibuat clone versi lama di server baru. Home-nya
 * ikut dihapus hanya bila isinya sebatas file tersembunyi bawaan (dotfile dan .ssh).
 */
export function removeOldLoginScript(old: string): string {
  return [
    `OLD=${sq(old)}`,
    'id "$OLD" >/dev/null 2>&1 || { echo "user $OLD tidak ada"; exit 0; }',
    'H=$(getent passwd "$OLD" | cut -d: -f6)',
    'pkill -u "$OLD" 2>/dev/null; sleep 1',
    'userdel "$OLD" 2>&1 && echo "user $OLD dihapus"',
    'rm -f "/var/spool/cron/crontabs/$OLD"',
    'if [ -d "$H" ] && [ -z "$(find "$H" -mindepth 1 -maxdepth 1 ! -name \'.*\' 2>/dev/null)" ]; then rm -rf "$H"; echo "home $H dihapus";',
    'elif [ -d "$H" ]; then echo "home $H berisi file, dibiarkan"; fi',
    'exit 0'
  ].join('\n')
}
