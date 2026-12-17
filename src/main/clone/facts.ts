/**
 * Fakta server untuk AI: port, service, container, situs web, runtime, folder berat, dan file
 * yang menyebut IP server. Hanya membaca. Isi file konfigurasi, .env, dan password tidak pernah
 * diambil; argumen proses dan cron disamarkan sebelum dikirim ke AI.
 *
 * Dijalankan oleh `sh` (dash di Debian/Ubuntu), jadi hanya sintaks POSIX.
 */
export const FACTS_SCRIPT = String.raw`
sec() { echo "@@$1"; }
cap() { head -n "$1"; }
has() { command -v "$1" >/dev/null 2>&1; }

sec os
. /etc/os-release 2>/dev/null
echo "$PRETTY_NAME | $(uname -m) | kernel $(uname -r) | $(nproc 2>/dev/null) CPU | RAM $(awk '/MemTotal/{printf "%d MB", $2/1024}' /proc/meminfo)"

sec ips
hostname -I 2>/dev/null | tr ' ' '\n' | grep -v '^$' | cap 10

sec ports
ss -H -ltnup 2>/dev/null | awk '{p=$7; sub(/.*\(\("/,"",p); sub(/".*/,"",p); print $1, $5, p}' | sort -u | cap 80

sec services
systemctl list-units --type=service --state=running --no-legend --plain 2>/dev/null | awk '{print $1}' | cap 120

sec failed
systemctl list-units --state=failed --no-legend --plain 2>/dev/null | awk '{print $1}' | cap 30

sec timers
systemctl list-unit-files --type=timer --state=enabled --no-legend 2>/dev/null | awk '{print $1}' | cap 40

sec docker
if has docker; then
  docker ps -a --format '{{.Names}}|{{.Image}}|{{.State}}|{{.Ports}}|project={{.Label "com.docker.compose.project"}}|dir={{.Label "com.docker.compose.project.working_dir"}}' 2>/dev/null | cap 80
fi

sec dbconn
if has docker; then
  for n in $(docker ps --format '{{.Names}}' 2>/dev/null | head -n 40); do
    docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$n" 2>/dev/null | grep -E '^[A-Z0-9_]*(HOST|PORT|_URL|_URI)=' | grep -E 'DB|DATABASE|POSTGRES|PG|MYSQL|MARIADB|SQL' | sed "s|^|$n: |"
  done | cap 60
fi
find /var/www /srv /opt /home /root -maxdepth 4 -name .env -not -path '*/node_modules/*' 2>/dev/null | head -n 30 | while read -r f; do
  grep -E '^(DB_HOST|DB_PORT|DB_CONNECTION|DATABASE_URL|PGHOST|PGPORT|POSTGRES_HOST|POSTGRES_PORT|MYSQL_HOST|MYSQL_PORT)=' "$f" 2>/dev/null | sed "s|^|$f: |"
done | cap 60

sec volumes
if has docker; then
  ROOT=$(docker info -f '{{.DockerRootDir}}' 2>/dev/null); ROOT=${'$'}{ROOT:-/var/lib/docker}
  for v in $(docker volume ls -q 2>/dev/null | head -n 80); do
    used=$(docker ps -a --filter volume="$v" --format '{{.Names}}' 2>/dev/null | tr '\n' ',')
    kb=$(timeout 20 du -sxk "$ROOT/volumes/$v/_data" 2>/dev/null | awk '{print $1}')
    echo "$v ${'$'}{kb:-?}KB dipakai-oleh:${'$'}{used:-tidak-ada}"
  done
fi

sec nginx
for f in /etc/nginx/sites-enabled/* /etc/nginx/conf.d/*.conf; do
  [ -f "$f" ] || continue
  echo "# $f"
  grep -E '^[[:space:]]*(server_name|listen|proxy_pass|root|fastcgi_pass|return)[[:space:]]' "$f" 2>/dev/null | sed 's/^[[:space:]]*//' | sort -u | head -n 25
done | cap 220

sec apache
has apache2ctl && apache2ctl -S 2>/dev/null | cap 40

sec caddy
[ -f /etc/caddy/Caddyfile ] && grep -vE '^[[:space:]]*(#|$)' /etc/caddy/Caddyfile | cap 60

sec runtimes
for c in nginx apache2 caddy php node npm pm2 python3 java go ruby composer docker psql mysql redis-server mongod; do
  has "$c" || continue
  case $c in
    php) v=$(php -r 'echo PHP_VERSION;' 2>/dev/null) ;;
    node) v=$(node -v 2>/dev/null) ;;
    java) v=$(java -version 2>&1 | head -n 1) ;;
    go) v=$(go version 2>/dev/null) ;;
    nginx|apache2) v=$($c -v 2>&1 | head -n 1) ;;
    *) v=$(timeout 5 "$c" --version 2>/dev/null | head -n 1) ;;
  esac
  echo "$c: ${'$'}{v:-ada}"
done
ls -d /etc/php/* 2>/dev/null | sed 's#/etc/php/#php-terpasang #'

sec processes
ps -eo user:12,pcpu,pmem,args --sort=-pmem 2>/dev/null | sed -n '2,26p' | cut -c1-160

sec cron
for u in $(cut -d: -f1 /etc/passwd); do
  crontab -l -u "$u" 2>/dev/null | grep -vE '^[[:space:]]*(#|$)' | sed "s/^/$u: /"
done | cap 40
ls /etc/cron.d 2>/dev/null | sed 's#^#/etc/cron.d/#' | cap 20

sec users
awk -F: '$3==0 || ($3>=1000 && $3<60000) {print $1, "uid="$3, $6, $7}' /etc/passwd | cap 40

sec apps
for d in /var/www/* /srv/* /opt/* /home/* /root; do
  [ -d "$d" ] && echo "$(timeout 20 du -sxk "$d" 2>/dev/null | awk '{print $1}')KB $d"
done | sort -rn | cap 40

sec heavy
find /var/www /srv /opt /home /root -maxdepth 5 -type d \( -name node_modules -o -name .cache -o -name vendor -o -name .venv -o -name venv -o -name __pycache__ -o -name .npm -o -name .git -o -name logs -o -name log -o -name tmp -o -name backup -o -name backups -o -name .next \) -prune -print 2>/dev/null | head -n 120 | while IFS= read -r d; do
  echo "$(timeout 10 du -sxk "$d" 2>/dev/null | awk '{print $1}')KB $d"
done | sort -rn | cap 40

sec projects
find /var/www /srv /opt /home /root -maxdepth 4 \( -name package.json -o -name composer.json -o -name docker-compose.yml -o -name compose.yml -o -name docker-compose.yaml -o -name compose.yaml -o -name requirements.txt -o -name go.mod -o -name .env -o -name artisan -o -name wp-config.php -o -name ecosystem.config.js \) -not -path '*/node_modules/*' -not -path '*/vendor/*' 2>/dev/null | cap 80

sec databases
if has psql; then
  su postgres -s /bin/sh -c "psql -XAtc \"select 'postgresql '||datname||' '||pg_database_size(datname)/1024/1024||'MB' from pg_database where not datistemplate\"" 2>/dev/null | cap 40
fi
if has mysql; then
  mysql -Nse "select concat('mysql ',table_schema,' ',round(sum(data_length+index_length)/1024/1024),'MB') from information_schema.tables group by table_schema" 2>/dev/null | cap 40
fi

sec ipref
for ip in $(hostname -I 2>/dev/null); do
  case $ip in 127.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*|*:*) continue ;; esac
  timeout 25 grep -rlIF --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=.git --exclude-dir=cache -e "$ip" /etc /var/www /srv /opt 2>/dev/null | head -n 30 | sed "s/^/$ip /"
done | cap 40

sec ufw
has ufw && ufw status 2>/dev/null | cap 30

sec disk
df -hP -x tmpfs -x devtmpfs -x overlay 2>/dev/null | cap 12

sec end
`

const MAX_FACTS = 24_000

/** Samarkan nilai yang mirip rahasia di argumen proses, cron, dan URL. */
export function maskSecrets(text: string): string {
  return (
    text
      .replace(/(:\/\/[^\s:/@]+:)[^\s@/]+@/g, '$1***@')
      .replace(
        /(--?[\w-]*(?:pass(?:word)?|pwd|token|secret|api[-_]?key|auth|key)[\w-]*[=\s]+)[^\s'"]+/gi,
        '$1***'
      )
      .replace(/\b([A-Z0-9_]*(?:PASS(?:WORD)?|TOKEN|SECRET|KEY|AUTH)[A-Z0-9_]*=)[^\s'"]+/g, '$1***')
      // mysql -pRAHASIA (password menempel pada flag).
      .replace(/(\s-p)[^\s-]\S*/g, '$1***')
  )
}

/** Rapikan output fakta: samarkan rahasia, buang penanda akhir, dan batasi panjangnya. */
export function cleanFacts(output: string): string {
  const text = maskSecrets(output.replace(/\r/g, '').replace(/^@@end\s*$/m, '')).trim()
  return text.length > MAX_FACTS ? `${text.slice(0, MAX_FACTS)}\n...(dipotong)` : text
}
