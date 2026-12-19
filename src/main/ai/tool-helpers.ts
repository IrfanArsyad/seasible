import type { AiPlanItem, AiToolCall, HostMetrics } from '@shared/types'

/** Fungsi bantu murni untuk tool asisten. */

/** Perintah shell di argumen tool run_command, atau string kosong. */
export function commandOf(call: AiToolCall): string {
  try {
    return String(
      (JSON.parse(call.function.arguments || '{}') as { command?: unknown }).command ?? ''
    )
  } catch {
    return ''
  }
}

/** Ringkasan metrik host untuk model: angka yang relevan saja, bukan data mentah. */
export function summarizeMetrics(m: HostMetrics): Record<string, unknown> {
  if (m.status !== 'online') return { status: m.status, error: m.error }
  return {
    status: 'online',
    hostname: m.hostname,
    os: m.os,
    uptime_hours: m.uptimeSeconds ? Math.round(m.uptimeSeconds / 3600) : undefined,
    cpu_percent: m.cpuPercent,
    load: m.load,
    memory_used_percent: m.memory
      ? Math.round((1 - m.memory.availableKb / m.memory.totalKb) * 100)
      : undefined,
    disks: m.disks?.map((d) => ({
      mount: d.mount,
      used_percent: d.totalKb ? Math.round((d.usedKb / d.totalKb) * 100) : 0
    })),
    failed_services: m.failedServices,
    root_access: m.sudo,
    top_processes: m.processes?.slice(0, 5)
  }
}

export const PLAN_STATUS = new Set<AiPlanItem['status']>([
  'pending',
  'in_progress',
  'done',
  'skipped'
])

/** Rencana dari model, dibersihkan: maksimal 12 langkah, teks pendek, status yang dikenal. */
export function planItems(value: unknown): AiPlanItem[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 12).flatMap((item) => {
    const raw = (item ?? {}) as { step?: unknown; status?: unknown }
    const step = String(raw.step ?? '')
      .trim()
      .slice(0, 120)
    const status = PLAN_STATUS.has(raw.status as AiPlanItem['status'])
      ? (raw.status as AiPlanItem['status'])
      : 'pending'
    return step ? [{ step, status }] : []
  })
}

/** Skrip pengenalan server: hanya membaca, output ringkas. */
export const SERVER_FACTS = String.raw`. /etc/os-release 2>/dev/null
echo "os: $PRETTY_NAME (id=$ID like=$ID_LIKE)"
echo "kernel: $(uname -r) $(uname -m) | virt: $(systemd-detect-virt 2>/dev/null || echo '?')"
echo "hostname: $(hostname -f 2>/dev/null || hostname) | user: $(id -un) | uptime: $(uptime -p 2>/dev/null)"
echo "cpu: $(nproc) core | load: $(cut -d' ' -f1-3 /proc/loadavg)"
free -h | awk 'NR==2{print "ram: "$3" dipakai dari "$2", tersedia "$7} NR==3{print "swap: "$3" dari "$2}'
echo "--- disk"
df -hT -x tmpfs -x devtmpfs -x overlay -x squashfs -x efivarfs 2>/dev/null | head -n 12
for m in apt-get dnf yum zypper apk pacman; do command -v $m >/dev/null 2>&1 && { echo "package manager: $m"; break; }; done
echo "init: $(ps -p 1 -o comm= 2>/dev/null) | selinux: $(getenforce 2>/dev/null || echo -) | waktu: $(date '+%F %T %Z')"
echo "--- port listen (proto alamat proses)"
ss -tulnpH 2>/dev/null | awk '{p=$7; sub(/users:\(\("/,"",p); sub(/".*/,"",p); print $1, $5, p}' | sort -u | head -n 40
echo "--- service berjalan"
systemctl list-units --type=service --state=running --no-pager --no-legend 2>/dev/null | awk '{print $1}' | sed 's/\.service$//' | grep -vE '^(systemd-|user@|getty@|serial-getty|dbus|polkit|udisks|ModemManager|multipathd|rsyslog|cron$|irqbalance|unattended-upgrades|snapd|packagekit|networkd-dispatcher|accounts-daemon)' | head -n 60 | tr '\n' ' '; echo
echo "--- service gagal"
systemctl --failed --no-pager --no-legend 2>/dev/null | head -n 10
echo "--- versi"
v() { command -v "$1" >/dev/null 2>&1 && printf '%s: %s\n' "$1" "$("$@" 2>&1 | head -n 1)"; }
v nginx -v; v apache2 -v; v httpd -v; v caddy version; v php -v; v node -v; v python3 --version; v java -version; v go version
v docker --version; v psql --version; v mysql --version; v redis-server --version; v mongod --version; v certbot --version; v kubectl version --client; v k3s --version; v pm2 -v
if command -v docker >/dev/null 2>&1; then
  echo "--- container ($(docker ps -q 2>/dev/null | wc -l) jalan dari $(docker ps -aq 2>/dev/null | wc -l))"
  docker ps -a --format '{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}' 2>/dev/null | head -n 30
  docker compose ls 2>/dev/null | head -n 15
fi
echo "--- firewall"
(ufw status 2>/dev/null | head -n 1) || true
command -v firewall-cmd >/dev/null 2>&1 && echo "firewalld: $(firewall-cmd --state 2>&1)"
[ -d /etc/nginx/sites-enabled ] && echo "nginx sites: $(ls /etc/nginx/sites-enabled 2>/dev/null | tr '\n' ' ')"
[ -d /etc/nginx/conf.d ] && echo "nginx conf.d: $(ls /etc/nginx/conf.d 2>/dev/null | tr '\n' ' ')"
true`
