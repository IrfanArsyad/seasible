import { tk } from '@shared/i18n'
import type { RecipeCategory } from '@shared/types'
import type { IconName } from '../components/ui/Icon.svelte'
import { HUE_TILE, type Hue } from './hues'

export interface Visual {
  icon: IconName
  /** Kelas kotak ikon berwarna (satu warna solid per paket, tanpa gradasi). */
  tile: string
}

/** Ikon per resep. Resep yang belum terdaftar memakai ikon kategorinya. */
const ICONS: Record<string, [IconName, Hue]> = {
  base: ['refresh', 'sky'],
  swap: ['drive', 'indigo'],
  'auto-updates': ['download', 'blue'],
  'sudo-user': ['user', 'violet'],
  'ssh-hardening': ['key', 'amber'],
  cleanup: ['trash', 'fuchsia'],
  firewall: ['shield', 'rose'],
  fail2ban: ['lock', 'orange'],
  nginx: ['globe', 'emerald'],
  'nginx-site': ['link', 'teal'],
  caddy: ['globe', 'cyan'],
  certbot: ['lock', 'lime'],
  nodejs: ['code', 'lime'],
  nvm: ['code', 'emerald'],
  pm2: ['activity', 'teal'],
  php: ['code', 'indigo'],
  python: ['code', 'blue'],
  go: ['code', 'cyan'],
  java: ['code', 'orange'],
  postgresql: ['database', 'blue'],
  mariadb: ['database', 'teal'],
  redis: ['zap', 'rose'],
  docker: ['package', 'sky'],
  portainer: ['layers', 'cyan'],
  'uptime-kuma': ['activity', 'emerald'],
  netdata: ['activity', 'lime'],
  wireguard: ['network', 'rose'],
  'wg-easy': ['network', 'fuchsia'],
  tailscale: ['network', 'indigo'],
  cloudflared: ['external', 'orange'],
  stalwart: ['mail', 'sky'],
  'zabbix-server': ['monitor', 'rose'],
  'zabbix-agent': ['activity', 'rose'],
  'node-exporter': ['activity', 'orange'],
  grafana: ['dashboard', 'orange'],
  mongodb: ['database', 'emerald'],
  rabbitmq: ['layers', 'orange'],
  memcached: ['zap', 'teal'],
  composer: ['package', 'indigo'],
  supervisor: ['refresh', 'violet'],
  n8n: ['workflow', 'rose'],
  gitea: ['git', 'emerald'],
  vaultwarden: ['lock', 'blue'],
  adminer: ['database', 'sky'],
  lynis: ['search', 'amber'],
  command: ['terminal', 'teal'],
  service: ['activity', 'emerald'],
  packages: ['package', 'amber'],
  file: ['file', 'sky'],
  git: ['git', 'orange'],
  reboot: ['power', 'rose']
}

const CATEGORY_ICONS: Record<RecipeCategory, [IconName, Hue]> = {
  system: ['settings', 'sky'],
  security: ['shield', 'rose'],
  webserver: ['globe', 'emerald'],
  runtime: ['code', 'amber'],
  database: ['database', 'indigo'],
  tools: ['package', 'blue'],
  network: ['network', 'teal'],
  email: ['mail', 'sky'],
  monitoring: ['activity', 'emerald'],
  apps: ['layers', 'violet'],
  actions: ['terminal', 'violet']
}

export const TARGET_VISUAL: Visual = {
  icon: 'target',
  tile: HUE_TILE.mint
}

/**
 * Urutan kategori di halaman Paket dan panel node Workflow. Bertipe Record supaya kategori baru
 * wajib diberi urutan (lupa menambah akan gagal typecheck).
 */
const CATEGORY_RANK: Record<RecipeCategory, number> = {
  actions: 0,
  system: 1,
  security: 2,
  webserver: 3,
  runtime: 4,
  database: 5,
  tools: 6,
  monitoring: 7,
  apps: 8,
  network: 9,
  email: 10
}

export const CATEGORY_ORDER = (Object.keys(CATEGORY_RANK) as RecipeCategory[]).sort(
  (a, b) => CATEGORY_RANK[a] - CATEGORY_RANK[b]
)

/** Nama kategori, ditandai `tk()`: tampilkan dengan `t(CATEGORY_LABELS[kategori])`. */
export const CATEGORY_LABELS: Record<RecipeCategory, string> = {
  system: tk('Sistem'),
  security: tk('Keamanan & firewall'),
  webserver: 'Web server',
  runtime: tk('Bahasa & runtime'),
  database: tk('Database'),
  tools: 'Tools',
  network: tk('VPN & jaringan'),
  email: 'Email',
  monitoring: tk('Pemantauan'),
  apps: tk('Aplikasi'),
  actions: tk('Aksi')
}

export function recipeVisual(id: string, category: RecipeCategory): Visual {
  const [icon, hue] = ICONS[id] ?? CATEGORY_ICONS[category]
  return { icon, tile: HUE_TILE[hue] }
}
