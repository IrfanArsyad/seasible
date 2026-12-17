import type { IconName } from '../ui/Icon.svelte'
import type { PageId } from '../../stores/router.svelte'
import type { Hue } from '../../utils/hues'

export interface NavItem {
  id: PageId
  label: string
  icon: IconName
  /** Warna ikon menu. */
  hue: Hue
  description: string
}

/** Menu utama. Dipakai sidebar dan command palette. */
export const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Kelola',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: 'dashboard',
        hue: 'sky',
        description: 'Ringkasan'
      },
      {
        id: 'assistant',
        label: 'Asisten AI',
        icon: 'bot',
        hue: 'violet',
        description: 'Tanya dan perbaiki server'
      },
      {
        id: 'inventory',
        label: 'Inventory',
        icon: 'server',
        hue: 'blue',
        description: 'Host dan group'
      },
      {
        id: 'monitoring',
        label: 'Monitoring',
        icon: 'activity',
        hue: 'emerald',
        description: 'CPU, RAM, disk server'
      },
      {
        id: 'database',
        label: 'Database',
        icon: 'database',
        hue: 'amber',
        description: 'User dan database'
      },
      {
        id: 'clone',
        label: 'Clone server',
        icon: 'copy',
        hue: 'orange',
        description: 'Pindah ke server baru'
      }
    ]
  },
  {
    label: 'Otomasi',
    items: [
      {
        id: 'workflow',
        label: 'Workflow',
        icon: 'workflow',
        hue: 'mint',
        description: 'Canvas langkah'
      },
      {
        id: 'provisioning',
        label: 'Paket & Firewall',
        icon: 'package',
        hue: 'cyan',
        description: 'Pasang paket'
      },
      {
        id: 'playbooks',
        label: 'Playbooks',
        icon: 'file',
        hue: 'indigo',
        description: 'Editor playbook'
      },
      {
        id: 'commands',
        label: 'Perintah',
        icon: 'command',
        hue: 'teal',
        description: 'Jalankan bash di server'
      },
      {
        id: 'cloudflare',
        label: 'Cloudflare',
        icon: 'cloud',
        hue: 'orange',
        description: 'Tunnel, domain, dan DNS'
      },
      {
        id: 'terminal',
        label: 'Terminal',
        icon: 'terminal',
        hue: 'lime',
        description: 'SSH dan tunnel ke server'
      },
      { id: 'runs', label: 'Runs', icon: 'clock', hue: 'rose', description: 'Riwayat dan log' }
    ]
  },
  {
    label: 'Sistem',
    items: [
      {
        id: 'settings',
        label: 'Settings',
        icon: 'settings',
        hue: 'fuchsia',
        description: 'Executor'
      }
    ]
  }
]

export const NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items)
