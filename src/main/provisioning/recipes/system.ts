import { tk } from '@shared/i18n'
import { aptInstall, PATTERNS, type AnsibleTask, type Recipe } from '../recipe'

export const baseRecipe: Recipe = {
  meta: {
    id: 'base',
    label: tk('Update & paket dasar'),
    description: tk('Perbarui daftar paket, pasang utilitas umum, dan atur zona waktu.'),
    category: 'system',
    options: [
      {
        key: 'upgrade',
        label: tk('Upgrade semua paket'),
        type: 'boolean',
        default: false,
        hint: tk('Menjalankan apt upgrade. Bisa memakan waktu lama.')
      },
      {
        key: 'packages',
        label: tk('Paket dasar'),
        type: 'text',
        default: 'curl, wget, git, unzip, htop, ca-certificates',
        ...PATTERNS.packageList
      },
      {
        key: 'timezone',
        label: tk('Zona waktu'),
        type: 'text',
        default: 'Asia/Jakarta',
        placeholder: tk('Kosongkan bila tidak diubah'),
        pattern: '^[A-Za-z0-9_+/-]*$',
        patternMessage: tk('Contoh: Asia/Jakarta')
      }
    ]
  },
  tasks(v) {
    const tasks: AnsibleTask[] = [
      {
        name: 'Perbarui cache apt',
        'ansible.builtin.apt': { update_cache: true, cache_valid_time: 3600 }
      }
    ]
    if (v.bool('upgrade')) {
      tasks.push({ name: 'Upgrade semua paket', 'ansible.builtin.apt': { upgrade: 'safe' } })
    }
    const packages = v.list('packages')
    if (packages.length > 0) tasks.push(aptInstall('Pasang paket dasar', packages))

    const timezone = v.text('timezone')
    if (timezone) {
      tasks.push({
        name: `Atur zona waktu ke ${timezone}`,
        'community.general.timezone': { name: timezone }
      })
    }
    return tasks
  }
}

export const swapRecipe: Recipe = {
  meta: {
    id: 'swap',
    label: 'Swap file',
    description: tk('Buat swap file. Berguna untuk VPS dengan RAM kecil.'),
    category: 'system',
    options: [
      {
        key: 'size',
        label: tk('Ukuran'),
        type: 'select',
        default: '2G',
        choices: ['1G', '2G', '4G', '8G'].map((value) => ({ value, label: value }))
      }
    ]
  },
  tasks(v) {
    return [
      {
        name: `Alokasikan /swapfile sebesar ${v.text('size')}`,
        'ansible.builtin.command': {
          cmd: `fallocate -l ${v.text('size')} /swapfile`,
          creates: '/swapfile'
        },
        register: 'seasible_swapfile'
      },
      {
        name: 'Atur izin /swapfile',
        'ansible.builtin.file': { path: '/swapfile', mode: '0600' }
      },
      {
        name: 'Aktifkan swap',
        'ansible.builtin.shell': { cmd: 'mkswap /swapfile && swapon /swapfile' },
        when: 'seasible_swapfile.changed'
      },
      {
        name: 'Daftarkan swap di /etc/fstab',
        'ansible.builtin.lineinfile': { path: '/etc/fstab', line: '/swapfile none swap sw 0 0' }
      }
    ]
  }
}
