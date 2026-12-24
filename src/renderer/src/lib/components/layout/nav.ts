import { tk } from '@shared/i18n'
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
    label: tk('Kelola'),
    items: [
      {
        id: 'dashboard',
        label: tk('Dashboard'),
        icon: 'dashboard',
        hue: 'sky',
        description: tk('Ringkasan')
      },
      {
        id: 'assistant',
        label: tk('Asisten AI'),
        icon: 'bot',
        hue: 'violet',
        description: tk('Tanya dan perbaiki server')
      },
      {
        id: 'inventory',
        label: tk('Inventory'),
        icon: 'server',
        hue: 'blue',
        description: tk('Host dan group')
      },
      {
        id: 'monitoring',
        label: tk('Monitoring'),
        icon: 'activity',
        hue: 'emerald',
        description: tk('CPU, RAM, disk server')
      },
      {
        id: 'files',
        label: tk('File'),
        icon: 'folder',
        hue: 'sky',
        description: tk('Unggah dan unduh file server')
      },
      {
        id: 'database',
        label: tk('Database'),
        icon: 'database',
        hue: 'amber',
        description: tk('User dan database')
      },
      {
        id: 'clone',
        label: tk('Clone server'),
        icon: 'copy',
        hue: 'orange',
        description: tk('Pindah ke server baru')
      }
    ]
  },
  {
    label: tk('Otomasi'),
    items: [
      {
        id: 'workflow',
        label: tk('Workflow'),
        icon: 'workflow',
        hue: 'mint',
        description: tk('Urutan langkah otomatis')
      },
      {
        id: 'provisioning',
        label: tk('Paket & Firewall'),
        icon: 'package',
        hue: 'cyan',
        description: tk('Pasang paket')
      },
      {
        id: 'playbooks',
        label: tk('Playbooks'),
        icon: 'file',
        hue: 'indigo',
        description: tk('Editor playbook')
      },
      {
        id: 'commands',
        label: tk('Perintah'),
        icon: 'command',
        hue: 'teal',
        description: tk('Jalankan bash di server')
      },
      {
        id: 'cloudflare',
        label: tk('Cloudflare'),
        icon: 'cloud',
        hue: 'orange',
        description: tk('Tunnel, domain, dan DNS')
      },
      {
        id: 'terminal',
        label: tk('Terminal'),
        icon: 'terminal',
        hue: 'lime',
        description: tk('SSH dan tunnel ke server')
      },
      {
        id: 'runs',
        label: tk('Runs'),
        icon: 'clock',
        hue: 'rose',
        description: tk('Riwayat dan log')
      }
    ]
  },
  {
    label: tk('Sistem'),
    items: [
      {
        id: 'settings',
        label: tk('Settings'),
        icon: 'settings',
        hue: 'fuchsia',
        description: tk('Executor')
      }
    ]
  }
]

export const NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items)
