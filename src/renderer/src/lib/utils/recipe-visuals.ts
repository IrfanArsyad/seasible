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
  actions: ['terminal', 'violet']
}

export const TARGET_VISUAL: Visual = {
  icon: 'target',
  tile: HUE_TILE.mint
}

export const CATEGORY_LABELS: Record<RecipeCategory, string> = {
  system: 'Sistem',
  security: 'Keamanan & firewall',
  webserver: 'Web server',
  runtime: 'Bahasa & runtime',
  database: 'Database',
  tools: 'Tools',
  network: 'VPN & jaringan',
  email: 'Email',
  actions: 'Aksi'
}

export function recipeVisual(id: string, category: RecipeCategory): Visual {
  const [icon, hue] = ICONS[id] ?? CATEGORY_ICONS[category]
  return { icon, tile: HUE_TILE[hue] }
}
