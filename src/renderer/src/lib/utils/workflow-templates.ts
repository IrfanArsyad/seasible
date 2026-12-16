import type { IconName } from '../components/ui/Icon.svelte'
import type { RecipeOptionValue } from '@shared/types'
import type { Hue } from './hues'

export interface WorkflowTemplate {
  id: string
  title: string
  description: string
  icon: IconName
  hue: Hue
  /** Id resep berurutan, boleh dengan opsi yang berbeda dari default. */
  steps: (string | { id: string; options: Record<string, RecipeOptionValue> })[]
}

/** Contoh workflow siap pakai. Server tujuan dipilih pengguna di node Server. */
export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'secure-server',
    title: 'Server baru yang aman',
    description: 'Update, swap, patch otomatis, firewall, dan Fail2ban.',
    icon: 'shield',
    hue: 'rose',
    steps: ['base', 'swap', 'auto-updates', 'firewall', 'fail2ban']
  },
  {
    id: 'node-web',
    title: 'Web Node.js + SSL',
    description: 'Nginx, Node.js, PM2, domain ke aplikasi, dan HTTPS. Isi domain di node-nya.',
    icon: 'globe',
    hue: 'emerald',
    steps: ['base', 'firewall', 'nginx', 'nodejs', 'pm2', 'nginx-site', 'certbot']
  },
  {
    id: 'php-web',
    title: 'PHP / Laravel',
    description: 'Nginx, PHP-FPM, MariaDB, situs PHP (folder public), dan HTTPS.',
    icon: 'code',
    hue: 'indigo',
    steps: [
      'base',
      'firewall',
      'nginx',
      'php',
      'mariadb',
      { id: 'nginx-site', options: { mode: 'php', root: '/var/www/app/public' } },
      'certbot'
    ]
  },
  {
    id: 'go-api',
    title: 'API Go + SSL',
    description: 'Go, Nginx sebagai reverse proxy ke port 8080, dan HTTPS.',
    icon: 'zap',
    hue: 'cyan',
    steps: [
      'base',
      'firewall',
      'nginx',
      'go',
      { id: 'nginx-site', options: { mode: 'proxy', upstream: '8080' } },
      'certbot'
    ]
  },
  {
    id: 'spa',
    title: 'Frontend React / Vue',
    description: 'Nginx untuk hasil build SPA (fallback ke index.html) dan HTTPS.',
    icon: 'layers',
    hue: 'violet',
    steps: [
      'base',
      'firewall',
      'nginx',
      { id: 'nginx-site', options: { mode: 'spa', root: '/var/www/app/dist' } },
      'certbot'
    ]
  },
  {
    id: 'docker',
    title: 'Docker + Portainer',
    description: 'Docker beserta panel web untuk mengelola container.',
    icon: 'package',
    hue: 'sky',
    steps: ['base', 'firewall', 'docker', 'portainer']
  },
  {
    id: 'vpn',
    title: 'VPN WireGuard',
    description: 'wg-easy: VPN dengan panel web untuk membuat akun klien.',
    icon: 'network',
    hue: 'fuchsia',
    steps: ['base', 'firewall', 'wg-easy']
  }
]
